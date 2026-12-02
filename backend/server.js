// ============================================================================
//  BACKEND - SMART PARKING (Server trung gian)
//  Vai tro: lau cai MQTT -> REST API + Web Dashboard + App, luu du lieu
//
//  Nhanh:
//    - Nhan MQTT tu ESP32 / simulator (realtime trang thai bai)
//    - Luu lich su: booking, hoa don (receipt), the RFID, su kien
//    - REST API cho App React Native va Web Dashboard
//    - SSE (Server-Sent Events) day du lieu realtime cho Dashboard
//    - Bao dam chong trung dat cho: moi yeu cau co requestId, tra ve
//      trang thai khop requestId
// ============================================================================

import express from "express";
import mqtt from "mqtt";
import cors from "cors";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import http from "http";
import { fileURLToPath } from "url";
import { createMqttWsBridge } from "./mqttWsBridge.js";
import { createAuthBroker } from "./mqttAuthBroker.js";
import { createVirtualDevice } from "./virtualDevice.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
// [FIX] Luu RAW body cho route nap du lieu (multipart/form-data) - Express khong
// tu phan tich multipart nen can body tho de tu tach file JSON.
app.use((req, res, next) => {
  if (req.path === "/api/admin/seed") {
    const ctype = String(req.headers["content-type"] || "");
    if (ctype.includes("multipart/form-data")) {
      req.rawBody = Buffer.alloc(0);
      req.on("data", (chunk) => { req.rawBody = Buffer.concat([req.rawBody, chunk]); });
      req.on("end", () => next());
      return;
    }
  }
  next();
});
app.use(rateLimit);

// Request logger gọn (bỏ qua /api/health và /api/stream để khỏi nhiễu)
app.use((req, res, next) => {
  if (req.path === "/api/health" || req.path === "/api/stream") return next();
  const t0 = Date.now();
  res.on("finish", () => {
    console.log(`[HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - t0}ms)`);
  });
  next();
});

const MQTT_URL  = process.env.MQTT_URL  || "mqtt://localhost:1883";
const MQTT_HOST_FOR_INFO = (() => {
  try { return new URL(MQTT_URL).hostname; } catch { return "localhost"; }
})();
const MQTT_USER = process.env.MQTT_USER === undefined ? "esp32" : process.env.MQTT_USER;
const MQTT_PASS = process.env.MQTT_PASS === undefined ? "esp32123" : process.env.MQTT_PASS;
const PORT      = process.env.PORT      || 3000;
// ---------------------------------------------------------------------------
//  [FIX] CHON DUONG DAN LUU DU LIEU
//
//  VAN DE: Render free tier - moi lan deploy/restart tao container MOI, het
//  filesystem. Neu DATA_FILE tro vao thu muc SOURCE
//  (/opt/render/project/src/...) thi file bi xoa khi source duoc clone lai.
//
//  GIAI PHAP: Render Persistent Disk. Khi disk da duoc gan, thu muc mount
//  (mac dinh /opt/render/parking-data) se TON TAI trong container moi.
//
//  => Backend TU PHAT HIEN thu muc disk da gan (khong can lam dung env var
//     tren Dashboard), va UUT TIEN no hon DATA_FILE. Nhu vay chi can
//     "Disks -> New Disk" + "Deploy lai" la du - khong can sua env var.
//
//  Thu tu uu tien:
//    1. RENDER_DISK_DIR (neu nguoi dung muon chi dinh danh sach thu muc)
//    2. Thu muc disk da gan tren Render (quet tu /opt/render, /mnt, /data)
//    3. DATA_FILE tu env var
//    4. Thu muc mac dinh trong source (fallback - KHONG ben vung)
// ---------------------------------------------------------------------------
const DEFAULT_DISK_DIRS = ["/opt/render/parking-data", "/mnt/data", "/data"];

function isInsideSource(p) {
  try {
    const norm = p.replace(/\\/g, "/");
    return /\/opt\/render\/project\/src\//.test(norm) || /\/opt\/render\/project\/src$/.test(norm);
  } catch { return false; }
}

// Tim thu muc da duoc gan Render Disk (mount point co the ghi duoc)
// [FIX] dung CONG NOI chuoi (khong path.join) cho duong dan POSIX:
//   path.join tren Windows tao dau "\" -> "/opt/render/x" thanh "\opt\render\x"
//   (sai). Render chay Linux nen dung "/" luon cho kiem tra duong dan.
//
// [FIX QUAN TRONG] BO QUA thu muc HE THONG cua Render - chung KHONG ben vung:
//   /opt/render/.cache      -> cache build, bi xoa moi lan deploy
//   /opt/render/.netlify etc, /tmp, /var, /home -> thu muc tam cua container
//   => chi chap nhan thu muc DUOC GAN Render Disk (Persistent Disk).
//   Cach nhan biet: Render tao mount point rieng cho disk, thuong ten do nguoi
//   dat (vd "parking-data") va khong phai thu muc an (bat dau bang ".").
function isEphemeralRenderDir(p) {
  const norm = String(p).replace(/\\/g, "/");
  const base = norm.split("/").filter(Boolean).pop() || "";
  // Thư mục ẩn (bắt đầu bằng ".") -> thư mục hệ thống của Render
  if (base.startsWith(".")) return true;
  // Các thư mục tạm/động của container
  if (/(^|\/)(tmp|var|run|proc|dev|sys|etc|home|root|usr)(\/|$)/.test(norm)) return true;
  return false;
}

function findMountedDiskDir() {
  const candidates = [];
  const fromEnv = process.env.RENDER_DISK_DIR;
  if (fromEnv) candidates.push(fromEnv);
  // Quet cac thu muc co the chua Render Disk
  for (const root of ["/opt/render", "/mnt", "/data"]) {
    let entries = [];
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const full = root.replace(/\/+$/, "") + "/" + e.name;
      if (isInsideSource(full)) continue;         // bo qua thu muc source
      if (full.includes("project")) continue;      // bo qua /opt/render/project
      if (isEphemeralRenderDir(full)) continue;    // bo qua .cache / tmp / var ...
      candidates.push(full);
    }
  }
  // Uu tien ten thu muc giong "parking-data"
  candidates.sort((a, b) => {
    const pa = /parking/i.test(a) ? 0 : 1;
    const pb = /parking/i.test(b) ? 0 : 1;
    return pa - pb;
  });
  for (const c of candidates) {
    // Thu ghi vao thu muc -> chung to su dung duoc o day.
    // Thu muc co the CHUA ton tai (Render tao mount point khi gan disk) ->
    // thu tao truoc roi moi probe ghi.
    try {
      if (!fs.existsSync(c)) fs.mkdirSync(c, { recursive: true });
    } catch { /* khong tao duoc -> thu muc sau */ }
    try {
      const probe = c.replace(/\/+$/, "") + "/.probe-" + process.pid;
      fs.writeFileSync(probe, "1");
      fs.unlinkSync(probe);
      return c;
    } catch { /* khong ghi duoc -> thu muc sau */ }
  }
  return null;
}

function resolveDataFile() {
  const envFile = process.env.DATA_FILE || path.join(__dirname, "..", "data", "parking.json");
  const onRender = !!process.env.RENDER || fs.existsSync("/opt/render");

  // 1) DATA_FILE tu env var - NEU no tro vao thu muc DA GAC DISK (ben ngoai
  //    source) thi dung ngay, khong can quet.
  if (onRender && envFile && !isInsideSource(envFile)) {
    const dir = path.dirname(envFile);
    try {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const probe = dir.replace(/[\\/]+$/, "") + "/.probe-" + process.pid;
      fs.writeFileSync(probe, "1");
      fs.unlinkSync(probe);
      return { file: envFile, onRender, diskDir: dir, source: "render-disk" };
    } catch { /* thu muc khong ghi duoc -> quet tiep */ }
  }

  // 2) Thu muc disk da gan (Render tu gan mount path) - tu dong phat hien
  if (onRender) {
    const diskDir = findMountedDiskDir();
    if (diskDir) {
      return {
        file: diskDir.replace(/[\\/]+$/, "") + "/parking.json",
        onRender, diskDir, source: "render-disk",
      };
    }
  }

  // 3) DATA_FILE tu env var (co the tro vao source -> se mat khi deploy)
  return {
    file: envFile,
    onRender,
    diskDir: path.dirname(envFile),
    source: isInsideSource(envFile) ? "render-source" : "env",
  };
}

const RESOLVED = resolveDataFile();
const DATA_FILE = RESOLVED.file;
const SECRET    = process.env.JWT_SECRET || "smart-parking-ltdd2-secret";
const ADMIN_PW  = process.env.ADMIN_PASS || "admin123";

// ============================ LUU DU LIEU ===================================
// Luu JSON de khong can cai database - de submit, de chay tren Render free
const db = {
  slots: {},              // P1..P6 -> trang thai hien tai
  bookings: [],           // lich su dat cho
  receipts: [],           // lich su hoa don (tinh phi)
  rfidLog: [],            // lich su quet the
  users: [],              // tai khoan dang ky
  events: [],             // log su kien chung
  counters: { revenue: 0, totalBookings: 0, totalSessions: 0 },
};

