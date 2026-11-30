// ============================================================================
//  THIET BI AO (VIRTUAL ESP32) - CHAY NGAY TRONG BACKEND
//  ---------------------------------------------------------------------------
//  VAN DE GOC (nguyen nhan "bam nut khong duoc" tren Render cloud):
//    - Server cloud (Render) chi co Backend + broker, KHONG co ESP32 that.
//    - Backend la "lau cai" - no KHONG tu phan hoi lenh MQTT.
//    => Nut tren Dashboard publish `parking/booking/P4/set` ... ma KHONG co
//       ai subscribe topic do -> trang thai khong doi -> nguoi dung thay
//       "bam khong duoc", va /api/health bao online:false (Broker OFFLINE).
//
//  GIAI PHAP:
//    File nay tao MOT client MQTT giong het ESP32 that (cung user/pass,
//    cung topic, cung co che giu cho 5 phut, cung tinh phi). No chay trong
//    chinh tien trinh Backend nen khi deploy len Render, he thong luon co
//    "nguon su that" va moi nut bam deu co phan hoi.
//
//  BAN DE HOA GIAI (de dong thuat voi ESP32 that):
//    - ESP32 that / simulator Python KHONG gan co "sim" trong payload.
//    - Thiet bi ao LUON gan "sim": true trong moi message.
//    => Backend phan biet duoc: message co "sim" -> tu thiet bi ao gui
//       (khong coi la hoat dong cua ESP32 that), nguoc lai -> thiet bi that.
//
//  CHE DO:
//    VIRTUAL_DEVICE = "auto" (mac dinh) | "on" | "off"
//      - off : khong bao gio bat thiet bi ao.
//      - on  : luon bat, luon xu ly lenh (dung khi demo co y muon).
//      - auto: chi xu ly lenh khi KHONG co thiet bi that nao phat tin nhung
//              trong 45 giay gan nhat (REAL_DEVICE_QUIET_MS).
//              => ESP32 that + simulator Python thay the thiet bi ao
//                 ngay khi chung ket noi (khong tranh chat).
//
//  LUU Y: moi topic publish deu co "retain" + "sim": true de backend nhan
//  dung du khi vua khoi dong lai (Render free tier restart container).
// ============================================================================

import mqtt from "mqtt";

const SLOTS = ["P1", "P2", "P3", "P4", "P5", "P6"];

// ---- Tham so tinh phi (giong simulator + firmware ESP32) --------------------
const FEE_PER_HOUR = 3000;   // 3000đ / giay (lam tron len)
const FREE_MINUTES = 30;     // 30 phut dau mien phi
const BOOKING_TIMEOUT = 300; // giu cho toi da 5 phut (300s)

/**
 * Tinh phi giu xe.
 * @param {number} minutes so phut da gui
 * @returns {number} so tien (dong)
 */
function calcFee(minutes) {
  if (minutes <= FREE_MINUTES) return 0;
  return Math.ceil(minutes / 60) * FEE_PER_HOUR;
}

/**
 * Tao thiet bi ao (virtual ESP32).
 *
 * @param {object} opts
 *   - url         : dia chi broker (vd "mqtt://127.0.0.1:1883")
 *   - username    : user MQTT (esp32 - full quyen)
 *   - password    : mat khau MQTT
 *   - mode        : "auto" | "on" | "off"
 *   - demo        : co tu dong mo phong xe vao/ra hay khong
 *   - hasRealDevice: () => boolean - true neu co thiet bi THAT dang hoat dong
 *   - onLog       : (msg) => void
 * @returns {object} doi tuong dieu khien (start/stop/state)
 */
