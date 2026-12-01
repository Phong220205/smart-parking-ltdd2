#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SEED DU LIEU THAT - Bai do xe thong minh (LTDD2)
=================================================
Sinh du lieu lich su "co that" cho backend:
  - Tai khoan nguoi dung (co mat khau hash SHA-256 nhu backend)
  - Lich su dat cho (reserve / cancel / entered / free / expired)
  - Hoa don tinh phi (dung cong thuc: <=30 phut = 0 dong, tren do lam tron gio)
  - Nhat ky quet the RFID
  - Nhat ky su kien he thong
  - Bo dem tong hop (revenue / totalBookings / totalSessions)

Dữ liệu trải đều trong 14 ngày gần nhất, có tương quan thực tế:
  - Giờ cao điểm (7-9h, 17-19h) nhiều xe hơn
  - Thứ 7/Chủ nhật đông hơn ngày thường
  - Thời lượng đỗ xe ngẫu nhiên theo phân phối lệch
  - Một số user "VIP" chiếm tỷ trọng lớn (để biểu đồ Top user có ý nghĩa)

Cách dung:
    python simulator/seed_data.py              # seed 14 ngay mac dinh
    python simulator/seed_data.py --days 30    # seed 30 ngay
    python simulator/seed_data.py --reset      # XOA het du lieu cu, chi giu lai tai khoan
    python simulator/seed_data.py --dry-run    # chi xem thong ke, khong ghi file