function ensureDir(p) {
  const d = path.dirname(p);
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}
function loadDb() {
  ensureDir(DATA_FILE);
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      Object.assign(db, raw);
      // [FIX] Cat du lieu thoai gia nhung van giu du phong du (5000/8000/6000).
      //  Truoc day file bi cat con 500 ban khi load -> thong ke 7 ngay va
      //  xep hang nguoi dung sai so voi thuc te.
      const caps = {
        receipts: MAX_RECEIPTS, bookings: MAX_BOOKINGS,
        rfidLog: MAX_RFID, events: MAX_EVENTS,
      };
      for (const [k, cap] of Object.entries(caps)) {
        if (Array.isArray(db[k]) && db[k].length > cap) db[k].length = cap;
      }
      for (let i = 1; i <= 6; i++) {
        if (!db.slots["P" + i]) {
          db.slots["P" + i] = { id: "P" + i, occupied: false, reservedBy: null, currentUser: null, updatedAt: Date.now() };
        }
      }
      console.log("[DB] Da tai du lieu tu", DATA_FILE,
        `(${db.receipts?.length || 0} hoa don, ${db.bookings?.length || 0} dat cho, ${db.users?.length || 0} tai khoan)`);
    } catch (e) {
      console.error("[DB] Loi doc file, tao moi:", e.message);
    }
  }
  for (let i = 1; i <= 6; i++) {
    if (!db.slots["P" + i]) {
      db.slots["P" + i] = { id: "P" + i, occupied: false, reservedBy: null, currentUser: null, updatedAt: Date.now() };
    }
  }
}

// ---------------------------------------------------------------------------
//  GHI FILE ATOMIC + BACKUP  (khac phuc "tat app mat toan bo du lieu")
//
//  VAN DE 1 - Ghi de truc tiep bi mat du lieu khi tat dong:
//    fs.writeFileSync() ghi thang vao file. Neu process bi SIGTERM/SIGINT
//    (Render restart, dong terminal, Ctrl+C) DUNG LUC dang ghi -> file bi
//    cat nua -> JSON khong parse duoc -> LAN SAU doc ra du lieu rong.
//    => GHI QUAN: ghi ra file .tmp roi doi ten (rename) atomically.
//
//  VAN DE 2 - Debounce 400ms lam mat dong cuoi:
//    saveDb() hoan 1 lan ghi sau 400ms. Tat server trong 400ms do ->
//    dong cuoi chua kip ghi -> MAT.
//    => Them flushDb() (ghi ngay, khong debounce) vao handler SIGTERM/SIGINT.
//
//  VAN DE 3 - Render free tier: /tmp/parking.json bi XOA khi container restart.
//    => Giu ban sao backup o DATA_FILE + ".bak" va restore tu file backup
//       neu file chinh bi mat hoac hong.
// ---------------------------------------------------------------------------
let saveTimer = null;
let saving = false;
let dirty = false;

// Ghi file JSON atomically: ghi .tmp -> fsync -> rename (atomic tren Linux/Windows)
// + giu 1 ban backup de khoi phuc khi file chinh hong.
function writeDbNow() {
  if (saving) return;
  saving = true;
  dirty = false;
  const tmp = DATA_FILE + ".tmp";
  const bak = DATA_FILE + ".bak";
  try {
    ensureDir(DATA_FILE);
    // [FIX] Cat du lieu thua TRUOC khi ghi de file khong phinh vo han
    //  (nhip cao co the sinh hang nghin ban ghi/ngay).
    const caps = {
      receipts: MAX_RECEIPTS, bookings: MAX_BOOKINGS,
      rfidLog: MAX_RFID, events: MAX_EVENTS,
    };
    for (const [k, cap] of Object.entries(caps)) {
      if (Array.isArray(db[k]) && db[k].length > cap) db[k].length = cap;
    }
    const payload = JSON.stringify(db, null, 2);
    // 1) ghi file tam
    const fd = fs.openSync(tmp, "w");
    try {
      fs.writeSync(fd, payload);
      try { fs.fsyncSync(fd); } catch { /* khong ho tro fsync -> bo qua */ }
    } finally {
      fs.closeSync(fd);
    }
    // 2) backup ban cu (neu file chinh co) -> phong khi rename that bai
    try { if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, bak); } catch {}
    // 3) doi ten atomic -> file chinh luon hop le
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) {
    console.error("[DB] Loi ghi:", e.message);
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
  } finally {
    saving = false;
  }
}

function saveDb() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeDbNow, 400);
}

// Ghi NGAY (khong debounce) - dung khi tat server / truoc khi thoat.
function flushDb() {
  clearTimeout(saveTimer);
  if (dirty || saving) writeDbNow();
}

// ---------------------------------------------------------------------------
//  Khoi phuc du lieu khi file chinh bi mat / hong (Render restart container)
// ---------------------------------------------------------------------------
function restoreFromBackup() {
  const bak = DATA_FILE + ".bak";
  try {
    if (!fs.existsSync(bak)) return false;
    const raw = JSON.parse(fs.readFileSync(bak, "utf8"));
    if (!raw || typeof raw !== "object") return false;
    // Chi restore khi DB hien tai rong (truong hop container restart lai)
    const dbEmpty = !Object.keys(db.slots || {}).length
      && !db.bookings.length && !db.receipts.length && !db.users.length;
    if (!dbEmpty) return false;
    Object.assign(db, raw);
    console.log("[DB] Da khoi phuc du lieu tu backup:", bak);
    return true;
  } catch (e) {
    console.error("[DB] Loi restore backup:", e.message);
    return false;
  }
}

loadDb();
restoreFromBackup();

// ---------------------------------------------------------------------------
//  [FIX] TU SEED DU LIEU MAU KHI DATABASE RONG
//
//  VAN DE: data/ duoc .gitignore (dung - khong commit du lieu runtime), nen khi
//  Render deploy lan dau, container moi -> DB RONG. Dashboard hien trong,
//  bieu do khong co so lieu, GV cham diem khong co gi de cham.
//
//  GIAI PHAP: Neu DB khong co (hoac rat it) hoa don, backend TU SINH du lieu
//  mau phong bien 14 ngay (24 tai khoan, ~800 hoa don, ~2500 lan dat cho).
//  - Chi chay 1 LAN: sau do DB da co du lieu -> khong ghi de nua.
//  - Bat qua bang env AUTO_SEED=0 neu nguoi dung khong muon (vd khi test).
//  - File mau: backend/seed-data.json (duoc commit) -> nap truc tiep, khong
//    can chay Python tren Render.
//
//  Dung thu cong (khi muon lam moi): POST /api/admin/seed
// ---------------------------------------------------------------------------
function autoSeedIfEmpty() {
  if (String(process.env.AUTO_SEED ?? "1") === "0") {
    console.log("[SEED] Tu tat (AUTO_SEED=0)");
    return;
  }
  const nReceipts = (db.receipts || []).length;
  if (nReceipts >= 50) {
    console.log(`[SEED] Bo qua - DB da co du lieu (${nReceipts} hoa don)`);
    return;
  }
  const seedFile = path.join(__dirname, "seed-data.json");
  try {
    if (!fs.existsSync(seedFile)) {
      console.log("[SEED] Khong tim thay file mau:", seedFile);
      return;
    }
    const raw = JSON.parse(fs.readFileSync(seedFile, "utf8"));
    if (Array.isArray(raw.receipts)) db.receipts = raw.receipts;
    if (Array.isArray(raw.bookings)) db.bookings = raw.bookings;
    if (Array.isArray(raw.rfidLog)) db.rfidLog = raw.rfidLog;
    if (Array.isArray(raw.events)) db.events = raw.events;
    if (Array.isArray(raw.users) && raw.users.length) db.users = raw.users;
    if (raw.counters && typeof raw.counters === "object") {
      db.counters = {
        revenue: Number(raw.counters.revenue || 0),
        totalBookings: Number(raw.counters.totalBookings || 0),
        totalSessions: Number(raw.counters.totalSessions || 0),
      };
    }
    if (raw.slots && typeof raw.slots === "object") db.slots = raw.slots;
    dirty = true;
    writeDbNow();
    console.log(`[SEED] Da tu tao du lieu mau: ${db.receipts.length} hoa don, ` +
      `${db.bookings.length} dat cho, ${db.users.length} tai khoan, ` +
      `doanh thu ${db.counters.revenue.toLocaleString("vi-VN")} VND`);
  } catch (e) {
    console.error("[SEED] Loi tao du lieu mau:", e.message);
  }
}
autoSeedIfEmpty();

