# ✅ BẰNG CHỨNG THẬT — LUỒNG DỮ LIỆU App ← Broker ← Thiết bị

**Ngày kiểm chứng:** 02/12/2026 · **Môi trường:** Cloud Render thật (không phải local)
**Server:** `https://smart-parking-ltdd2.onrender.com` · **MQTT-WS:** `wss://smart-parking-ltdd2.onrender.com/mqtt`

---

## 0. Tóm tắt kết quả

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| Thiết bị (simulator) nối broker cloud | ✅ | `[SIM] Connected + subscribed` |
| Backend nhận diện thiết bị thật | ✅ | `real.online = true`, `virtual.active = false` |
| App gửi lệnh → Broker → Thiết bị | ✅ | `forwarded: true` → `P1.reservedBy = SV01` |
| Thiết bị phát dữ liệu → Broker → App | ✅ | 28 tin nhắn / 13 topic |
| Vòng tròn khép kín (bấm nút trên Web) | ✅ | Mở barrier → `{"gate":"OPEN"}`; Xe vào → `{"state":"ENTERED"}` |
| Hóa đơn sinh từ thiết bị thật | ✅ | `P1 / SV01 / 1 phút / 0đ` |
| Dữ liệu lưu vào DB cloud | ✅ | `/api/bookings`, `/api/receipts`, `/api/rfid` |
| Backend tự tắt thiết bị ảo khi có thiết bị thật | ✅ | `virtual.active = false` |

> ⭐ **Điểm mấu chốt của cả bài kiểm chứng:** khi thiết bị thật kết nối, backend **ngừng tự sinh
> dữ liệu ảo**. Vì vậy mọi dòng dữ liệu mới xuất hiện trên cloud (`SV01 / P1 / ENTERED / 1 phút`)
> đều là **tín hiệu thật do thiết bị phát ra**, không phải dữ liệu giả.

---

## 1. Kiến trúc được kiểm chứng

```
┌──────────────┐   MQTT-WS    ┌────────────────────┐   MQTT-WS   ┌──────────────┐
│  App (RN)    │◄────────────►│  Broker (Render)   │◄───────────►│  ESP32 /     │
│  Web Dashboard│  wss://.../mqtt│  embedded-aedes    │  1883 / ws  │  Simulator   │
└──────────────┘               └─────────┬──────────┘              └──────────────┘
                                          │ subscribe
                                          ▼
                                 ┌────────────────────┐
                                 │  Backend Node.js   │
                                 │  /api/*  +  /api/  │
                                 │  stream (SSE)      │
                                 └────────────────────┘
```

**Broker trên Render:** `embedded-aedes` — mở TCP `1883` (nội bộ container) + WebSocket `/mqtt` (public).
Backend và thiết bị nói chuyện qua broker nội bộ; App/Web nói chuyện qua bridge WebSocket.

---

## 2. Bước 1 — Chạy thiết bị thật (thay ESP32)

```powershell
python simulator/parking_simulator.py --mode quiet --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123
```

Log:
```
[WS] MQTT-over-WebSocket -> wss://smart-parking-ltdd2.onrender.com/mqtt (path=/mqtt, tls=True)
[SIM] Connected + subscribed ({'session present': 0})
=======================================================
[SIM] Chay mode=quiet - Broker localhost:1883
[SIM] Enter: RFID:xxx | BOOK:P1:SV01 | CANCEL:P1:SV01 | ENTER:P1:SV01 | EXIT:P1 | STAY:P1:45
```

> `--mode quiet` = thiết bị **không tự sinh xe**, chỉ phản hồi lệnh từ App → dễ chứng minh
> "dữ liệu đến từ lệnh của App" thay vì từ thiết bị tự chạy.

---

## 3. Bước 2 — Backend tự chuyển sang dùng thiết bị thật

`GET /api/device`:
```
thiet bi that (real) online : True
thiet bi ao  (virtual) active: False
broker clients              : 4
broker target               : mqtt://127.0.0.1:1883
embedded broker clients     : 4
```

`GET /api/bridge`:
```json
{"ok":true,"path":"/mqtt","broker":"embedded-aedes","mode":"embedded",
 "embedded":{"clients":4,"subscriptions":12,"tcpPort":1883,"wsPath":"/mqtt"}}
```

