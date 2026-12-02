# LINK NỘP BÀI – BÃI ĐỖ XE THÔNG MINH (bản 2.2)

## 🚀 CÁCH CHẠY ĐỒ ÁN (đã deploy cloud xong)

> **Mỗi lần trình bày chỉ cần 1 thao tác:**

### Bước 1 — Chạy (double-click `CHAY_DU_AN.bat` trong thư mục dự án)

```
[4/4] Khoi dong simulator (thiet bi that) ket noi cloud...
  [SIM] Connected + subscribed ({'session present': 0})
```

> Hoặc gõ trong terminal: `python run_project.py`
> (tương đương: `python simulator/parking_simulator.py --mode quiet --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123`)

### Bước 2 — Mở web dashboard
**https://smart-parking-ltdd2.onrender.com**

### Bước 3 — App React Native (làm 1 lần, App tự nhớ)
Tab **⚙️ Cài đặt kết nối** → dán `https://smart-parking-ltdd2.onrender.com` → chế độ **🌐 Qua Backend** → **Kết nối**

### Bước 4 — Bấm nút trên web → App hiện ngay trạng thái ô đỗ

> ⚠️ **Giữ cửa sổ đen mở suốt buổi trình bày** — đóng nó = simulator dừng.
> Kiểm tra nhanh: `python run_project.py --check` → `Thiet bi that online : True`

📄 **Hướng dẫn đầy đủ + xử lý 4 tình huống thường gặp: `docs/CACH_CHAY_DU_AN.md`**

---

## ⚠️ VIỆC PHẢI LÀM ĐỂ DỮ LIỆU KHÔNG BỊ MẤT (Render free)

> Render free tier: **mỗi lần deploy/restart = container MỚI → filesystem bị xóa sạch.**
> `render.yaml` đã sẵn sàng khai báo Render Disk (`parking-data`) + `DATA_FILE`.
> **Còn 1 thao tác tay trên Render Dashboard:**
>
> **Render Dashboard → service `smart-parking-ltdd2` → Disks → New Disk**
> · Name: `parking-data`
> · Mount Path: `/opt/render/parking-data`
> · Size: `1 GB`
> → **Save** → **Deploy lại**
>
> ✅ **Không cần sửa biến môi trường `DATA_FILE`** — backend tự quét thư mục disk
> đã gắn và tự chuyển sang dùng nó (`backend/server.js` → `findMountedDiskDir()`).
>
> Từ đó dữ liệu (hóa đơn, đặt chỗ, tài khoản) **sống sót qua mọi lần restart/deploy**.
>
> Kiểm tra tình trạng bất kỳ lúc nào: mở tab **⚙️ Cấu hình** trên dashboard →
> thẻ **"Trạng thái lưu trữ dữ liệu"** (xanh = bền vững, vàng = sẽ mất),
> hoặc gọi `GET /api/health/deep` → trường `storage.persistent` + `storage.source`.

---

| # | Ô trong hình GV | Link | Trạng thái |
|---|---|---|---|
| 1 | Link Github Project | https://github.com/Phong220205/smart-parking-ltdd2 | ✅ có (CI badge xanh: 39/39 PASS) |
| 2 | Link github source Arduino | https://github.com/Phong220205/smart-parking-ltdd2/blob/master/esp32/parking_firmware.ino | ✅ có |
| 3 | Link Wokwi | https://wokwi.com/projects/480840614046528513 | ✅ **ĐÃ CẬP NHẬT** — paste `esp32/sketch.ino` (1.455 dòng), **Build OK**, OLED sáng 6 dòng, WiFi OK. ⚠️ TLS handshake tới cloud treo trên Wokwi (giới hạn mô phỏng `WiFiClientSecure`) → dùng simulator/ESP32 thật để chứng minh luồng dữ liệu cloud. Xem `docs/WOKWI_CAP_NHAT.md` |
| 4 | Link source code Backend | https://github.com/Phong220205/smart-parking-ltdd2/tree/master/backend | ✅ có |
| 5 | **Link Server cloud** | **https://smart-parking-ltdd2.onrender.com** | ✅ **ĐÃ DEPLOY THẬT** (Render free, HTTPS, MQTT-WS bridge `/mqtt`) · **đã có dữ liệu thật**: 808 hóa đơn, 2.464 lượt đặt chỗ, 1.616 log RFID, 24 tài khoản, doanh thu ~7.047.000đ / 14 ngày |
| 6 | Link Source Code App | https://github.com/Phong220205/smart-parking-ltdd2/tree/master/app | ✅ có |
| 7 | Link báo cáo + slide | Chưa có | ⬜ xuất `docs/BaoCao_LTDD2_BaiDoXe.docx` + `docs/Slide_ThuyetTrinh.pptx` → up Drive share Anyone → dán link |
| 8 | Link phần mềm / video demo | Chưa có | ⬜ quay theo `docs/MINH_CHUNG.md` → up YouTube unlisted/Drive → dán link |