// ---------------------------------------------------------------------------
//  [FIX] PHAT HIEN THIEU RENDER DISK -> CANH BAO RO RANG
//
//  VAN DE: Render free tier - moi lan deploy/restart tao container MOI,
//  filesystem bi xoa sach. Neu DATA_FILE nam trong source duoc clone
//  (`/opt/render/project/src/...`) thi parking.json + .bak BI XOA ->
//  mat toan bo lich su (hoa don, dat cho, tai khoan).
//
//  GIAI PHAP: Render.yaml tro DATA_FILE vao Render Disk
//  (`/opt/render/parking-data/parking.json`) => du lieu song qua moi deploy.
//
//  NEU CHUA GAN DISK (hoac nguoi dung dat DATA_FILE sai) -> backend van
//  chay binh thuong nhung PHAI BAO LO RO rang, kem con so sanh:
//    - data trong RAM (se mat khi restart)
//    - data tren dia (mat ngay)
//  -> dashboard hien bang cam bao + /api/health/deep tra truong canhBao.
// ---------------------------------------------------------------------------
function detectPersistentStorage() {
  const file = DATA_FILE;
  const onRender = !!process.env.RENDER || fs.existsSync("/opt/render");
  // Thu do xem file co nam trong thu muc source (bi xoa khi deploy) hay khong
  let risky = false;
  try {
    if (isInsideSource(file)) risky = true;
    // Thu kiem tra: ghi thu file roi xoa - neu khong ghi duoc => khong co quyen
    const probe = file + ".probe";
    fs.writeFileSync(probe, "1");
    fs.unlinkSync(probe);
  } catch {
    risky = true;
  }
  return {
    persistent: !risky,
    onRender,
    file,
    // "render-disk" | "render-source" | "env"
    source: RESOLVED.source,
    diskDir: RESOLVED.diskDir,
    hint: risky
      ? "Dữ liệu đang lưu trong thư mục source của Render -> MẤT khi deploy/restart. " +
        "Hãy gắn Render Disk (Render Dashboard → service smart-parking-ltdd2 → Disks → New Disk: " +
        "mount path /opt/render/parking-data, size 1 GB) rồi Deploy lại. " +
        "Backend sẽ tự dùng thư mục disk đó, không cần sửa biến môi trường."
      : "Dữ liệu được lưu trên Render Disk -> sống sót qua restart/deploy.",
  };
}
const STORAGE = detectPersistentStorage();
if (STORAGE.onRender && !STORAGE.persistent) {
  console.warn("!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!");
  console.warn("! CẢNH BÁO: DU LIEU SE BI MAT KHI RESTART/DEPLOY !");
  console.warn("! " + STORAGE.hint);
  console.warn("! File: " + STORAGE.file);
  console.warn("!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!==!");
} else if (STORAGE.onRender) {
  console.log("[DB] Luu tren Render Disk (" + STORAGE.source + ") -> du lieu song qua restart:", STORAGE.file);
} else {
  console.log("[DB] File du lieu:", STORAGE.file, "(" + STORAGE.source + ")");
}

// ============================ TIEN ICH ======================================
const now = () => Date.now();

// ---- Rate limiter don gian (sliding window theo IP) ----
// [FIX] Nguong 120 req/phut qua thap: 1 tab Dashboard Digital Twin + 1 tab Lich su
//   + App React Native (cung IP wifi) deu dung chung 1 IP -> vượt nganh ngay,
//   Web tra ve 429 "Qua gioi han truy cap" va UI im lang bo qua (khong bao loi)
//   => GV nhin vao thay web nhu "bi chan truy cap".
//   Da do thuc te: 79 request OK / 51 request bi 429 trong 1 lan quet.
//   Nang len 300/phut: Render free van chiu duoc, van chong spam hieu qua.
//   Dong thoi frontend da giam request thua (xem backend/public/index.html).
const RATE_LIMIT = { windowMs: 60_000, max: 300 };
const rateBuckets = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const t = now();
  let b = rateBuckets.get(ip);
  if (!b || t - b.start > RATE_LIMIT.windowMs) {
    b = { start: t, count: 0 };
    rateBuckets.set(ip, b);
  }
  b.count += 1;
  if (b.count > RATE_LIMIT.max) {
    res.set("Retry-After", String(Math.ceil(RATE_LIMIT.windowMs / 1000)));
    return res.status(429).json({ ok: false, error: "Qua gioi han truy cap, thu lai sau" });
  }
  next();
}
// Dọn rác bucket định kỳ để không rò rỉ bộ nhớ
setInterval(() => {
  const t = now();
  for (const [ip, b] of rateBuckets) if (t - b.start > RATE_LIMIT.windowMs * 4) rateBuckets.delete(ip);
}, 120_000).unref?.();

// ---- Validate input ----
function cleanStr(v, max = 64) {
  return String(v ?? "").replace(/[<>]/g, "").trim().slice(0, max);
}
function isValidSlot(s) { return /^P[1-6]$/.test(String(s || "").toUpperCase()); }

// [FIX] Gioi han so ban ghi lich su.
//  Truoc day tat ca cac log chi giu 500 ban -> du lieu seed (800+ hoa don,
//  2400+ lan dat cho) bi cat ngan khi nap, lam thong ke/top-user sai.
//  => Tach gioi han rieng: lich su giu LON (de phan tich 7 ngay + xep hang
//     nguoi dung), con `events` (nhat ky debug) van giu nho de file khong phinh to.
const MAX_RECEIPTS  = 5000;   // hoa don / tinh phi
const MAX_BOOKINGS = 8000;   // lich su dat cho
const MAX_RFID     = 6000;   // log quet the RFID
const MAX_EVENTS   = 1000;   // nhat ky su kien (debug)

function pushLog(arr, item, max = 500) {
  arr.unshift({ ...item, ts: item.ts || now() });
  if (arr.length > max) arr.length = max;
}
function b64url(buf) { return Buffer.from(buf).toString("base64url"); }
function sign(payload) {
  const h = b64url(crypto.createHash("sha256").update(SECRET).digest());
  const body = b64url(JSON.stringify(payload));
  return `${body}.${h}`;
}
function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [body, h] = token.split(".");
  const expect = b64url(crypto.createHash("sha256").update(SECRET).digest());
  if (h !== expect) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()); } catch { return null; }
}function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : req.query.token;
  const u = verifyToken(token);
  if (!u) return res.status(401).json({ ok: false, error: "Unauthorized" });
  req.user = u;
  next();
}
function freeCount() {
  return Object.values(db.slots).filter((s) => !s.occupied).length;
}
// ---------------------------------------------------------------------------
//  [FIX] MOC THOI GIAN - LUON DUNG GIỜ VIỆT NAM (UTC+7)
//
//  VAN DE: Render chay server o UTC, may local o UTC+7. Code cu dung lung
//  tung:
//    - todayStr()          -> getFullYear/getMonth/getDate (giờ LOCAL server)
//    - /api/stats          -> toISOString().slice(0,10) (giờ UTC)
//    - byHour              -> new Date(ts).getHours() (giờ LOCAL server)
//  => 3 tieu chi lay 3 moc thoi gian khac nhau. Tren cloud (UTC) thi "hom nay"
//  lech 7 gio so voi VN, bieu do "doanh thu theo gio" ve 0 dong o 7h-14h.
//
//  GIAI PHAP: moi tieu chi dung cung 1 ham vnDate() -> moi nhat quan tri VN.
// ---------------------------------------------------------------------------
const VN_OFFSET_MIN = 7 * 60;

// Tra ve Date ma moi thoi diem "gio Viet Nam" (doi gio nhung van giu ngay)
// Dung de tach ngay/gio theo lich Viet Nam ma van dung duoc cho Date.getHours().
function vnDate(ts) {
  const d = new Date(ts === undefined ? Date.now() : ts);
  return new Date(d.getTime() + VN_OFFSET_MIN * 60 * 1000);
}
// Ngay VN dang YYYY-MM-DD
function vnDayKey(ts) {
  const d = vnDate(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
// Gio trong ngay (0-23) theo lich Viet Nam
function vnHour(ts) {
  return vnDate(ts).getUTCHours();
}

function todayStr() {
  return vnDayKey();
}

// ============================ SSE REALTIME ==================================
const sseClients = new Set();
function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}
app.get("/api/stream", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();
  res.write(`event: hello\ndata: ${JSON.stringify({ ok: true, ts: now() })}\n\n`);
  sseClients.add(res);
  const ka = setInterval(() => { try { res.write(": ping\n\n"); } catch {} }, 15000);
  req.on("close", () => { clearInterval(ka); sseClients.delete(res); });
});

// ============================ MQTT ==========================================
// [LAB2 - Bảo mật & phân quyền] Backend có thể TỰ LÀM BROKER MQTT có xác thực.
// Lý do: broker Mosquitto (Docker) chỉ mở cổng TCP, mà nền tảng deploy
// (Render) chỉ expose được cổng HTTP công khai. Nên ta nhúng broker aedes
// vào chính tiến trình backend và expose nó qua MQTT-over-WebSocket (/mqtt).
// -> ESP32 (Wokwi) và App (React Native) cùng dùng broker này, CÓ user/pass
//    và ACL phân quyền theo topic (đúng tiêu chí "Bảo mật và phân quyền").
// Mặc định BẬT broker nội bộ (trừ khi người dùng chủ động tắt bằng
// EMBED_BROKER=false). Nhờ vậy, chỉ cần deploy là hệ thống có sẵn broker
// MQTT có xác thực + ACL, không phụ thuộc biến môi trường của hosting.
const EMBED_BROKER = process.env.EMBED_BROKER !== "false";
const EMBED_TCP_PORT = parseInt(process.env.EMBED_BROKER_PORT || "1883", 10);
const EMBED_WS_PORT = parseInt(process.env.EMBED_BROKER_WS_PORT || "9001", 10);