> 4 client = backend (subscribe) + simulator (subscribe+publish) + app-proof listener + web dashboard.

---

## 4. Bước 3 — Chiều XUỐNG: App → Broker → Thiết bị

```powershell
curl -X POST https://smart-parking-ltdd2.onrender.com/api/booking `
  -H "Content-Type: application/json" `
  -d '{"slot":"P1","user":"SV01","action":"reserve","requestId":"proof-test-1"}'
```
```json
{"ok":true,"forwarded":true,"queued":false,"requestId":"proof-test-1","slot":"P1","action":"reserve"}
```
→ `GET /api/slots`:
```json
{"id":"P1","occupied":false,"reservedBy":"SV01","currentUser":null,"updatedAt":1796152001502}
```
→ `GET /api/bookings?limit=3`:
```
P1  SV01  reserve   ok=True
P1  SV01  entered   ok=True
P1  SV01  free      ok=True
```
⇒ Chuỗi **reserve → entered → free** là chuỗi do **thiết bị** xử lý và publish lên.

---

## 5. Bước 4 — Chiều LÊN: Thiết bị → Broker → App

Script `simulator/proof_app_receives.py` đăng ký làm client App, subscribe **đúng 8 topic
mà React Native dùng** (`app/src/parkingMqtt.js`):

```python
APP_TOPICS = [
    "parking/slot/+/status",
    "parking/slots/snapshot",
    "parking/booking/+/state",
    "parking/gate/barrier/state",
    "parking/gate/rfid",
    "parking/billing/receipt",
    "parking/system/heartbeat",
    "parking/system/status",
]
```

Kết quả: **28 tin nhắn trên 13 topic** — đủ 8/8 topic mà App cần.

| Topic | Số lần | Payload mẫu |
|---|---|---|
| `parking/system/status` | 7 | `{"online":true,"ts":1796152340973}` |
| `parking/system/heartbeat` | 6 | `{"uptime":...,"wifi":-55,"firmware":"3.0-sim","wdt":true}` |
| `parking/slots/snapshot` | 2 | `{"slots":[6 ô],"free":6,"revenue":0}` |
| `parking/booking/P1/state` | 2 | `{"slot":"P1","state":"ENTERED","user":"SV01","ok":true}` |
| `parking/gate/barrier/state` | 2 | `{"gate":"OPEN","ts":1796152367013}` |
| `parking/slot/P1/status` | 2 | `{"id":"P1","occupied":true,"currentUser":"SV01"}` |
| `parking/slot/P2..P6/status` | 1 mỗi slot | `{"id":"P2","occupied":false,...}` |
| `parking/gate/rfid` | 1 | `{"card":"SIM8716","slot":"P1","event":"ENTER","user":"SV01"}` |
| `parking/billing/receipt` | 1 | `{"slot":"P1","user":"SV01","minutes":1,"fee":0}` |

---

## 6. Bước 5 — Vòng tròn khép kín (bấm nút thật trên Web Dashboard)

Thao tác thực hiện trên `https://smart-parking-ltdd2.onrender.com` (tab **🛰️ Digital Twin**):

| # | Nút đã bấm | Tin nhắn App nhận được ngay sau đó |
|---|---|---|
| 1 | **🔓 Mở barrier** | `parking/gate/barrier/state` → `{"gate":"OPEN","ts":1796152367013}` |
| 2 | **➡️ Xe vào** (P1) | `parking/gate/rfid` → `{"card":"SIM8716","slot":"P1","event":"ENTER","user":"SV01"}`<br>`parking/slot/P1/status` → `{"id":"P1","occupied":true,"currentUser":"SV01"}`<br>`parking/booking/P1/state` → `{"slot":"P1","state":"ENTERED","user":"SV01","ok":true,"msg":"Da ghi nhan xe vao"}` |
| 3 | **⬅️ Xe ra** (P1) | `parking/booking/P1/state` → `{"state":"FREE"}`<br>`parking/billing/receipt` → `{"slot":"P1","user":"SV01","minutes":1,"fee":0}` |

⇒ **Đúng mô hình yêu cầu:** App/Web ra lệnh → Broker → thiết bị nhận & xử lý →
thiết bị publish kết quả → Broker → App nhận lại → hiển thị trên màn hình.