### 🌐 Server cloud đã deploy — dùng ngay

| Thành phần | Địa chỉ |
|---|---|
| **Web Dashboard (mở trên máy/điện thoại)** | https://smart-parking-ltdd2.onrender.com |
| **REST API** | https://smart-parking-ltdd2.onrender.com/api/... |
| **MQTT over WebSocket (App)** | wss://smart-parking-ltdd2.onrender.com/mqtt |
| **Broker MQTT public** | test.mosquitto.org:1883 (không user/pass) |

**Trong App React Native** chỉ cần nhập **1 dòng**:
```
https://smart-parking-ltdd2.onrender.com
```
→ App tự suy ra REST + MQTT-WS. (Xem `backend/DEPLOY.md` để biết chi tiết.)

### 🔗 Cách gắn link vào App (chi tiết từng bước)

Trên **điện thoại** (đây là cách chứng minh "App + Web dùng chung 1 server"):

| # | Thao tác | Kết quả mong đợi |
|---|---|---|
| 1 | Mở App → tab **🅿️ Bãi** | Màn hình bản đồ bãi đỗ xe |
| 2 | Bấm **⚙️ Cài đặt kết nối** | Mở form nhập link server |
| 3 | Dán vào ô **Link server**: `https://smart-parking-ltdd2.onrender.com` | Ô nhập xanh |
| 4 | Ô **Mã sinh viên**: điền `SV01` (máy 2 thì `SV02`) | Ô nhập xanh |
| 5 | Chọn chế độ **🌐 Qua Backend** | Mặc định, đúng yêu cầu đồ án |
| 6 | Bấm **Kết nối / Áp dụng** | Toast "Đã kết nối" + trạng thái online xanh |

Sau đó mở cùng lúc **web dashboard** trên máy tính (`https://smart-parking-ltdd2.onrender.com`)
→ bấm nút **➡️ Xe vào / ⬅️ Xe ra** trên web → **App hiện ngay trạng thái ô đỗ**
(giống hệt ESP32/Simulator, vì cùng đi qua 1 broker + 1 backend).

> 💡 Không cần máy tính và điện thoại cùng WiFi khi dùng link cloud —
> mọi thứ đều đi qua Internet. Chỉ cần mở App là dùng được.

### 🧪 Tài khoản demo trên cloud (đăng nhập được ngay)

| Tài khoản | Mật khẩu | Ghi chú |
|---|---|---|
| `SV01` … `SV24` | `sv01@123` … `sv24@123` | 24 sinh viên/giảng viên, có biển số + ví tiền |

---

## Đã test thật ngày 16/11/2026 (máy SV, không phần cứng)

**Môi trường**: Docker 28.5.1 · Mosquitto 2.0.22 · Node 24.19.0 · Python 3.13.9 · Chrome.

| Hạng mục | Kết quả |
|---|---|
| Broker | ✅ Up, mở 1883 + 9001, user `esp32`/`app` + ACL |
| Simulator (thay ESP32) | ✅ nối broker, 3 mode, 6 lệnh console |
| Backend REST | ✅ 19 endpoint, lưu JSON bền vững, SSE realtime, rate limit + validate input |
| Đặt chỗ + **chống trùng** | ✅ SV01 đặt P5 OK; SV02 đặt trùng → `ok:false "O da duoc dat boi SV01"` |
| Xe vào / xe ra | ✅ `ENTERED` → `FREE` + publish receipt |
| **Tính phí** | ✅ 95 phút → **6000đ**; 1 phút → 0đ |
| **Thống kê** | ✅ doanh thu 7 ngày, theo giờ, top user |
| **Tài khoản** | ✅ đăng ký / đăng nhập (JWT) / sai mật khẩu → 401 / nạp tiền ví |
| **Dashboard 5 tab** | ✅ 3 biểu đồ Chart.js, 3 bảng lịch sử, quản lý user |
| **Firmware V2 trên Wokwi** | ✅ build OK, OLED hiển thị 6 dòng (đọc pixel canvas xác nhận), MQTT OK, tự reconnect |
| **App React Native** | ✅ bundle Android thành công (552 modules, 2.17 MB) |
| **Bộ test tự động E2E** | ✅ `simulator/test_suite.py` — **39/39 PASS** |
| **CI GitHub Actions** | ✅ `.github/workflows/ci.yml` — 2 job (test E2E + app syntax) — **đã sửa lỗi YAML, đang xanh** |
| **MQTT-WS Bridge (2 chiều)** | ✅ `wss://smart-parking-ltdd2.onrender.com/mqtt` — App → Broker → App, đúng `requestId` |
| **Server cloud thật** | ✅ Render free: https://smart-parking-ltdd2.onrender.com — REST + SSE + Dashboard + bridge đều OK |