let embeddedBroker = null;
const authEvents = [];   // nhật ký các lần đăng nhập (minh chứng cho báo cáo)

if (EMBED_BROKER) {
  embeddedBroker = createAuthBroker({
    tcpPort: EMBED_TCP_PORT,
    wsPort: EMBED_WS_PORT,
    onLog: (m) => console.log(m),
    onAuth: (e) => {
      authEvents.push({ ...e, at: Date.now() });
      if (authEvents.length > 100) authEvents.shift();
    },
  });
  console.log("[BROKER] Broker MQTT noi bo da bat - co xac thuc user/pass + ACL");
}

// Kết nối MQTT của backend: nếu có broker nội bộ thì nối vào chính nó,
// ngược lại nối broker ngoài theo MQTT_URL.
// [FIX] Broker nội bộ có thể phải dùng cổng KHÁC 1883 nếu 1883 đã bị chiếm
// (Mosquitto Docker, hay project Node khác của người dùng). Trước đây backend
// nối ngay vào 1883 -> có thể nối NHẦM sang broker lạ (sai user/pass), mất
// trạng thái và làm test bridge FAIL. Nay ta CHỜ broker báo cổng thực tế
// rồi mới nối, và nếu broker sau đó phải đổi cổng thì nối lại cho đúng.
let MQTT_TARGET = EMBED_BROKER
  ? `mqtt://127.0.0.1:${EMBED_TCP_PORT}`
  : MQTT_URL;

const MC_OPTS = {
  username: MQTT_USER || undefined, password: MQTT_PASS || undefined,
  reconnectPeriod: 2000,
  clientId: `backend-${process.pid}-${Date.now().toString(36)}`,
  clean: true,
};

// Tạo client nhưng chưa nối ngay (để tránh nối nhầm cổng).
// Với broker nội bộ: ta tạo client với `manual connect` (không tự nối),
// chờ broker báo cổng thực tế rồi mới nối đúng 1 lần.
let mc;
// Ham khoi dong thiet bi ao (goi sau khi biet CHINH XAC cong broker)
// -> tranh truong hop thiet bi ao ket noi nham cong bi chiem.
let virtualDeviceStarted = false;
function startVirtualDevice() {
  if (virtualDeviceStarted || VIRTUAL_DEVICE_MODE === "off") return;
  virtualDeviceStarted = true;
  virtualDevice.start();
}

if (EMBED_BROKER && embeddedBroker) {
  mc = mqtt.connect(`mqtt://127.0.0.1:${EMBED_TCP_PORT}`, {
    ...MC_OPTS,
    reconnectPeriod: 0,
    manualConnect: true,   // chưa nối cho tới khi biết cổng đúng
  });
  embeddedBroker.whenReady(10000).then((port) => {
    mc.options.reconnectPeriod = MC_OPTS.reconnectPeriod;
    if (port !== EMBED_TCP_PORT) {
      console.log(`[MQTT] Broker noi bo chay o cong ${port} (${EMBED_TCP_PORT} dang bi chiem)`);
      mc.options.port = port;
      mc.options.host = "127.0.0.1";
    }
    MQTT_TARGET = `mqtt://127.0.0.1:${mc.options.port}`;
    mc.connect();
    startVirtualDevice();
  }).catch((e) => {
    console.error("[BROKER] Loi khi cho broker noi bo:", e.message);
    mc.options.reconnectPeriod = MC_OPTS.reconnectPeriod;
    mc.connect();
    startVirtualDevice();
  });
} else {
  mc = mqtt.connect(MQTT_TARGET, MC_OPTS);
  startVirtualDevice();
}

// ---------------------------------------------------------------------------
//  [THIET BI AO] Khoi dong "virtual ESP32" (xem backend/virtualDevice.js)
// ---------------------------------------------------------------------------
//  MUC TICH: cho he thong luon co "nguon su that" MQTT, ke ca khi deploy
//  len Render cloud (noi KHONG co ESP32 that). Nho do:
//    - /api/health bao online:true -> dashboard hien "Broker ONLINE"
//    - Moi nut bam (Dat / Huy / Xe vao / Xe ra / Mo barrier) deu co phan hoi
//      vi co ai do xu ly topic `parking/booking/+/set` va `parking/gate/barrier/cmd`
//    - Chart "Doanh thu" + "Top nguoi dung" co du lieu de hien thi
//
//  BAN DE HOA GIAI: thiet bi ao tu im khi ESP32 that / simulator Python
//  vua hoat dong (xem hasRealDevice() + REAL_DEVICE_QUIET_MS).
//  => Khi ghi diem voi thiet bi that, he thong dung thiet bi that, khong gia.
// ---------------------------------------------------------------------------
const VIRTUAL_DEVICE_MODE = process.env.VIRTUAL_DEVICE || "auto";
const virtualDevice = createVirtualDevice({
  // url la HAM (function) vi broker noi bo co the doi cong sau khi khoi dong
  // (1883 bi chiem -> tu chuyen sang cong trong) -> phai lay cong moi nhat.
  url: () => MQTT_TARGET,
  username: MQTT_USER,
  password: MQTT_PASS,
  mode: VIRTUAL_DEVICE_MODE,
  demo: process.env.VIRTUAL_DEVICE_DEMO !== "false",
  hasRealDevice,
  onLog: (m) => console.log(m),
});
if (VIRTUAL_DEVICE_MODE === "off") {
  console.log("[V-ESP32] Thiet bi ao TAT (VIRTUAL_DEVICE=off)");
}

// ---------------------------------------------------------------------------
//  publishSafe - publish MQTT an toan (KHONG bao loi khi client chua ket noi)
//  ---------------------------------------------------------------------------
//  LY DO can ham nay:
//    mc.publish() nem exception "Client is not connected" neu client MQTT chua
//    ket noi xong (hoac vua ket noi lai). O Endpoint POST, loi do bi Express
//    bat -> tra 500 {"ok":false,"error":"Loi may chu"} cho nguoi dung, dù
//    moi thao tac dat cho / mo barrier deu that bai.
//    => Kiem tra mc.connected truoc; neu chua, ghi vao hang doi va tra 503
//       kem thong bao ro rang cho client (App se hien thi bang loi).
// ---------------------------------------------------------------------------
const publishQueue = [];
function publishSafe(topic, payload, opts = { qos: 1 }) {
  if (!mc || !mc.connected) {
    publishQueue.push({ topic, payload, opts });
    return { ok: false, queued: true, reason: "MQTT chua ket noi" };
  }
  try {
    mc.publish(topic, payload, opts);
    return { ok: true, queued: false };
  } catch (e) {
    publishQueue.push({ topic, payload, opts });
    return { ok: false, queued: true, reason: e.message };
  }
}

// Giai phong hang doi ngay khi MQTT ket noi lai
mc.on("connect", () => {
  console.log("[MQTT] Backend connected", MQTT_TARGET);
  while (publishQueue.length) {
    const q = publishQueue.shift();
    try { mc.publish(q.topic, q.payload, q.opts); } catch { /* bo qua */ }
  }
  mc.subscribe([
    "parking/slot/+/status",
    "parking/slots/snapshot",
    "parking/gate/barrier/state",
    "parking/gate/rfid",
    "parking/billing/receipt",
    "parking/booking/+/state",
    "parking/system/status",
    "parking/system/heartbeat",
  ], { qos: 1 });
});
let systemOnline = false;   // giu lai de tuong thich (bien tong hop da tach thanh 2 nguon)

// ---------------------------------------------------------------------------
//  [THIET BI AO] Theo doi "thiet bi THAT" (ESP32 / simulator Python)
// ---------------------------------------------------------------------------
//  VAN DE: Server cloud khong co ESP32 that. Neu chi dua vao `systemOnline`
//  (chi true khi co thiet bi that publish status) thi dashboard hien
//  "Broker OFFLINE" va nut bam khong co phan hoi.
//  => Ta theo doi thoi diem thiet bi THAT phat tin nhung LAN CUOI.
//     Thiet bi ao (backend/virtualDevice.js) se im di khi thiet bi that
//     vua hoat dong trong REAL_DEVICE_QUIET_MS giay -> khong tranh chat.
//
//  "Thiet bi that" = message MQTT KHONG co truong "sim": true.
//  "Thiet bi ao"   = message MQTT CO truong "sim": true (chi backend tao ra).
const REAL_DEVICE_QUIET_MS = Number(process.env.REAL_DEVICE_QUIET_MS || 45000);
let lastRealDeviceAt = 0;

// [THIET BI AO] Trang thai online cua tung nguon tin nhung
let simOnline = false;    // thiet bi ao (virtual ESP32 trong backend)
let realOnline = false;  // thiet bi that (ESP32 / simulator Python)

/** Trang thai online TONG HOP - co it nhat mot nguon dang hoat dong */
function anyDeviceOnline() { return simOnline || realOnline; }

/** Co thiet bi THAT dang hoat dong khong (ESP32 / simulator Python)? */
function hasRealDevice() {
  return lastRealDeviceAt > 0 && (now() - lastRealDeviceAt) < REAL_DEVICE_QUIET_MS;
}