"""
import argparse
import hashlib
import json
import os
import random
import sys
from datetime import datetime, timedelta, timezone

# ------------------------------------------------------------------ CONFIG
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_FILE = os.path.join(ROOT, "data", "parking.json")
BACKUP = DATA_FILE + ".bak"

SLOTS = ["P1", "P2", "P3", "P4", "P5", "P6"]

# Dong chuan thuc te cua simulator/parking_simulator.py
FEE_PER_HOUR = 3000
FREE_MINUTES = 30

VN_TZ = timezone(timedelta(hours=7))

# ------------------------------------------------------------- DU LIEU MAU
# 24 tai khoan nguoi dung Viet Nam, phong biang cho moi truong
PEOPLE = [
    ("SV01", "Nguyen Van An",     "30A-123.45", "an.nguyen",     250000),
    ("SV02", "Tran Thi Binh",     "30B-234.56", "binh.tran",     180000),
    ("SV03", "Le Hoang Chung",    "51C-345.67", "chung.le",      320000),
    ("SV04", "Pham Thi Dung",     "51D-456.78", "dung.pham",     95000),
    ("SV05", "Vu Minh Duc",       "52E-567.89", "duc.vu",        410000),
    ("SV06", "Dang Thu Ha",        "30F-678.90", "ha.dang",       145000),
    ("SV07", "Bui Xuan Kien",     "29G-789.01", "kien.bui",      210000),
    ("SV08", "Do Thi Lan",        "36H-890.12", "lan.do",        75000),
    ("SV09", "Hoang Gia Huy",     "49K-901.23", "huy.hoang",     275000),
    ("SV10", "Ngo Minh Khanh",    "49L-012.34", "khanh.ngo",     130000),
    ("SV11", "Duong Hoai Linh",   "30M-123.45", "linh.duong",    88000),
    ("SV12", "Ly Quang Minh",     "51N-234.56", "minh.ly",       195000),
    ("SV13", "Phan Ngoc Anh",     "30P-345.67", "anh.phan",      165000),
    ("SV14", "Truong Thi Bich",    "52Q-456.78", "bich.truong",   62000),
    ("SV15", "Cao Van Cuong",     "30R-567.89", "cuong.cao",     355000),
    ("SV16", "Mai Thi Diem",      "51S-678.90", "diem.mai",      105000),
    ("SV17", "Ha Bao Son",        "36T-789.01", "son.ha",        72000),
    ("SV18", "Dinh Quoc Viet",    "49U-890.12", "viet.dinh",     240000),
    ("SV19", "Vu Ngoc Thanh",     "49V-901.23", "thanh.vu",      118000),
    ("SV20", "Chu Thi Lan Anh",   "30W-012.34", "anh.chu",       92000),
    ("SV21", "Long Anh Tuan",     "51X-123.45", "tuan.long",     385000),
    ("SV22", "Tran My Ngan",      "51Y-234.56", "ngan.tran",     112000),
    ("SV23", "Hoang Kim Oanh",    "30Z-345.67", "oanh.hoang",    64000),
    ("SV24", "Nguyen Huu Duc",    "52A-456.78", "duc.nguyen",    158000),
]

# Bien so xe pho bien (xe khach vang lai, khong co tai khoan)
WALK_IN = ["KHACH", "KHACH", "KHACH", "KHACH", "KHACH", "KHACH"]

CARDS = [f"RFID-{1000 + i * 37 % 9000:04d}" for i in range(60)]


# ------------------------------------------------------------------ TIEN ICH
def sha256(text):
    """Hash y nghia backend (sha256 tai khoan)."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def calc_fee(minutes):
    """Dung cong thuc tinh phi cua simulator: <=30 phut free, tren do lam tron gio."""
    if minutes <= FREE_MINUTES:
        return 0
    return ((minutes + 59) // 60) * FEE_PER_HOUR


def hhmm(dt):
    return dt.strftime("%H:%M")


def day_label(dt):
    """Ngay trong tuần tieng Viet (0=Thu 7)."""
    names = ["Chu nhat", "Thu hai", "Thu ba", "Thu tu", "Thu nam", "Thu sau", "Thu bay"]
    return names[dt.weekday()]


# ------------------------------------------------------------- KHOI TAO DB
def load_db():
    if os.path.exists(DATA_FILE):
        try:
            with open(DATA_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[!] Loi doc file du lieu, tao moi: {e}")
    return {}


def save_db(db):
    """Ghi atomic + giu ban backup (giong backend)."""
    tmp = DATA_FILE + ".tmp"
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(db, f, ensure_ascii=False, indent=1)
        f.flush()
        os.fsync(f.fileno())
    if os.path.exists(DATA_FILE):
        try:
            os.replace(DATA_FILE, BACKUP)
        except Exception:
            pass
    os.replace(tmp, DATA_FILE)
    print(f"[OK] Da ghi {len(open(DATA_FILE, encoding='utf-8').read())} bytes -> {DATA_FILE}")


# ------------------------------------------------------------------ SEED
def build_users(rng, now):
    """Tao tai khoan. Password mac dinh: <username>@123 (hash sha256 nhu backend)."""
    users = []
    for i, (uid, name, plate, _login, balance) in enumerate(PEOPLE):
        # Tai khoan duoc tao tu 60 ngay truoc, xen ke
        created = now - timedelta(days=rng.randint(20, 60), hours=rng.randint(0, 23))
        pwd_plain = f"{uid.lower()}@123"
        users.append({
            "id": f"u{uid.lower()}",
            "username": uid,
            "name": name,
            "plate": plate,
            "password": sha256(pwd_plain),
            "role": "user",
            "createdAt": int(created.timestamp() * 1000),
            "balance": balance,
        })
    return users


def parking_density(dt, rng):
    """So xe vao bai theo gio cua ngay - mo phong that."""
    hour = dt.hour
    weekday = dt.weekday()  # 0=Chu nhat
    is_weekend = weekday in (0, 6)

    # Ty le theo gio trong ngay (0.0 - 1.0)
    if 6 <= hour < 9:          # gio cao diem sang
        rate = 0.95
    elif 9 <= hour < 11:
        rate = 0.55
    elif 11 <= hour < 13:
        rate = 0.75
    elif 13 <= hour < 17:
        rate = 0.60
    elif 17 <= hour < 19:      # gio cao diem chiều
        rate = 1.00
    elif 19 <= hour < 21:
        rate = 0.50
    elif 21 <= hour < 23:
        rate = 0.25
    else:                      # 23h - 6h: it xe (chi xe dem o lau)
        rate = 0.02

    if is_weekend:
        rate *= 0.85
    else:
        rate *= 1.0

    # Ngay trong tuan thong thuong it xe hon (nghi le)
    if weekday == 0:
        rate *= 0.8

    return max(0.0, min(1.0, rate))


def pick_duration(rng):
    """Phan bo thoi luang do xe (phien bi lech ve phai)."""
    r = rng.random()
    if r < 0.22:
        return rng.randint(5, 30)        # duoi 30 phut -> free
    if r < 0.50:
        return rng.randint(31, 90)       # 30 phut - 1.5 gio
    if r < 0.80:
        return rng.randint(91, 240)      # 1.5 - 4 gio
    if r < 0.93:
        return rng.randint(241, 480)     # 4 - 8 gio
    if r < 0.985:
        return rng.randint(481, 600)     # 8 - 10 gio
    return rng.randint(601, 780)         # > 10 gio (den sang hom sau)


def build_history(days, rng, existing_users):
    """Sinh lich su dat cho + hoa don + RFID + events trong `days` ngay qua."""
    now = datetime.now(VN_TZ)
    start = now - timedelta(days=days)

    users = list(PEOPLE)
    # 3 user "VIP" dung nhieu hon -> Top user co y nghia
    vip = [u[0] for u in users[:3]]
    weights = []
    for u in users:
        w = 8 if u[0] in vip else 3
        weights.append(w)

    bookings, receipts, rfid_log, events = [], [], [], []
    revenue = 0
    total_bookings = 0
    total_sessions = 0

    # Duyet tung gio trong khoang thoi gian
    cur = start.replace(minute=0, second=0, microsecond=0)
    while cur < now:
        density = parking_density(cur, rng)
        # So xe vao bai trong gio nay.
        # Bai co 6 o, moi o trung binh 1.5 lan/gio vao+ra -> ~9 luot xe/gio
        # o gio cao diem, ~2 luot o gio thuong, ~0.3 o khuya.
        n_vehicles = int(density * rng.uniform(3.5, 9.0))
        for _ in range(n_vehicles):
            # Nghiem ngau nhiên trong gio
            enter_at = cur + timedelta(minutes=rng.randint(0, 59),
                                      seconds=rng.randint(0, 59))
            if enter_at >= now:
                continue

            slot = rng.choice(SLOTS)
            is_member = rng.random() < 0.62
            if is_member:
                uid = rng.choices([u[0] for u in users], weights=weights)[0]
            else:
                uid = rng.choice(WALK_IN)

            minutes = pick_duration(rng)
            fee = calc_fee(minutes)
            exit_at = enter_at + timedelta(minutes=minutes)
            if exit_at > now:
                # Phien van chua ket thuc -> chi ghi hoa don khi da ra
                continue

            # --- Dat cho (truoc khi vao) ---
            reserved_at = enter_at - timedelta(minutes=rng.randint(2, 25))
            request_id = f"seed-{int(reserved_at.timestamp() * 1000)}-{rng.randint(1000, 9999)}"
            bookings.append({
                "slot": slot, "user": uid, "action": "reserve", "ok": True,
                "requestId": request_id, "ts": int(reserved_at.timestamp() * 1000),
            })
            total_bookings += 1

            # --- Xe vao ---
            bookings.append({
                "slot": slot, "user": uid, "action": "entered", "ok": True,
                "requestId": request_id, "ts": int(enter_at.timestamp() * 1000),
            })

            # --- Quet the RFID ---
            card = rng.choice(CARDS)
            rfid_log.append({
                "card": card, "slot": slot, "event": "ENTER", "user": uid,
                "ts": int(enter_at.timestamp() * 1000), "sim": True,
                "clock": int(enter_at.timestamp() * 1000),
            })

            # --- Xe ra + hoa don ---
            bookings.append({
                "slot": slot, "user": uid, "action": "free", "ok": True,
                "requestId": request_id, "ts": int(exit_at.timestamp() * 1000),
            })
            rfid_log.append({
                "card": card, "slot": slot, "event": "EXIT", "user": uid,
                "ts": int(exit_at.timestamp() * 1000), "sim": True,
                "clock": int(exit_at.timestamp() * 1000),
            })

            receipts.append({
                "slot": slot, "user": uid, "minutes": minutes, "fee": fee,
                "ts": int(exit_at.timestamp() * 1000), "sim": True,
                "clock": int(exit_at.timestamp() * 1000),
            })
            revenue += fee
            total_sessions += 1

            events.append({
                "type": "BILLING", "slot": slot, "user": uid, "fee": fee,
                "minutes": minutes, "ts": int(exit_at.timestamp() * 1000),
            })
            events.append({
                "type": "ENTER", "slot": slot, "user": uid,
                "ts": int(enter_at.timestamp() * 1000),
            })

        cur += timedelta(hours=1)

    # Ghi chu cho cac lan dat cho bi tu choi (chong trung) - it xuyen
    n_reject = max(3, len(bookings) // 60)
    for _ in range(n_reject):
        t = start + timedelta(seconds=rng.randint(0, int((now - start).total_seconds())))
        bookings.append({
            "slot": rng.choice(SLOTS),
            "user": rng.choice([u[0] for u in users]),
            "action": "reserve", "ok": False,
            "requestId": f"seed-rej-{rng.randint(10000, 99999)}",
            "msg": f"O da duoc dat boi {rng.choice([u[0] for u in users])}",
            "ts": int(t.timestamp() * 1000),
        })

    # Sap xep theo thoi gian (moi nhat truoc)
    for lst in (bookings, receipts, rfid_log, events):
        lst.sort(key=lambda x: x.get("ts", 0), reverse=True)

    # Gioi han kich thuoc de file khong phinh to qua
    bookings = bookings[:4000]
    receipts = receipts[:2500]
    rfid_log = rfid_log[:3000]
    events = events[:2500]

    return {
        "bookings": bookings, "receipts": receipts,
        "rfidLog": rfid_log, "events": events,
        "counters": {
            "revenue": revenue,
            "totalBookings": total_bookings,
            "totalSessions": total_sessions,
        },
    }


def build_stats(rng, users, history):
    """Thong ke tong hop de in ra khi seed xong.
    Luu y: backend /api/stats sap xep "Top nguoi dung" theo SO SESSION
    (khong phai doanh thu) -> script cung thong ke theo sessions de khop."""
    from collections import Counter
    per_user = Counter(r["user"] for r in history["receipts"])          # doanh thu
    per_user_sessions = Counter(r["user"] for r in history["receipts"])  # so phien
    per_day = Counter()
    per_day_sessions = Counter()
    for r in history["receipts"]:
        dt = datetime.fromtimestamp(r["ts"] / 1000, VN_TZ)
        per_day[dt.strftime("%Y-%m-%d")] += r["fee"]
        per_day_sessions[dt.strftime("%Y-%m-%d")] += 1
    per_hour = Counter()
    for r in history["receipts"]:
        dt = datetime.fromtimestamp(r["ts"] / 1000, VN_TZ)
        per_hour[dt.hour] += r["fee"]
    return per_user, per_day, per_hour, per_user_sessions, per_day_sessions


def apply_user_stats(db, hist, rng):
    """Cap nhat thong ke tung tai khoan: so phien, tong chi tieu, so du con lai.

    Backend tu tinh `sessions`/`spent` tu receipts khi GET /api/users, nhung
    `balance` la truong luu trong DB -> script phai ghi cho nhat quan.
    """
    from collections import Counter
    spent = Counter()
    sessions = Counter()
    for r in hist["receipts"]:
        u = r.get("user") or "KHACH"
        spent[u] += int(r.get("fee") or 0)
        sessions[u] += 1

    for u in db.get("users", []):
        uid = u.get("username")
        s = sessions.get(uid, 0)
        sp = spent.get(uid, 0)
        u["sessions"] = s
        u["totalSpent"] = sp
        # So du = so du ban dau + nap them - chi tieu.
        # Nap them du de so du LUON duong (sinh vien khong co vi 0 dong),
        # va gia tri ngau nhien de cac tai khoan khac nhau.
        topup = sp + rng.randint(15000, 250000)
        u["balance"] = max(20000, int(u.get("balance", 0)) + topup - sp)
    return db


def main():
    ap = argparse.ArgumentParser(description="Seed du lieu that cho backend bai do xe")
    ap.add_argument("--days", type=int, default=14, help="So ngay lich su can tao (mac dinh 14)")
    ap.add_argument("--seed", type=int, default=20261202, help="Random seed de ket qua lap lai")
    ap.add_argument("--reset", action="store_true", help="XOA toan bo du lieu cu, chi tao lai")
    ap.add_argument("--keep-users", action="store_true", help="Giu nguyen tai khoan cu")
    ap.add_argument("--dry-run", action="store_true", help="Chi xem thong ke, khong ghi file")
    ap.add_argument("--file", default=DATA_FILE, help="Duong dan file du lieu")
    ap.add_argument("--out", default="", help="Xuat JSON du lieu ra file (de nap len backend/cloud)")
    ap.add_argument("--upload", default="", help="Nap du lieu len backend qua REST, vd http://localhost:3000")
    args = ap.parse_args()

    rng = random.Random(args.seed)
    now = datetime.now(VN_TZ)

    print(f"[i] Seed du lieu {args.days} ngay | seed={args.seed} | file={args.file}")

    db = load_db()

    # --- Tai khoan ---
    if args.reset:
        db = {}
        print("[i] Reset: da xoa toan bo du lieu cu")
    if not args.keep_users or not db.get("users"):
        db["users"] = build_users(rng, now)
        print(f"[i] Tao {len(db['users'])} tai khoan (mat khau: <mã>.@123, vd sv01@123)")
    else:
        print(f"[i] Giu nguyen {len(db.get('users', []))} tai khoan cu")

    # --- Lich su ---
    hist = build_history(args.days, rng, db.get("users", []))
    db["bookings"] = hist["bookings"]
    db["receipts"] = hist["receipts"]
    db["rfidLog"] = hist["rfidLog"]
    db["events"] = hist["events"]

    # --- Cap nhat thong ke tung tai khoan (so phien, tong chi tieu, so du) ---
    apply_user_stats(db, hist, rng)

    # Giu counters cu + moi
    old = db.get("counters", {}) or {}
    db["counters"] = {
        "revenue": int(old.get("revenue", 0)) + hist["counters"]["revenue"],
        "totalBookings": int(old.get("totalBookings", 0)) + hist["counters"]["totalBookings"],
        "totalSessions": int(old.get("totalSessions", 0)) + hist["counters"]["totalSessions"],
    }

    # --- O gui ---
    db.setdefault("gate", "CLOSED")
    db["slots"] = {
        s: {"id": s, "occupied": False, "reservedBy": None, "currentUser": None,
            "updatedAt": int(now.timestamp() * 1000)}
        for s in SLOTS
    }

    per_user, per_day, per_hour, per_user_sessions, per_day_sessions = build_stats(
        rng, db["users"], hist)

    print("\n===== THONG KE DU LIEU SE SEED =====")
    print(f"  Dat cho    : {len(db['bookings']):>5} ban")
    print(f"  Hoa don    : {len(db['receipts']):>5} ban")
    print(f"  RFID log   : {len(db['rfidLog']):>5} ban")
    print(f"  Su kien    : {len(db['events']):>5} ban")
    print(f"  Tai khoan  : {len(db['users']):>5} nguoi")
    print(f"  Doanh thu  : {db['counters']['revenue']:>10,} VND "
          f"({db['counters']['revenue']/1_000_000:.1f} trieu)")
    print(f"  Phien xe  : {db['counters']['totalSessions']:>5} lan")
    print(f"  Doanh thu TB/ngay: "
          f"{sum(per_day.values())/max(1,len(per_day)):>10,.0f} VND")

    print("\n  --- Top 5 nguoi dung (theo SO PHIEN - giong backend) ---")
    for u, cnt in per_user_sessions.most_common(5):
        name = next((p[1] for p in PEOPLE if p[0] == u), u)
        fee = per_user.get(u, 0)
        print(f"    {u:<8} {name:<20} {cnt:>4} phien   {fee:>10,} VND")
    print("  --- Doanh thu theo ngay (7 ngay gan nhat) ---")
    for d, fee in sorted(per_day.items())[-7:]:
        print(f"    {d}  {fee:>10,} VND   ({per_day_sessions.get(d, 0)} phien)")
    print("  --- Doanh thu theo gio (giao diem) ---")
    for h in sorted(per_hour):
        if per_hour[h] > 0:
            bar = "#" * int(per_hour[h] / max(per_hour.values()) * 30)
            print(f"    {h:02d}:00  {per_hour[h]:>9,} VND {bar}")

    if args.dry_run:
        print("\n[--] DRY-RUN: khong ghi file")
        return

    # --- Xuat file JSON de nap len backend/cloud ---
    if args.out:
        out_path = os.path.abspath(args.out)
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        # File mau cho backend (backend/seed-data.json) -> KHONG can `events`
        # (nhat ky debug, backend tu sinh lai) va dung indent gon de file nho hon.
        out_db = {k: v for k, v in db.items() if k != "events"}
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(out_db, f, ensure_ascii=False, separators=(",", ":"))
        size = os.path.getsize(out_path)
        print(f"\n[OK] Da xuat du lieu -> {out_path} ({size:,} bytes)")

    # --- Nap truc tiep len backend qua REST ---
    if args.upload:
        upload_seed(args.upload, db)

    if not args.out and not args.upload:
        save_db(db)
        print("\n[OK] Hoan tat. Khoi dong lai backend de nap du lieu moi:")
        print("     (neu backend dang chay, goi POST /api/admin/flush hoac restart server)")
        print("     -> dashboard se hien day du lieu o cac tab: Phan tich / Lich su / Nguoi dung")


def upload_seed(base_url, db):
    """Nap du lieu len backend qua POST /api/admin/seed (multipart hoac JSON)."""
    import urllib.request
    import uuid

    url = base_url.rstrip("/") + "/api/admin/seed"
    body = json.dumps(db, ensure_ascii=False).encode("utf-8")
    boundary = "----ltdd2seed" + uuid.uuid4().hex
    parts = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="seed.json"\r\n'
        f"Content-Type: application/json\r\n\r\n"
    ).encode("utf-8") + body + f"\r\n--{boundary}--\r\n".encode("utf-8")

    req = urllib.request.Request(
        url, data=parts,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    print(f"\n[i] Dang nap du lieu len {url} ...")
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            txt = resp.read().decode("utf-8")
            print(f"[OK] {txt}")
    except Exception as e:
        body_txt = ""
        if hasattr(e, "read"):
            try:
                body_txt = e.read().decode("utf-8")
            except Exception:
                pass
        print(f"[!] Nap that bai: {e}")
        if body_txt:
            print(f"    Server tra ve: {body_txt}")
        print("    -> Hay chay backend local truoc, hoac kiem tra backend da len chua.")


if __name__ == "__main__":
    sys.exit(main())