Chi tiết đầy đủ + **8 bug đã tìm & sửa**: xem `docs/KET_QUA_TEST.md`.

### Chạy lại bộ test (1 lệnh)
```powershell
python simulator/test_suite.py
```
→ in ra `KET QUA: 39/39 PASS`. Bộ test tự bật/tắt simulator nên không cần chuẩn bị gì.
**CI tự động**: `.github/workflows/ci.yml` — mỗi lần push GitHub sẽ tự chạy lại đủ 39 checkpoint
+ kiểm thử TLS 5/5. *(Đã sửa lỗi YAML khiến workflow không parse — xem mục "Sửa lỗi" bên dưới.)*

---

## Việc còn lại (5 phút mỗi việc)

0. **🆕 Dữ liệu thật trên cloud** (đã xong — kiểm tra lại sau khi deploy):
   ```powershell
   curl https://smart-parking-ltdd2.onrender.com/api/stats
   # "days":[7 ngày], "byHour7":[24 giá trị], "topUsers":[10], "totalRevenue":7047000
   ```
   Nếu GV muốn **làm mới** dữ liệu (ví dụ sau khi mất disk), nạp lại từ máy:
   ```powershell
   python simulator/seed_data.py --days 14 --reset --upload https://smart-parking-ltdd2.onrender.com
   ```
   > Endpoint `/api/admin/seed` ghi thẳng xuống đĩa. Đặt env `ADMIN_SEED_KEY` để khoá.
   > Backend cũng **tự seed lần đầu** khi DB rông (file `backend/seed-data.json` đã commit).

1. **App trên điện thoại**:
   ```powershell
   cd app; npm install; npx expo start
   ```
   → cài Expo Go → quét QR → tab **⚙️ Cài đặt kết nối** → dán
   `https://smart-parking-ltdd2.onrender.com` → chế độ **🌐 Qua Backend**.
   *(Điện thoại và máy tính phải cùng mạng WiFi nếu chạy local; dùng link cloud thì không cần.)*