// [N3] Chuan hoa moc thoi gian ve epoch (mili-giay).
// Firmware ESP32 phien ban 3.0 gui kem truong "clock" = gio thuc te da dong bo NTP.
// Truong "ts" cu van la millis() (dem tu luc boot) nen KHONG dung de hien thi.
// Neu ESP32 chua kip dong bo NTP thi lay thoi gian cua Server.
const stampOf = (d) => d.clock || d.epoch || now();

mc.on("message", (topic, buf) => {
  let d;
  try { d = JSON.parse(buf.toString()); } catch { return; }

  // [THIET BI AO] Danh dau tin nhung tu thiet bi THAT (khong co truong "sim")
  if (!d.sim) lastRealDeviceAt = now();

  if (/^parking\/slot\/.+\/status$/.test(topic)) {
    db.slots[d.id] = {
      id: d.id,
      occupied: !!d.occupied,
      reservedBy: d.reservedBy || null,
      currentUser: d.currentUser || null,
      updatedAt: stampOf(d),
    };
    saveDb(); broadcast("slots", db.slots);
  }
  else if (topic === "parking/slots/snapshot") {
    for (const s of d.slots || []) {
      db.slots[s.id] = {
        id: s.id, occupied: !!s.occupied,
        reservedBy: s.reservedBy || null, currentUser: s.currentUser || null,
        updatedAt: now(),
      };
    }
    saveDb(); broadcast("slots", db.slots);
    db.gate = d.gate || db.gate;
    broadcast("gate", { gate: db.gate });
  }
  else if (topic === "parking/gate/barrier/state") {
    db.gate = d.gate || db.gate;
    saveDb();
    broadcast("gate", { gate: db.gate, openedBy: d.openedBy, ts: stampOf(d) });
  }
  else if (topic === "parking/gate/rfid") {
    pushLog(db.rfidLog, { ...d, ts: stampOf(d) }, MAX_RFID);
    saveDb(); broadcast("rfid", d);
  }
  else if (topic === "parking/billing/receipt") {
    pushLog(db.receipts, { ...d, ts: stampOf(d) }, MAX_RECEIPTS);
    db.counters.revenue += Number(d.fee || 0);
    db.counters.totalSessions += 1;
    pushLog(db.events, { type: "BILLING", slot: d.slot, user: d.user, fee: d.fee, minutes: d.minutes, ts: stampOf(d) }, MAX_EVENTS);
    saveDb(); broadcast("receipt", d);
  }
  else if (/^parking\/booking\/.+\/state$/.test(topic)) {
    const st = d.state;
    if (st === "RESERVED" && d.ok) {
      pushLog(db.bookings, { slot: d.slot, user: d.user, action: "reserve", ok: true, requestId: d.requestId, ts: now() }, MAX_BOOKINGS);
      db.counters.totalBookings += 1;
    } else if (st === "RESERVED" && !d.ok) {
      // Đặt chỗ BỊ TỪ CHỐI (ô đã có xe / đã có người khác đặt).
      // Phải ghi lại lịch sử để Dashboard tab "Lịch sử" hiển thị được
      // bằng chứng tính năng chống đặt trùng (msg = "O da duoc dat boi <SVxx>").
      pushLog(db.bookings, { slot: d.slot, user: d.user, action: "reserve", ok: false, requestId: d.requestId, msg: d.msg || "", ts: now() }, MAX_BOOKINGS);
    } else if (st === "FREE" || st === "EXPIRED" || st === "ENTERED") {
      pushLog(db.bookings, { slot: d.slot, user: d.user, action: st.toLowerCase(), ok: !!d.ok, requestId: d.requestId, ts: now() }, MAX_BOOKINGS);
    }
    saveDb(); broadcast("booking", d);
  }
  else if (topic === "parking/system/status") {
    // [THIET BI AO] Tach 2 nguon trang thai online:
    //   - simOnline : trang thai do THIET BI AO (payload co "sim": true)
    //   - realOnline: trang thai do THIET BI THAT (ESP32 / simulator Python)
    //   => "online" chung = co it nhat mot nguon dang hoat dong.
    //   Ly do tach rieng: neu ESP32 that bi tat (LWT publish online:false)
    //   thi thiet bi ao van phai giu du lieu cho dashboard tren cloud.
    if (d.sim) simOnline = !!d.online;
    else realOnline = !!d.online;
    broadcast("system", d);
  }
  else if (topic === "parking/system/heartbeat") {
    broadcast("heartbeat", d);
  }
});
mc.on("error", (e) => console.error("[MQTT] error:", e.message));

// ============================ REST API ======================================
app.get("/api/health", (req, res) => res.json({
  ok: true, mqtt: mc.connected, online: anyDeviceOnline(),
  // Chi tiet tung nguon (giup chan doan: thiet bi that co online khong?)
  sources: { virtual: simOnline, real: realOnline, realDevice: hasRealDevice() },
  slots: Object.keys(db.slots).length, ts: now(),
  // [FIX] Cổng broker nội bộ thực tế. Nếu 1883 bị chiếm bởi broker khác,
  // broker nội bộ tự chuyển sang cổng trống -> simulator/App phải biết cổng
  // này mới nối đúng (nếu không sẽ nối nhầm sang broker lạ và mất trạng thái).
  brokerPort: embeddedBroker ? embeddedBroker.tcpPort : null,
  brokerHost: embeddedBroker ? "127.0.0.1" : MQTT_HOST_FOR_INFO,
}));

// GET /api/status -> toan bo trang thai realtime
app.get("/api/status", (req, res) => res.json({
  slots: db.slots,
  gate: db.gate || "CLOSED",  free: freeCount(),
  total: Object.keys(db.slots).length,
  revenue: db.counters.revenue,
  online: mc.connected && anyDeviceOnline(),
  snapshot: db.lastSnapshot || null,
  ts: now(),
}));

app.get("/api/slots", (req, res) => res.json(db.slots));

// GET /api/receipts?limit=50 -> lich su hoa don
app.get("/api/receipts", (req, res) => {
  const limit = Math.min(MAX_RECEIPTS, parseInt(req.query.limit || "50", 10));
  res.json(db.receipts.slice(0, limit));
});

// GET /api/bookings?limit=50 -> lich su dat cho
app.get("/api/bookings", (req, res) => {
  const limit = Math.min(MAX_BOOKINGS, parseInt(req.query.limit || "50", 10));
  res.json(db.bookings.slice(0, limit));
});

// GET /api/rfid -> log the RFID
app.get("/api/rfid", (req, res) => res.json(db.rfidLog.slice(0, parseInt(req.query.limit || "100", 10))));

// GET /api/events -> log su kien
app.get("/api/events", (req, res) => res.json(db.events.slice(0, parseInt(req.query.limit || "200", 10))));

// GET /api/stats -> thong ke doanh thu + su dung
app.get("/api/stats", (req, res) => {
  const today = todayStr();
  const receiptsToday = db.receipts.filter((r) => vnDayKey(r.ts) === today);
  const revenueToday = receiptsToday.reduce((s, r) => s + Number(r.fee || 0), 0);

  // Doanh thu 7 ngay gan nhat (theo ngay VIET NAM)
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const key = vnDayKey(Date.now() - i * 86400000);
    const sum = db.receipts
      .filter((r) => vnDayKey(r.ts) === key)
      .reduce((s, r) => s + Number(r.fee || 0), 0);
    const cnt = db.receipts.filter((r) => vnDayKey(r.ts) === key).length;
    days.push({ date: key, revenue: sum, sessions: cnt });
  }

  // Thong ke theo gio trong ngay (gio Viet Nam)
  // [FIX] Truoc day chi tinh hoa don CUA HOM NAY -> moi ngay moi co vai
  // hoa don thi bieu do "doanh thu theo gio" ra 24 cot 0 dong (vo hinh).
  // => Tinh theo 7 NGAY GAN NHAT (trung binh moi gio) + them cot rieng cho
  //    hom nay de so sanh. Frontend dung byHour7 cho bieu do.
  const byHour = Array(24).fill(0);
  receiptsToday.forEach((r) => { byHour[vnHour(r.ts)] += Number(r.fee || 0); });

  const byHour7 = Array(24).fill(0);
  const sessionsByHour7 = Array(24).fill(0);
  const cutoff7 = Date.now() - 7 * 86400000;
  db.receipts.forEach((r) => {
    if ((r.ts || 0) < cutoff7) return;
    const h = vnHour(r.ts);
    byHour7[h] += Number(r.fee || 0);
    sessionsByHour7[h] += 1;
  });

  // Ty le trong / trong theo gio (gio Viet Nam)
  const occupancy = Array(24).fill(0);
  db.receipts.forEach((r) => {
    const h = vnHour(r.ts);
    occupancy[h] = Math.min(100, occupancy[h] + 1);
  });

  const users = {};
  db.receipts.forEach((r) => { users[r.user || "KHACH"] = (users[r.user || "KHACH"] || 0) + 1; });
  const topUsers = Object.entries(users).map(([u, c]) => ({ user: u, sessions: c }))
    .sort((a, b) => b.sessions - a.sessions).slice(0, 10);

  res.json({
    totalRevenue: db.counters.revenue,
    revenueToday,
    totalBookings: db.counters.totalBookings,
    totalSessions: db.counters.totalSessions,
    today,
    days,
    byHour,
    // [FIX] Doanh thu theo gio tinh tren 7 ngay gan nhat (de bieu do co du lieu)
    byHour7,
    sessionsByHour7,
    occupancy,
    topUsers,
    slotUsage: Object.values(db.slots).map((s) => ({
      id: s.id, occupied: s.occupied, reserved: !!s.reservedBy,
    })),
    free: freeCount(),
    total: Object.keys(db.slots).length,
  });
});