---

## 7. Bước 6 — Dữ liệu đã ghi vào DB cloud

```powershell
python simulator/check_cloud.py
```
```
-- 8 đặt chỗ gần nhất --
   P1   SV01     entered    ok=True     ← thiết bị thật
   P1   SV01     free       ok=True     ← thiết bị thật
   P1   SV01     entered    ok=True     ← thiết bị thật
   P1   SV01     reserve    ok=True     ← thiết bị thật
   P1   KHACH3   free       ok=True     ← seed
   P2   KHACH7   free       ok=True     ← seed
-- 8 hóa đơn gần nhất --
   P1   SV01        1 phut        0 VND   ← hóa đơn thiết bị thật sinh (≤30' miễn phí)
   P1   KHACH3     70 phut     6000 VND   ← seed
   P2   KHACH7     87 phut     6000 VND   ← seed
-- log RFID gần nhất --
   SIM9610        P1   ENTER  SV01
-- 6 ô đỗ --
   P1..P6: TRONG

TONG DOANH THU : 7,128,000 VND
PHIEN XE      : 823
```

> Kiểm tra công thức tính phí: **1 phút → 0đ** ✓ (≤30 phút miễn phí),
> **70 phút → 6000đ** ✓ (60–120 phút = 6.000đ/phần giờ đầu… theo bảng giá dự án).

---

## 8. Script sử dụng

| File | Vai trò |
|---|---|
| `simulator/parking_simulator.py` | Thiết bị (thay ESP32) — publish/subscribe 8 topic |
| `simulator/proof_app_receives.py` | **Mới** — giả lập App, in mọi tin nhắn nhận được |
| `simulator/check_cloud.py` | **Mới** — in trạng thái + dữ liệu mới nhất trên cloud |

### Cách tái lập trước mắt GV

```powershell
# Cửa sổ 1 — thiết bị (giữ mở)
python simulator/parking_simulator.py --mode quiet --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123

# Cửa sổ 2 — App listener (in ra từng tin nhắn)
python simulator/proof_app_receives.py --seconds 120

# Cửa sổ 3 — Web Dashboard
start https://smart-parking-ltdd2.onrender.com
```
→ Bấm nút trên web ⇒ tin nhắn hiện ngay ở Cửa sổ 2.

---

## 9. ⚠️ 3 lỗi paho-mqtt 2.x phát hiện khi làm bằng chứng

Các lỗi này **rất dễ gặp** khi ai đó tự viết client MQTT-WS (bao gồm cả khiến App RN):

| # | Triệu chứng | Nguyên nhân | Sửa |
|---|---|---|---|
| 1 | `connect()` **fail im lặng**, `on_connect` không bao giờ chạy | paho ≥ 2.0 **bắt buộc** `transport="websockets"` khi nối WebSocket | `mqtt.Client(..., transport="websockets")` |
| 2 | `ValueError: too many values to unpack (expected 2)` trong `on_connect` → client **không subscribe được** | `subscribe()` nhận list phải là list of **`(topic, qos)` tuples**, không phải list string | `c.subscribe([(t, 0) for t in topics])` |
| 3 | Log trông **trống rỗng** dù chạy đúng | Python buffer stdout khi redirect ra file | chạy `python -u script.py` |

> 💡 Lỗi #1 và #2 đều làm client **kết nối/subscribe thất bại mà không báo lỗi rõ ràng** —
> rất dễ bị hiểu nhầm là "broker hỏng". Đã cố ý ghi lại ở đây.

---

## 10. Kết luận

Luồng **App ← Broker ← Thiết bị** đã được kiểm chứng **end-to-end trên cloud thật**:

- ✅ Thiết bị (ESP32/Simulator) → Broker → App: **13 topic, 28 tin nhắn**
- ✅ App/Web → Broker → Thiết bị: **ra lệnh → thiết bị xử lý → publish kết quả**
- ✅ Vòng tròn khép kín với **thao tác bấm nút thật** trên Web Dashboard
- ✅ Dữ liệu **ghi vào DB cloud** và **tính phí đúng** (1 phút → 0đ)
- ✅ Backend **tự tắt thiết bị ảo** khi phát hiện thiết bị thật → dữ liệu không còn "giả"