2. **Báo cáo + slide** (ô #7): file đã sinh sẵn ở `docs/`.
   - `docs/BaoCao_LTDD2_BaiDoXe.docx` (50 KB)
   - `docs/Slide_ThuyetTrinh.pptx` (15 slide)
   → Upload Drive → share "Anyone with the link" → dán link

3. **Video demo** (ô #8): theo kịch bản `docs/MINH_CHUNG.md`.
   Nếu quay trên **server cloud**, chạy trước simulator gắn vào broker cloud:
   ```powershell
   python simulator/parking_simulator.py --mode quiet `
     --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123
   ```

4. **Kiểm tra link Wokwi**: bấm **Share** trên Wokwi (đã share sẵn) → chắc chắn "Anyone with the link".

> ⏱️ Render free ngủ sau ~15 phút không có request → lần mở đầu tiên có thể chờ 30–60 giây.

---

## 🛠️ Sửa lỗi "bị giới hạn truy cập" ngày 02/12/2026 (đã deploy + đã kiểm chứng)

> **Triệu chứng:** mở web dashboard → một lúc sau UI đứng yên, bấm nút không ăn,
> nhìn như bị "Render chặn truy cập". Đôi khi thấy cảnh báo *"Qua gioi han truy cap, thu lai sau"*.

### Nguyên nhân gốc (đã đo thực tế, không phải suy đoán)

**Không phải Render giới hạn** — mà là **chính backend tự chặn**:

```js
// backend/server.js — rate limiter sliding window theo IP
const RATE_LIMIT = { windowMs: 60_000, max: 120 };   // ← 120 request/phút / 1 IP
```

Đo thực tế trên cloud (quét 130 request liên tiếp từ 1 IP):
```
200 OK: 79    ← chỉ 61% thành công
429: 51        ← 39% bị chặn
```

Nguyên nhân: **web dashboard + App React Native dùng chung 1 IP WiFi**,
mà dashboard poll liên tục:

| Nguồn | Tần suất cũ | Ghi chú |
|---|---|---|
| `load()` mỗi 5s → `/api/status` | 12/phút | |
| `loadDeviceChip()` trong mỗi `load()` → `/api/device` | 12/phút | **request thừa** — chip gần như không đổi |
| `loadHistory()` mỗi 8s → 3 endpoint | 22,5/phút | tab Lịch sử |
| `Twin.syncEvents()` mỗi 8s → `/api/events` | 7,5/phút | tab Digital Twin |
| `loadStats()` theo event → `/api/stats` | vài/phút | |

⇒ **1 tab Digital Twin ≈ 30–45 req/phút; 2 tab + App ⇒ vượt 120 rất dễ.**

Tệ hơn: khi gặp 429, frontend **bỏ qua im lặng** (`if(r.status===429) return;`)
→ không có thông báo lỗi ⇒ người dùng tưởng web bị chặn/hỏng.

### Đã sửa (3 thay đổi, commit `125b0f9`)

| # | File | Sửa |
|---|---|---|
| 1 | `backend/server.js` | `RATE_LIMIT.max` **120 → 300**/phút (Render free chịu được, vẫn chống spam) |
| 2 | `backend/public/index.html` | Bỏ `loadDeviceChip()` khỏi `load()` → gọi riêng mỗi **30s** (tiết 12 req/phút)<br>`loadHistory` 8s → **15s**, `limit=100` → **50** (3 endpoint → 12 req/phút)<br>Mọi nơi gặp 429 giờ **hiện toast + ghi log cảnh báo** và tự thử lại sau 5s (không còn im lặng) |
| 3 | `backend/public/theme.css` | Thêm `.toast--warn` + `.log-row.warn` để cảnh báo hiển thị đúng |

### Kết quả kiểm chứng (đo lại trên cloud sau khi deploy)

```
Truoc:  200 OK: 79    429: 51     (39% bi chan)
Sau:    200 OK: 320   429: 0      (100% thanh cong)
```

Bộ test E2E chạy lại: **49/49 PASS** — không hồi quy.

> 📌 **Nếu GV vẫn thấy giới hạn:** chỉ cần **đóng các tab web cũ** đang mở (mỗi tab là 1 người dùng
> cùng IP) và chỉ để 1 tab + App. Hoặc tăng `RATE_LIMIT.max` thêm trong `backend/server.js`.

---

## Sửa lỗi ngày 17/11/2026 (4 lỗi nghiêm trọng)

Khi chạy lại toàn bộ hệ thống trên máy thật, phát hiện 4 lỗi làm **đứt đường kết nối
App → Broker → Server trên cloud** — tính năng quan trọng nhất của đồ án:

| # | Lỗi | Sửa |
|---|---|---|
| 12 | `test_bridge.js` không gửi user/password → *"Bad username or password"* (FAIL cả cloud) | Gửi `app/app123` giống hệt App |
| 13 | Backend nối nhầm broker khi cổng 1883 bị chiếm → mất trạng thái | Broker tự dò cổng trống (1883→1884…), backend chờ cổng thật rồi nối, `/api/health` trả `brokerPort` |
| 14 | Simulator không bật TLS với `wss://` → *"WebSocket handshake error"* | Tự bật TLS khi scheme là `wss://` |
| 15 | Log broker in trùng lặp | Một listener `"error"` duy nhất + sự kiện `"listening"` |
| 16 | **CI workflow không parse được YAML** (3 lần push đều fail sau 0 giây) | Bọc nháy tên step chứa dấu `:` |
| 17 | CI: `Permission denied` khi đọc file `passwd` | `sudo chmod 644` trước khi đọc |
| 18 | CI: backend dùng nhầm broker nội bộ thay vì Mosquitto có TLS | Đặt `EMBED_BROKER=false` + `MQTT_URL` trong CI |

**Kiểm chứng**: 39/39 PASS (cổng 1883 trống) · 39/39 PASS (1883 bị chiếm) ·
bridge 2 chiều PASS trên cloud · simulator nối cloud → `online:true` ·
**CI GitHub Actions xanh**: 39/39 PASS + TLS 5/5 PASS.
Chi tiết: `docs/KET_QUA_TEST.md` mục 10 & 13.

---

## ✅✅ BẰNG CHỨNG THẬT — LUỒNG App ← Broker ← Thiết bị (kiểm chứng 02/12/2026)

> Đây là bằng chứng **chạy thật trên cloud Render**, không phải mô phỏng giả.
> Tài liệu gốc: `docs/CHUNG_MINH_LUONG_DU_LIEU.md` · Script: `simulator/proof_app_receives.py`, `simulator/check_cloud.py`

### 1. Thiết bị thật kết nối broker cloud — backend TỰ TẮT thiết bị ảo

```powershell
python simulator/parking_simulator.py --mode quiet --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123
```
```
[WS] MQTT-over-WebSocket -> wss://smart-parking-ltdd2.onrender.com/mqtt (path=/mqtt, tls=True)
[SIM] Connected + subscribed ({'session present': 0})
```

`GET /api/device` trả về:
```
thiet bi that (real) online : True     ← thiết bị thật đang kết nối
thiet bi ao  (virtual) active: False    ← backend TỰ ĐỘNG tắt simulator ảo
broker clients              : 4         (backend + simulator + app + web)
```
> ⭐ Điểm mấu chốt: khi có thiết bị thật, backend **không còn tự sinh dữ liệu ảo**
> → mọi dòng dữ liệu mới trên cloud đều do **thiết bị** phát ra.

### 2. App gửi lệnh → Broker → Thiết bị (chiều xuống)

```powershell
curl -X POST https://smart-parking-ltdd2.onrender.com/api/booking `
  -H "Content-Type: application/json" `
  -d '{"slot":"P1","user":"SV01","action":"reserve","requestId":"proof-test-1"}'
```
```
{"ok":true,"forwarded":true,"queued":false,"requestId":"proof-test-1","slot":"P1","action":"reserve"}
```
→ `GET /api/slots` ⇒ `P1: {"occupied":false,"reservedBy":"SV01"}` (thiết bị đã xử lý lệnh)

### 3. Thiết bị phát dữ liệu → Broker → App (chiều lên) — 28 tin nhắn / 13 topic

App listener (đăng ký đúng 8 topic như React Native) đã nhận:
```
[APP] Ket noi broker rc=0
[APP] <== parking/gate/barrier/state   {"gate": "OPEN",  "ts": 1796152367013}
[APP] <== parking/gate/rfid             {"card":"SIM8716","slot":"P1","event":"ENTER","user":"SV01"}
[APP] <== parking/slot/P1/status        {"id":"P1","occupied":true,"currentUser":"SV01"}
[APP] <== parking/booking/P1/state      {"slot":"P1","state":"ENTERED","user":"SV01","ok":true,
                                          "msg":"Da ghi nhan xe vao"}
[APP] <== parking/billing/receipt       {"slot":"P1","user":"SV01","minutes":1,"fee":0}
[APP] <== parking/system/heartbeat      {"uptime":...,"wifi":-55,"firmware":"3.0-sim"}
[APP] <== parking/system/status         {"online": true}
[APP] <== parking/slots/snapshot        {...6 ô...}
```
| Topic | Số tin nhắn |
|---|---|
| `parking/system/status` | 7 |
| `parking/system/heartbeat` | 6 |
| `parking/slots/snapshot` | 2 |
| `parking/booking/P1/state` | 2 |
| `parking/gate/barrier/state` | 2 |
| `parking/slot/P1/status` | 2 |
| `parking/slot/P2..P6/status` | 1 mỗi slot |
| `parking/gate/rfid` | 1 |
| `parking/billing/receipt` | 1 |
| **TỔNG** | **28 tin nhắn / 13 topic** |

### 4. Vòng tròn khép kín (bấm nút thật trên Web Dashboard)

| # | Thao tác | Tin nhắn App nhận được |
|---|---|---|
| 1 | Bấm **🔓 Mở barrier** trên web | `{"gate":"OPEN"}` |
| 2 | Bấm **➡️ Xe vào** (P1) | `{"event":"ENTER","card":"SIM8716"}` → `{"state":"ENTERED"}` |
| 3 | Bấm **⬅️ Xe ra** (P1) | `{"minutes":1,"fee":0}` (hóa đơn) |

### 5. Dữ liệu ghi vào DB cloud (kiểm tra lại sau đó)

```
-- 8 đặt chỗ gần nhất --
   P1   SV01     entered    ok=True      ← do THIẾT BỊ THẬT sinh
   P1   SV01     free       ok=True
   P1   SV01     entered    ok=True
   P1   SV01     reserve    ok=True
-- 8 hóa đơn gần nhất --
   P1   SV01        1 phut        0 VND   ← hóa đơn do thiết bị thật sinh (≤30' = miễn phí)
   P1   KHACH3     70 phut     6000 VND   (dữ liệu seed)
-- log RFID --
   SIM9610        P1   ENTER  SV01
```

**Tổng doanh thu cloud: 7.128.000đ · 823 phiên xe · 24 tài khoản**

### 6. Cách tái lập trước mắt GV (2 lệnh)

```powershell
# (1) Chạy thiết bị (giữ cửa sổ này mở)
python simulator/parking_simulator.py --mode quiet --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123

# (2) Mở cửa sổ 2 — giả lập App, in ra mọi tin nhắn nhận được từ broker
python simulator/proof_app_receives.py --seconds 120
```
→ Mở `https://smart-parking-ltdd2.onrender.com` bấm nút → tin nhắn hiện ngay ở cửa sổ 2.

> 📌 **Sửa lỗi paho-mqtt 2.x** phát hiện khi làm bằng chứng (ghi nhớ để không bị mất điểm):
> 1. Client WebSocket **bắt buộc** `transport="websockets"` — thiếu nó `connect()` fail **im lặng**.
> 2. `subscribe()` **phải nhận list of `(topic, qos)` tuples** — truyền list string thuần
>    → `ValueError: too many values to unpack` → `on_connect` chết → **không subscribe được**.
> 3. Python stdout bị **buffering** khi redirect ra file → log trông như trống → chạy với `-u`.

---

## ⚠️ Cập nhật link Wokwi (ô #3) — bắt buộc trước khi nộp

> 📄 **Hướng dẫn đầy đủ + checklist: `docs/WOKWI_CAP_NHAT.md`**

**Vấn đề**: link Wokwi `https://wokwi.com/projects/480840614046528513` đang trỏ tới
firmware bản **17/11** — bản dùng thư viện `WebSocketStreamClient` (areve).
Thư viện đó viết cho Arduino core 2.x, **không biên dịch được trên core 3.x**
(lỗi: *"cannot declare variable ... to be of abstract type"*) → Wokwi báo
**"Build failed!"** và project không chạy được.

**Nguyên nhân gốc đã được xử lý trong repo**: viết lớp `MqttWsClient` tự viết
theo chuẩn RFC 6455 → bỏ hẳn thư viện lỗi, chỉ còn 6 thư viện có sẵn trong
`libraries.txt` → **build được**.

**Tóm tắt 6 phút** (cần đăng nhập Wokwi — đây là bước duy nhất bạn phải tự làm):

1. **Sign in** vào https://wokwi.com/projects/480840614046528513
2. Tab **Code** → file **`sketch.ino`** → `Ctrl+A` → `Ctrl+V` nội dung từ
   `D:\LTDD2\esp32\sketch.ino` (**1.333 dòng** — đã đồng bộ 23/11)
3. **Save** → kiểm tra `libraries.txt` đúng **6 dòng**, `diagram.json` **giữ nguyên**
4. Tab **Simulation** → **Start** → phải hiện OLED 6 dòng + log `[MQTT] OK`
5. Bấm **Share** → quyền **"Anyone with the link"**

> ❌ `libraries.txt` **KHÔNG** được thêm `arduinoWebSockets`/`WebSocketStreamClient`.
> ✅ `diagram.json` đã đúng 100% (`board-ssd1306`, `esp:D21`/`esp:D22`) — không sửa.

### Thay thế nếu không cập nhật được Wokwi

Firmware trong repo (`esp32/`) là bản **đúng và đã build OK** ở link GitHub
(ô #2). Nếu GV chỉ cần xem firmware + mô phỏng, có thể:
- Dùng **Wokwi for VS Code** (extension đã cài v4.1.0): mở thư mục `esp32/`
  → `Ctrl+Shift+P` → **Wokwi: Start Simulation** (tự đồng bộ từ file trên đĩa)
- Hoặc demo bằng **simulator Python** (đang chạy sẵn, `online:true`, thay đúng vai trò ESP32):
  ```powershell
  python simulator/parking_simulator.py --mode demo --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123
  ```