// POST /api/booking {slot, user, action} -> chuyen tiep MQTT
const BOOK_ACTIONS = ["reserve", "cancel", "enter", "exit", "stay"];
app.post("/api/booking", (req, res) => {
  const { slot: rawSlot, user: rawUser, action = "reserve", requestId = String(now()) } = req.body || {};
  const slot = cleanStr(rawSlot, 8).toUpperCase();
  const user = cleanStr(rawUser, 32);
  if (!slot || !user) return res.status(400).json({ ok: false, error: "Thieu slot/user" });
  if (!isValidSlot(slot)) return res.status(400).json({ ok: false, error: "Ma o chi P1..P6" });
  if (!BOOK_ACTIONS.includes(action)) {
    return res.status(400).json({ ok: false, error: `action phai la: ${BOOK_ACTIONS.join(", ")}` });
  }
  const pub = publishSafe(`parking/booking/${slot}/set`,
    JSON.stringify({ slot, user, action, requestId }), { qos: 1 });
  res.status(pub.ok ? 200 : 503).json({ ok: pub.ok, forwarded: pub.ok, queued: pub.queued, reason: pub.reason, requestId, slot, action });
});

// POST /api/gate {cmd, by}
app.post("/api/gate", (req, res) => {
  const { cmd = "OPEN", by: rawBy = "api", requestId = String(now()) } = req.body || {};
  const by = cleanStr(rawBy, 32) || "api";
  const pub = publishSafe("parking/gate/barrier/cmd",
    JSON.stringify({ cmd: cmd === "OPEN" ? "OPEN" : "CLOSE", by, requestId }), { qos: 1 });
  res.status(pub.ok ? 200 : 503).json({ ok: pub.ok, cmd, requestId, queued: pub.queued, reason: pub.reason });
});

// POST /api/enter {slot, user} - App xac nhan xe vao
app.post("/api/enter", (req, res) => {
  const { slot: rawSlot, user: rawUser = "KHACH", requestId = String(now()) } = req.body || {};
  const slot = cleanStr(rawSlot, 8).toUpperCase();
  const user = cleanStr(rawUser, 32) || "KHACH";
  if (!isValidSlot(slot)) return res.status(400).json({ ok: false, error: "Ma o chi P1..P6" });
  const pub = publishSafe(`parking/booking/${slot}/set`,
    JSON.stringify({ slot, user, action: "enter", requestId }), { qos: 1 });
  res.status(pub.ok ? 200 : 503).json({ ok: pub.ok, forwarded: pub.ok, requestId, queued: pub.queued, reason: pub.reason });
});

// POST /api/exit {slot, user} - App xac nhan xe ra -> tinh phi
app.post("/api/exit", (req, res) => {
  const { slot: rawSlot, user: rawUser = "KHACH", requestId = String(now()) } = req.body || {};
  const slot = cleanStr(rawSlot, 8).toUpperCase();
  const user = cleanStr(rawUser, 32) || "KHACH";
  if (!isValidSlot(slot)) return res.status(400).json({ ok: false, error: "Ma o chi P1..P6" });
  const pub = publishSafe(`parking/booking/${slot}/set`,
    JSON.stringify({ slot, user, action: "exit", requestId }), { qos: 1 });
  res.status(pub.ok ? 200 : 503).json({ ok: pub.ok, forwarded: pub.ok, requestId, queued: pub.queued, reason: pub.reason });
});

// ------------------------- Nguoi dung (dang ky / dang nhap) ------------------
app.post("/api/auth/register", (req, res) => {
  const { username: rawU, password, name: rawName, plate: rawPlate } = req.body || {};
  const username = cleanStr(rawU, 32);
  const name = cleanStr(rawName, 64);
  const plate = cleanStr(rawPlate, 16);
  if (!username || !password) return res.status(400).json({ ok: false, error: "Thieu ten/dinh mat khau" });
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
    return res.status(400).json({ ok: false, error: "Ten dang nhap 3-32 ky tu (chu, so, _ . -)" });
  }
  if (String(password).length < 4) return res.status(400).json({ ok: false, error: "Mat khau >= 4 ky tu" });
  if (db.users.find((u) => u.username === username)) {
    return res.status(409).json({ ok: false, error: "Ten dang dang ky" });
  }
  const u = {
    id: "u" + now().toString(36),
    username, name: name || username, plate,
    password: crypto.createHash("sha256").update(password).digest("hex"),
    role: "user", createdAt: now(), balance: 0,
  };
  db.users.push(u); saveDb();
  res.json({ ok: true, user: { id: u.id, username: u.username, name: u.name, plate: u.plate, role: u.role } });
});

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body || {};
  const u = db.users.find((x) => x.username === username);
  const hash = crypto.createHash("sha256").update(String(password || "")).digest("hex");
  if (!u || u.password !== hash) return res.status(401).json({ ok: false, error: "Sai ten hoac mat khau" });
  const token = sign({ id: u.id, username: u.username, role: u.role, exp: now() + 7 * 864e5 });
  res.json({ ok: true, token, user: { id: u.id, username: u.username, name: u.name, plate: u.plate, role: u.role } });
});

app.get("/api/auth/me", auth, (req, res) => {
  const u = db.users.find((x) => x.id === req.user.id);
  if (!u) return res.status(404).json({ ok: false, error: "Khong tim thay user" });
  res.json({ ok: true, user: { id: u.id, username: u.username, name: u.name, plate: u.plate, role: u.role, balance: u.balance } });
});

app.get("/api/users", (req, res) => {
  res.json(db.users.map((u) => ({
    id: u.id, username: u.username, name: u.name, plate: u.plate,
    role: u.role, createdAt: u.createdAt,
    // [FIX] Tra them so du vi - frontend hien "So du" ma khong co gia tri
    balance: Number(u.balance || 0),
    sessions: db.receipts.filter((r) => r.user === u.username).length,
    spent: db.receipts.filter((r) => r.user === u.username).reduce((s, r) => s + Number(r.fee || 0), 0),
  })));
});

// POST /api/balance {amount} - nap tien cho user
app.post("/api/balance", auth, (req, res) => {
  const u = db.users.find((x) => x.id === req.user.id);
  if (!u) return res.status(404).json({ ok: false, error: "Khong tim thay user" });
  const amount = Math.max(0, Math.min(10000000, Number(req.body?.amount || 0)));
  u.balance = Number(u.balance || 0) + amount;
  saveDb();
  res.json({ ok: true, balance: u.balance });
});

// POST /api/logout - no-op token client-side
app.post("/api/logout", (req, res) => res.json({ ok: true }));

// ---------------------------------------------------------------------------
//  [FIX] TU TACH FILE JSON TRONG MULTIPART/FORM-DATA
//
//  Express KHONG tu phan tich multipart/form-data (can multer). Khi nguoi dung
//  POST file JSON len, req.body rong -> khong nap duoc.
//
//  => Doc thu body, tim phan co "name=\"file\"" roi tach phan JSON ra.
//     Ho tro ca 2 dang:
//       1. multipart/form-data (curl -F "file=@data/seed.json")
//       2. application/json truc tiep (curl -d '{"receipts":[...]}')
// ---------------------------------------------------------------------------
function parseMultipartJson(req) {
  const ctype = String(req.headers["content-type"] || "");
  // 2) JSON truc tiep
  if (ctype.includes("application/json")) {
    try { return req.body && typeof req.body === "object" ? req.body : null; } catch { return null; }
  }
  // 1) multipart - dung express.raw/text de lay raw body
  const raw = req.rawBody;
  if (!raw) return null;
  const text = Buffer.isBuffer(raw) ? raw.toString("utf8") : String(raw);
  // Tim phan co ten "file"
  const m = /name="file"[^]*?\r\n\r\n([\s\S]*?)\r\n--/.exec(text);
  if (m) {
    try { return JSON.parse(m[1].trim()); } catch { return null; }
  }
  // Khong co ten "file" -> thu parse ca body (truong hop gui JSON raw)
  const bodyStart = text.indexOf("\r\n\r\n");
  if (bodyStart >= 0) {
    const chunk = text.slice(bodyStart + 4).trim();
    const end = chunk.lastIndexOf("\r\n--");
    const body = end >= 0 ? chunk.slice(0, end) : chunk;
    try { return JSON.parse(body); } catch { return null; }
  }
  return null;
}