export function createVirtualDevice({
  url = "mqtt://127.0.0.1:1883",
  username = "esp32",
  password = "esp32123",
  mode = "auto",
  demo = true,
  hasRealDevice = () => false,
  onLog = () => {},
} = {}) {
  // ---------------------------------------------------------------------------
  //  TRANG THAI THIET BI (gia lap dung trong firmware ESP32)
  // ---------------------------------------------------------------------------
  const state = {};
  for (const s of SLOTS) {
    state[s] = {
      occupied: false,
      reservedBy: null,
      currentUser: null,
      reserveAt: 0,
      enterAt: 0,
      leaveAt: 0,   // thoi diem xe ao se roi khoi (dung cho che do demo)
    };
  }

  let gate = "CLOSED";
  let gateOpenedBy = "";
  let revenue = 0;
  let counters = { bookings: 0, sessions: 0 };
  let client = null;
  let started = false;
  let stopped = false;
  const startedAt = Date.now();

  // Ngay khoi dong cho phep thiet bi that (ESP32/simulator) ket noi truoc
  const STARTUP_GRACE_MS = Number(process.env.VIRTUAL_DEVICE_STARTUP_GRACE_MS || 15000);

  const stamp = () => Date.now();

  // ---------------------------------------------------------------------------
  //  PUBLISH - moi payload deu gan "sim": true de backend phan biet
  // ---------------------------------------------------------------------------
  function pub(topic, obj, retain = false) {
    if (!client || !client.connected) return false;
    try {
      client.publish(topic, JSON.stringify({ ...obj, sim: true, clock: stamp() }), {
        qos: 1, retain,
      });
      return true;
    } catch {
      return false;
    }
  }

  function pubSlot(id) {
    const s = state[id];
    pub(`parking/slot/${id}/status`, {
      id,
      occupied: s.occupied,
      reservedBy: s.reservedBy,
      currentUser: s.currentUser,
      updatedAt: stamp(),
    }, true);
  }

  function pubSnapshot() {
    pub("parking/slots/snapshot", {
      slots: SLOTS.map((id) => ({
        id,
        occupied: state[id].occupied,
        reservedBy: state[id].reservedBy,
        currentUser: state[id].currentUser,
      })),
      gate,
      free: SLOTS.filter((id) => !state[id].occupied).length,
      revenue,
      ts: stamp(),
    }, true);
  }

  function pubGate() {
    pub("parking/gate/barrier/state", {
      gate, openedBy: gateOpenedBy, ts: stamp(),
    }, true);
  }

  function pubBookingState(slot, st, user, requestId, ok, msg) {
    pub(`parking/booking/${slot}/state`, {
      slot, state: st, user, requestId, ok, msg,
    }, false);   // KHONG retain: tranh ghi trung khi backend khoi dong lai
  }

  function pubRfid(card, slot, event, user) {
    pub("parking/gate/rfid", { card, slot, event, user, ts: stamp() }, false);
  }

  function pubReceipt(slot, user, minutes, fee) {
    pub("parking/billing/receipt", {
      slot, user, minutes, fee, ts: stamp(),
    }, false);   // KHONG retain: tranh tinh doanh thu lap doi khi restart
  }

  // ---------------------------------------------------------------------------
  //  XU LY LENH DAT CHO / XAC NHAN XE (giong firmware ESP32)
  // ---------------------------------------------------------------------------
  function handleBooking(slot, user, action, requestId) {
    if (!state[slot]) {
      pubBookingState(slot, "ERROR", user, requestId, false, "Sai ma o");
      return;
    }
    const s = state[slot];

    if (action === "reserve") {
      if (s.occupied) {
        pubBookingState(slot, "OCCUPIED", user, requestId, false, "O da co xe");
        return;
      }
      if (s.reservedBy && s.reservedBy !== user) {
        pubBookingState(slot, "RESERVED", user, requestId, false,
          `O da duoc dat boi ${s.reservedBy}`);
        return;
      }
      s.reservedBy = user;
      s.reserveAt = Date.now() / 1000;
      counters.bookings += 1;
      pubBookingState(slot, "RESERVED", user, requestId, true, "Dat o thanh cong, giu cho 5 phut");
      pubSlot(slot); pubSnapshot();
      onLog(`[V-ESP32] ${slot} dat cho boi ${user}`);
      return;
    }

    if (action === "cancel") {
      if (s.reservedBy === user) {
        s.reservedBy = null;
        pubBookingState(slot, "FREE", user, requestId, true, "Da huy dat");
        pubSlot(slot); pubSnapshot();
      } else {
        pubBookingState(slot, "ERROR", user, requestId, false, "Ban khong phai nguoi dat");
      }
      return;
    }

    if (action === "enter") {
      s.occupied = true;
      s.enterAt = Date.now() / 1000;
      s.currentUser = user;
      s.leaveAt = 0;
      counters.sessions += 1;
      pubRfid(`SIM${Math.floor(1000 + Math.random() * 8999)}`, slot, "ENTER", user);
      pubBookingState(slot, "ENTERED", user, requestId, true, "Da ghi nhan xe vao");
      pubSlot(slot); pubSnapshot();
      onLog(`[V-ESP32] Xe VAO ${slot} (${user})`);
      return;
    }

    if (action === "exit") {
      leaveSlot(slot, user);
      return;
    }

    if (action === "stay") {
      const minutes = 45;
      s.occupied = true;
      s.enterAt = Date.now() / 1000 - minutes * 60;
      s.currentUser = s.reservedBy || s.currentUser || "KHACH";
      pubSlot(slot); pubSnapshot();
      pubBookingState(slot, "FREE", user, requestId, true, "Da ghi nhan xe ra");
      onLog(`[V-ESP32] ${slot} gia lap da dung ${minutes} phut`);
    }
  }

  // Xe roi khoi o -> phat hoa don (30 phut mien phi, sau do 3000d/gio)
  function leaveSlot(slot, user) {
    const s = state[slot];
    const minutes = s.enterAt
      ? Math.max(1, Math.round((Date.now() / 1000 - s.enterAt) / 60))
      : 1;
    const who = user || s.currentUser || s.reservedBy || "KHACH";
    const fee = calcFee(minutes);
    revenue += fee;
    pubReceipt(slot, who, minutes, fee);
    s.occupied = false;
    s.reservedBy = null;
    s.currentUser = null;
    s.enterAt = 0;
    s.leaveAt = 0;
    pubBookingState(slot, "FREE", who, "", true, "O trong");
    pubSlot(slot); pubSnapshot();
    onLog(`[V-ESP32] Xe RA ${slot} - ${minutes} phut - ${fee} VND`);
  }

  function handleGate(cmd, by) {
    gate = cmd === "OPEN" ? "OPEN" : "CLOSED";
    gateOpenedBy = gate === "OPEN" ? (by || "api") : "";
    pubGate();
    onLog(`[V-ESP32] Barrier -> ${gate} by ${by || "api"}`);
  }

  // ---------------------------------------------------------------------------
  //  KIEM TRA "THIET BI THAT" CO DANG HOAT DONG KHONG
  // ---------------------------------------------------------------------------
  function shouldAct() {
    if (mode === "on") return true;
    if (mode !== "auto") return false;
    // Cho thiet bi that co hoi ket noi ngay khi backend vua khoi dong
    if (Date.now() - startedAt < STARTUP_GRACE_MS) return false;
    return !hasRealDevice();
  }

  // ---------------------------------------------------------------------------
  //  VONG LAP: heartbeat + het han giu cho + phong xe demo
  // ---------------------------------------------------------------------------
  function startLoops() {
    // --- Nhip song (moi 15s): republish status de backend nao cung biet online
    setInterval(() => {
      if (!shouldAct()) return;
      pub("parking/system/status", { online: true, ts: stamp() }, true);
      pub("parking/system/heartbeat", {
        uptime: Math.round(process.uptime()),
        wifi: -55,
        freeHeap: 120000,
        revenue,
        firmware: "3.0-virtual",
        clockOK: true,
        wdt: true,
      }, false);
    }, 15000);

    // --- Het han giu cho (5 phut) + tinh lai phong xe demo
    setInterval(() => {
      if (!shouldAct()) return;
      const nowSec = Date.now() / 1000;
      for (const id of SLOTS) {
        const s = state[id];
        if (s.reservedBy && !s.occupied && nowSec - s.reserveAt > BOOKING_TIMEOUT) {
          const user = s.reservedBy;
          s.reservedBy = null;
          pubBookingState(id, "EXPIRED", user, "", false, "Het han giu cho 5 phut");
          pubSlot(id); pubSnapshot();
          onLog(`[V-ESP32] ${id} het han giu cho (${user})`);
        }
        // Xe demo da het thoi gian dung -> xe ra (tao hoa don cho bieu do)
        if (s.occupied && s.leaveAt && nowSec >= s.leaveAt) {
          leaveSlot(id, s.currentUser);
        }
      }
    }, 5000);

    // --- Phong xe tu dong (che do demo) -> dashboard co du lieu so lieu
    if (demo) {
      setInterval(() => {
        if (!shouldAct()) return;
        const busy = SLOTS.filter((id) => state[id].occupied);
        const free = SLOTS.filter((id) => !state[id].occupied && !state[id].reservedBy);
        // Gioi han 2 xe cung luc -> bang do khong bi "chat" het o
        if (busy.length < 2 && free.length && Math.random() < 0.6) {
          const id = free[Math.floor(Math.random() * free.length)];
          const user = `KHACH${1 + Math.floor(Math.random() * 9)}`;
          // Gia lap xe da gui 40-120 phut -> khi xe ra se sinh hoa dong
          // (30 phut mien phi, sau do 3000d/gio) -> bieu do doanh thu co so.
          const parkedMinutes = 40 + Math.floor(Math.random() * 80);
          state[id].occupied = true;
          state[id].enterAt = Date.now() / 1000 - parkedMinutes * 60;
          state[id].currentUser = user;
          // Xe se roi sau 25-60 giay (de dashboard co chuyen dong theo doi)
          state[id].leaveAt = Date.now() / 1000 + 25 + Math.floor(Math.random() * 35);
          counters.sessions += 1;
          pubRfid(`SIM${Math.floor(1000 + Math.random() * 8999)}`, id, "ENTER", user);
          pubSlot(id); pubSnapshot();
          onLog(`[V-ESP32] Xe VAO ${id} (${user}, da gui ${parkedMinutes} phut)`);
        }
      }, 30000);
    }
  }

  // ---------------------------------------------------------------------------
  //  KET NOI MQTT
  // ---------------------------------------------------------------------------
  function connect() {
    // url co the la HAM (thi bi goi de lay dia chi broker moi nhat)
    const target = typeof url === "function" ? url() : url;
    client = mqtt.connect(target, {
      username: username || undefined,
      password: password || undefined,
      clientId: `virtual-esp32-${Date.now().toString(36)}`,
      clean: true,
      reconnectPeriod: 3000,
      connectTimeout: 20000,
    });

    client.on("connect", () => {
      onLog("[V-ESP32] Da ket noi broker (thiet bi ao)");
      client.subscribe("parking/booking/+/set", { qos: 1 });
      client.subscribe("parking/gate/barrier/cmd", { qos: 1 });
      // Bao online + gui trang thai hien tai (de backend ve dung do ho)
      pub("parking/system/status", { online: true, ts: stamp() }, true);
      for (const id of SLOTS) pubSlot(id);
      pubSnapshot(); pubGate();
    });

    client.on("message", (topic, buf) => {
      if (!shouldAct()) return;   // co thiet bi that -> thiet bi ao lui ra
      let d;
      try { d = JSON.parse(buf.toString()); } catch { return; }
      if (topic === "parking/gate/barrier/cmd") {
        handleGate(d.cmd, d.by);
      } else if (/^parking\/booking\/.+\/set$/.test(topic)) {
        handleBooking(d.slot, d.user || "", d.action || "", d.requestId || "");
      }
    });

    client.on("error", (e) => onLog(`[V-ESP32] Loi MQTT: ${e.message}`));
    client.on("reconnect", () => onLog("[V-ESP32] Dang ket noi lai broker..."));
  }

  return {
    get started() { return started; },
    get connected() { return !!(client && client.connected); },
    get slots() { return state; },
    get gate() { return gate; },
    get revenue() { return revenue; },
    /** Bat thiet bi ao (goi 1 lan luc khoi dong backend) */
    start() {
      if (started || stopped) return this;
      started = true;
      onLog(`[V-ESP32] Bat thiet bi ao (che do=${mode}, demo=${demo ? "co" : "khong"})`);
      connect();
      startLoops();
      return this;
    },
    /** Dung thiet bi ao */
    stop() {
      stopped = true;
      try { pub("parking/system/status", { online: false, ts: stamp() }, true); } catch {}
      try { client?.end(true); } catch {}
      return this;
    },
  };
}