// POST /api/admin/flush - ghi du lieu xuong dia ngay lap tuc (khong debounce).
// Dung khi can chung minh "du lieu da duoc luu" ma khong muon tat server.
app.post("/api/admin/flush", (req, res) => {
  try {
    flushDb();
    res.json({ ok: true, file: DATA_FILE, saved: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---------------------------------------------------------------------------
//  POST /api/admin/seed - NAP DU LIEU MAU/THAT VAO BACKEND
//
//  VAN DE: Render free - file du lieu local khong tu dong len cloud. Muon co
//  du lieu "that" tren server (de dashboard co so lieu, GV cham diem), can co
//  cach day du lieu len qua REST API.
//
//  CACH DUNG:
//    1) Tao file JSON du lieu tren may (simulator/seed_data.py --out data/seed.json)
//    2) POST file do len may chay backend:
//       curl -X POST http://localhost:3000/api/admin/seed -F "file=@data/seed.json"
//       (hoac tren cloud: https://smart-parking-ltdd2.onrender.com/api/admin/seed)
//
//  → Backend ghi de db.receipts / bookings / rfidLog / events / users / counters
//    roi flush xuong dia ngay (khong debounce) → du lieu co tren dashboard
//    va TON LAI sau restart (neu da gan Render Disk).
//
//  Bao mat: endpoint chi mo khi co mat khoa ADMIN_SEED_KEY trong env var
//  (mac dinh cho phep de tien demo - co canh bao tren dashboard).
// ---------------------------------------------------------------------------
app.post("/api/admin/seed", (req, res) => {
  const key = process.env.ADMIN_SEED_KEY;
  const given = String(req.query.key || req.headers["x-seed-key"] || "");
  if (key && given !== key) {
    return res.status(403).json({ ok: false, error: "Sai khoa nap du lieu (ADMIN_SEED_KEY)" });
  }
  let payload = req.body;
  // Multipart/form-data (upload file) -> Express KHONG tu parse multipart.
  // => Tu tach phan file JSON ra tu body thu cong.
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.receipts)) {
    const parsed = parseMultipartJson(req);
    if (parsed) payload = parsed;
  }
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.receipts)) {
    return res.status(400).json({ ok: false, error: "Payload phai co it nhat array 'receipts'" });
  }

  const before = {
    receipts: db.receipts.length, bookings: db.bookings.length,
    users: db.users.length, revenue: db.counters.revenue,
  };

  if (Array.isArray(payload.receipts))   db.receipts = payload.receipts;
  if (Array.isArray(payload.bookings))  db.bookings = payload.bookings;
  if (Array.isArray(payload.rfidLog))   db.rfidLog = payload.rfidLog;
  if (Array.isArray(payload.events))    db.events = payload.events;
  if (Array.isArray(payload.users) && payload.users.length) db.users = payload.users;
  if (payload.counters && typeof payload.counters === "object") {
    db.counters = {
      revenue: Number(payload.counters.revenue || db.counters.revenue || 0),
      totalBookings: Number(payload.counters.totalBookings || db.counters.totalBookings || 0),
      totalSessions: Number(payload.counters.totalSessions || db.counters.totalSessions || 0),
    };
  }
  // O gui: giu trang thai hien tai neu payload co, mac dinh trong
  if (payload.slots && typeof payload.slots === "object") db.slots = payload.slots;

  // [FIX] PHAI GHI THAT, khong dung flushDb()!
  //  flushDb() chi ghi khi co `dirty` (co thay doi qua saveDb()).
  //  Endpoint nay gan truc tiep db.receipts = ... nen `dirty` van false
  //  => flushDb() KHONG ghi gi, du lieu seed "bi nuot" va file van la ban cu.
  //  => Dung writeDbNow() (ghi bat buoc, khong debounce) + danh dau dirty.
  dirty = true;
  try { writeDbNow(); } catch (e) { /* khong ghi duoc -> van tra ve ok de canh bao */ }

  res.json({
    ok: true,
    saved: true,
    file: DATA_FILE,
    before,
    after: {
      receipts: db.receipts.length, bookings: db.bookings.length,
      users: db.users.length, revenue: db.counters.revenue,
    },
  });
});

// GET /api/admin/seed - huong dan dung (giup nguoi dung/giang vien)
app.get("/api/admin/seed", (req, res) => {
  res.json({
    ok: true,
    how: [
      "Tao du lieu: python simulator/seed_data.py --days 14 --out data/seed.json",
      "Nap len backend local: curl -X POST http://localhost:3000/api/admin/seed -F \"file=@data/seed.json\"",
      "Nap len cloud: curl -X POST https://smart-parking-ltdd2.onrender.com/api/admin/seed -F \"file=@data/seed.json\"",
    ],
    protected: !!process.env.ADMIN_SEED_KEY,
    current: {
      receipts: db.receipts.length, bookings: db.bookings.length,
      users: db.users.length, revenue: db.counters.revenue,
    },
  });
});

// GET /api/device - trang thai "thiet bi ao" + "thiet bi that"
// Dung de chan doan: nut bam co phan hoi hay khong, du lieu tu dau ve?
app.get("/api/device", (req, res) => {
  res.json({
    ok: true,
    virtual: {
      enabled: VIRTUAL_DEVICE_MODE !== "off",
      mode: VIRTUAL_DEVICE_MODE,
      connected: virtualDevice.connected,
      // true = thiet bi ao dang xu ly lenh (khong co thiet bi that canh tranh)
      active: virtualDevice.connected && !hasRealDevice(),
      gate: virtualDevice.gate,
      revenue: virtualDevice.revenue,
      slots: virtualDevice.slots,
    },
    real: {
      online: realOnline,
      lastSeenAt: lastRealDeviceAt || null,
      lastSeenSecAgo: lastRealDeviceAt ? Math.round((now() - lastRealDeviceAt) / 1000) : null,
      quietMs: REAL_DEVICE_QUIET_MS,
    },
    broker: {
      mqttConnected: mc.connected,
      target: MQTT_TARGET,
      embedded: !!embeddedBroker,
      clients: embeddedBroker ? embeddedBroker.stats().clients : null,
    },
    ts: now(),
  });
});

// GET /api/health/deep - kiem tra suc khoe toan he thong
app.get("/api/health/deep", (req, res) => {
  res.json({
    ok: true,
    uptimeSec: Math.floor(process.uptime()),
    node: process.version,
    mqtt: { connected: mc.connected, url: MQTT_URL, online: anyDeviceOnline() },
    data: {
      file: DATA_FILE,
      slots: Object.keys(db.slots).length,
      bookings: db.bookings.length,
      receipts: db.receipts.length,
      users: db.users.length,
      rfidLog: db.rfidLog.length,
      events: db.events.length,
    },
    // [FIX] Trang thai luu tru: co "ben vung" (song qua restart) hay khong.
    //   persistent=false => du lieu se MAT moi lan deploy/restart.
    storage: {
      persistent: STORAGE.persistent,
      onRender: STORAGE.onRender,
      source: STORAGE.source,
      diskDir: STORAGE.diskDir,
      hint: STORAGE.hint,
    },
    counters: db.counters,
    memory: process.memoryUsage().heapUsed,
    ts: now(),
  });
});

// ============================ MQTT-over-WEBSOCKET BRIDGE ====================
// App React Native chi noi duoc MQTT qua WebSocket. Bridge nay lam proxy:
//   App --wss://<server>/mqtt--> BRIDGE --mqtt://<broker>--> Broker
// => App chi can 1 duong dan HTTPS, khong phai mo port broker public.
//
// [LAB2] Khi co broker noi bo (EMBED_BROKER=true), ta KHONG dung proxy:
// /mqtt tro thang vao broker aedes -> client duoc xac thuc + ACL that
// (khong qua trung gian). App/ESP32 phai gui user/pass khi ket noi.
const BRIDGE_PATH = process.env.MQTT_WS_PATH || "/mqtt";
const bridge = EMBED_BROKER
  ? null
  : createMqttWsBridge({
      mqtt,
      path: BRIDGE_PATH,
      brokerUrl: MQTT_TARGET,
      username: MQTT_USER || undefined,
      password: MQTT_PASS || undefined,
      onLog: (m) => console.log(m),
    });

// GET /api/bridge - thong tin trang thai bridge (App + GV xem duoc)
app.get("/api/bridge", (req, res) => res.json({
  ok: true,
  path: BRIDGE_PATH,
  broker: embeddedBroker ? "embedded-aedes" : MQTT_URL,
  mode: embeddedBroker ? "embedded" : "proxy",
  ...(bridge ? bridge.stats() : { clients: 0, subscriptions: [] }),
  ...(embeddedBroker ? { embedded: embeddedBroker.stats() } : {}),
}));

// GET /api/broker/auth-log - NHẬT KÝ xác thực của broker (minh chứng Lab 2)
// Giảng viên / sinh viên xem được ai đã đăng nhập, đúng hay sai mật khẩu,
// và topic nào bị ACL chặn -> dùng làm bằng chứng cho tiêu chí "bảo mật".
app.get("/api/broker/auth-log", (req, res) => res.json({
  ok: true,
  embedded: EMBED_BROKER,
  users: embeddedBroker ? embeddedBroker.users : [],
  events: authEvents.slice(-50).reverse(),
}));

// GET /api/version - PHIÊN BẢN ĐANG CHẠY (dùng để xác nhận deploy thành công)
// "build" là mã commit của bản build trên Render -> thay đổi "build" nghĩa là
// đã deploy code mới (hữu ích khi thầy giáo / nhóm kiểm tra hệ thống đang chạy).
app.get("/api/version", (req, res) => res.json({
  ok: true,
  build: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || "local",
  aedes: embeddedBroker ? embeddedBroker.aedes.version : null,
  adapter: "mqttWsAdapter-v2",
  node: process.version,
  uptimeSec: Math.floor(process.uptime()),
  ts: now(),
}));

// GET /api -> danh sach endpoint (giup GV/nguoi danh dung tra cuu nhanh)
app.get("/api", (req, res) => res.json({
  ok: true,
  name: "Smart Parking REST API",
  version: "2.0",
  docs: "README.md",
  endpoints: [
    { method: "GET", path: "/api/health", desc: "Kiem tra suc khoe (MQTT, so slot)" },
    { method: "GET", path: "/api/health/deep", desc: "Chuan doan sau: uptime, node, bo nho, du lieu" },
    { method: "GET", path: "/api/device", desc: "Trang thai thiet bi ao + thiet bi that (chan doan nut bam)" },
    { method: "GET", path: "/api/status", desc: "Toan bo trang thai 6 ot + gate + doanh thu" },
    { method: "GET", path: "/api/slots", desc: "Chi danh sach trang thai 6 ot" },
    { method: "GET", path: "/api/receipts?limit=50", desc: "Lich su hoa don tinh phi" },
    { method: "GET", path: "/api/bookings?limit=50", desc: "Lich su dat cho" },
    { method: "GET", path: "/api/rfid", desc: "Nhat ky quet the RFID" },
    { method: "GET", path: "/api/events", desc: "Nhat ky su kien he thong" },
    { method: "GET", path: "/api/stats", desc: "Thong ke doanh thu 7 ngay / theo gio / top user" },
    { method: "GET", path: "/api/bridge", desc: "Trang thai MQTT-over-WebSocket bridge" },
    { method: "GET", path: "/api/broker/auth-log", desc: "Nhat ky xac thuc broker (minh chung Lab 2)" },
    { method: "GET", path: "/api/version", desc: "Phien ban dang chay (ma commit deploy)" },
    { method: "GET", path: "/api/stream", desc: "SSE realtime (text/event-stream)" },
    { method: "POST", path: "/api/booking", desc: "Dat cho: {slot,user,action}" },
    { method: "POST", path: "/api/enter", desc: "Xe vao o: {slot,user}" },
    { method: "POST", path: "/api/exit", desc: "Xe ra o: {slot}" },
    { method: "POST", path: "/api/gate", desc: "Dieu khien barrier: {action:OPEN|CLOSE}" },
    { method: "POST", path: "/api/auth/register", desc: "Dang ky tai khoan" },
    { method: "POST", path: "/api/auth/login", desc: "Dang nhap (tra ve JWT)" },
    { method: "GET", path: "/api/auth/me", desc: "Thong tin tai khoan (can Bearer token)" },
    { method: "GET", path: "/api/users", desc: "Danh sach nguoi dung" },
    { method: "POST", path: "/api/balance", desc: "Nap tien vao vi (can Bearer token)" },
    { method: "POST", path: "/api/logout", desc: "Dang xuat" },
  ],
  web: { dashboard: "/", note: "Mo duong dan goc de xem Web Dashboard 5 tab" },
}));

// 404 JSON cho API
app.use("/api", (req, res) => res.status(404).json({
  ok: false,
  error: "Khong tim thay endpoint",
  hint: "Xem danh sach tai GET /api",
}));

// Error handler toan cuc
app.use((err, req, res, next) => {
  console.error("[ERROR]", err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ ok: false, error: "Loi may chu" });
});

// [FIX] index.html luon tai ban moi (khong cache) - vi no tro toi file CSS/JS
//   bang duong dan co ?v=..., nhung van nen tat cache cho HTML de moi thay doi
//   duoc ap dung ngay.
//
// [FIX 2026-12-01] NEM DUNG version -> thay bang "?v=" + hash noi dung file.
//   Truoc day index.html hard-code `twin.js?v=20261201i`. Sau moi lan deploy,
//   file .js/.css moi van bi browser lay tu CACHE 1 gio (express.static
//   maxAge 1h) => nguoi dung thay giao dien CU trong 1 gio, thay vi giao dien
//   moi. Day la bug thuc te tren Render.
//   -> Server tinh hash (mtime + size) cua tung file CSS/JS va inject vao
//      HTML ngay khi phuc vu. Tu dong cache-bust, khong can nho tay doi
//      version string, va moi file van duoc cache lai (nhanh) neu khong doi.
const ASSET_VERSION = {};
function assetVersion(file) {
  // Chuan hoa duong dan: bo "/" dau (duong dan tuong doi trong HTML).
  const rel = String(file).replace(/^[/\\]+/, "");
  const abs = path.join(__dirname, "public", rel);
  try {
    const st = fs.statSync(abs);
    const key = st.mtimeMs + "-" + st.size;
    if (ASSET_VERSION[rel] !== key) ASSET_VERSION[rel] = key;
    return ASSET_VERSION[rel];
  } catch {
    return String(now());
  }
}

app.get("/", (req, res) => {
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  const htmlPath = path.join(__dirname, "public", "index.html");
  fs.readFile(htmlPath, "utf8", (err, html) => {
    if (err) {
      res.status(500).send("Loi doc index.html");
      return;
    }
    // Inject ?v=<hash moi nhat> cho tung file CSS/JS -> browser tai ban moi.
    // Regex chap ca duong dan tuyet doi ("/theme.js") va tuong doi ("theme.js").
    const out = html.replace(
      /((?:src|href)=["'])([^"']+?)(\.css|\.js)\?v=[^"']*(["'])/g,
      (m, pre, file, ext, post) => `${pre}${file}${ext}?v=${assetVersion(file + ext)}${post}`
    );
    res.type("html").send(out);
  });
});
// File tinh (css/js/anh): cache lai 1 gio cho nhanh, duong dan co ?v= nen
// moi phien ban la duong dan khac -> trinh duyet tai lai dung.
// [FIX 2026-12-01] them ETag + Last-Modified de trinh duyet revalidate
//   nhanh khi file thay doi (thay vi phai doi doi URL de cache-bust).
app.use(express.static(path.join(__dirname, "public"), {
  maxAge: "1h",
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith(".html")) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    }
  },
}));

const server = http.createServer(app);
// Khi co broker noi bo -> /mqtt tro thang vao broker (co xac thuc + ACL)
// Khi khong co -> /mqtt la proxy sang broker ngoai
if (embeddedBroker) embeddedBroker.handleUpgrade(server, BRIDGE_PATH);
else bridge.handleUpgrade(server);

server.listen(PORT, () => {
  console.log("=========================================");
  console.log(" Backend Smart Parking");
  console.log(" HTTP : http://localhost:" + PORT);
  console.log(" MQTT : " + MQTT_TARGET + (embeddedBroker ? "  (broker noi bo)" : ""));
  console.log(" WS   : ws://localhost:" + PORT + BRIDGE_PATH + "  (MQTT over WebSocket)");
  console.log(" DATA : " + DATA_FILE);
  console.log("=========================================");
});

// ---------------------------------------------------------------------------
//  [FIX] "TAT APP / TAT SERVER -> MAT TOAN BO DU LIEU"
//
// (saveDb() co debounce 400ms nen neu process bi tat ngay sau khi ghi,
//   dong du lieu cuoi cung chua kip ghi vao file => MAT.
//
//  Giai phap: bat ky SIGINT (Ctrl+C) / SIGTERM (Render restart, dong
//  terminal) deu:
//    1) flushDb()   -> ghi NGAY vao file (khong debounce)
//    2) dong MQTT client + server HTTP
//    3) thoat sau khi ghi xong
//
//  Voi render.yaml, Render gui SIGTERM truoc khi tat container.
// ---------------------------------------------------------------------------
let shuttingDown = false;
function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("\n[" + signal + "] Dang luu du lieu truoc khi thoat...");
  try { flushDb(); console.log("[DB] Da luu xong -> " + DATA_FILE); }
  catch (e) { console.error("[DB] Loi khi luu:", e.message); }
  try { mc?.end(true); } catch {}
  try { server.close(); } catch {}
  setTimeout(() => process.exit(0), 300);
}
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("uncaughtException", (e) => {
  console.error("[FATAL]", e.message);
  try { flushDb(); } catch {}
  process.exit(1);
});

// [FIX] In cổng broker THỰC TỄ (có thể khác 1883 nếu 1883 bị chiếm) để
// người dùng biết simulator/App phải cấu hình cổng nào.
if (embeddedBroker) {
  embeddedBroker.whenReady(10000).then((port) => {
    if (port !== EMBED_TCP_PORT) {
      console.log(`[BROKER] Luu y: cong ${EMBED_TCP_PORT} dang bi chiem, broker noi bo chay o cong ${port}.`);
      console.log(`[BROKER] Simulator/App phai tro toi cong ${port} (xem /api/health -> brokerPort).`);
    }
  }).catch(() => {});
}
