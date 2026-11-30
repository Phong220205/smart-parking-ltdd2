# KỊCH BẢN QUAY VIDEO + ẢNH MINH CHỨNG (bản 2.0)

## A. Ảnh cần chụp (mỗi ảnh 1 điểm minh chứng)

### Nhóm 1 – Phần cứng & Firmware (Lab1)
1. **Ảnh Wokwi toàn cảnh** – mạch đầy đủ: ESP32, OLED SSD1306 (đang hiện "SMART PARKING / Trong: 5/6 CLOSED / P1-6: X_____ / MQTT:OK"), 6 nút P1–P6, RFID RC522, Servo, Buzzer.
2. **Ảnh Serial Monitor** – log đầy đủ:
   ```
   SMART PARKING - ESP32 (ban nang cap)
   [OLED] OK - 128x64 @ 0x3C
   [RFID] RC522 khoi dong OK
   [WiFi] ....... IP=10.10.0.2
   [MQTT] OK -> test.mosquitto.org
   Slots: X_____ MQTT:OK DT:6000d
   ```
3. **Ảnh màn OLED cận cảnh** – 6 dòng: tiêu đề · Trống x/6 + Barrier · bảng trạng thái 6 ô · doanh thu/thông báo · uptime + MQTT · thẻ RFID.
4. **Ảnh RFID quét thẻ** – Serial hiện `[RFID] A1B2C3`, barrier mở (Servo xoay).
5. **Ảnh Serial lệnh demo** – gõ `BOOK:P2:SV09` → `[MSG] DAT P2 OK` → `ENTER:P2:SV09` → `[MSG] XE VAO P2` → `EXIT:P2` → `[EXIT] P2 user=SV09 1 phut - 0 VND`.

### Nhóm 2 – Broker (Lab2)
6. **Ảnh `docker compose ps`** – `parking-mosquitto Up 0.0.0.0:1883->1883/tcp, 0.0.0.0:9001->9001/tcp`.
7. **Ảnh log broker** – `mosquitto version 2.0.22 running`, `Opening ipv4 listen socket on port 1883`, `Opening websockets listen socket on port 9001`, các dòng `New client connected ... as ...`.
8. **Ảnh MQTT Explorer** – subscribe `parking/#`, thấy các topic retain: `parking/slots/snapshot`, `parking/slot/P1/status` …, `parking/system/status`.

### Nhóm 3 – Server & Dashboard
9. **Ảnh Dashboard tab Sơ đồ bãi** – lưới 6 ô màu, banner "● Broker ONLINE", log hệ thống realtime.
10. **Ảnh Dashboard tab Thống kê** – 4 KPI + 3 biểu đồ Chart.js (cột 7 ngày, đường theo giờ, tròn top user).
11. **Ảnh Dashboard tab Lịch sử** – 3 bảng: hóa đơn tính phí, lịch sử đặt chỗ, log thẻ RFID.
12. **Ảnh Dashboard tab Người dùng** – đăng ký SV03 + bảng danh sách user (lượt xe, chi tiêu).
13. **Ảnh Terminal** – `curl http://localhost:3000/api/health` → `{"ok":true,"mqtt":true,"online":true,"slots":6}`.

### Nhóm 3b – Server cloud + MQTT-WS Bridge (điểm nhấn mới)
13b. **Ảnh trình duyệt mở server cloud** – thanh địa chỉ `https://smart-parking-ltdd2.onrender.com`,
   Dashboard 5 tab hiển thị đầy đủ, banner "● Broker ONLINE".
13c. **Ảnh Terminal gọi API cloud**:
   ```powershell
   curl https://smart-parking-ltdd2.onrender.com/api/health
   {"ok":true,"mqtt":true,"online":true,"slots":6,...}
   curl https://smart-parking-ltdd2.onrender.com/api/bridge
   {"ok":true,"path":"/mqtt","clients":2,"subscriptions":["parking/slot/+/status",...]}
   ```
13d. **Ảnh test bridge 2 chiều** – chạy `node backend/test_bridge.js wss://smart-parking-ltdd2.onrender.com/mqtt`
   → log `=== KET QUA: BRIDGE HOAT DONG (2 chieu) ===`.
13e. **Ảnh App mở tab Cài đặt** – chỉ 1 ô "Link server" đã điền
   `https://smart-parking-ltdd2.onrender.com`, chế độ "Qua Backend", URL MQTT tự sinh.

### Nhóm 3c – Ảnh minh chứng đã chụp (docs/anh/ — 16 ảnh)

**Lab 1 – Phần cứng & Firmware (Wokwi)**
| # | File | Nội dung |
|---|---|---|
| 1 | `wokwi-toancanh.png` | Wokwi toàn cảnh: ESP32, OLED, 6 nút P1–P6, RFID RC522, Servo, Buzzer |
| 2 | `wokwi-serial2.png` | Serial Monitor lúc boot: `[OLED] OK`, `[RFID] RC522 khoi dong OK`, `[WiFi] IP=`, `[MQTT] OK -> smart-parking-ltdd2.onrender.com`, `[NTP] Dong bo thanh cong` |
| 3 | `wokwi-oled.png` | **OLED cận cảnh (phóng 4×)**: `SMART PARKING M` · `Trong: 5/6 OPEN` · `P1-6: _X_R__` · `RFID:A1B2C3` · `21:42:52 MQTT:OK` |
| 4 | `wokwi-rfid.png` | Quét thẻ RFID: `[RFID] A1B2C3` → `[MSG] THE A1B2C3 -> P2`, barrier mở (servo xoay), còi báo sáng |
| 5 | `wokwi-chongtrung.png` | Serial lệnh demo + **chống đặt trùng**: `[MSG] DAT P3 OK` → `[MSG] O DA DUOC DAT BOI SV01` |

**Lab 2 – Broker**
| # | File | Nội dung |
|---|---|---|
| 6 | `mqtt-explorer-topics.png` | MQTT Explorer subscribe `parking/#` → **16 topic retain**, gồm `parking/slots/snapshot`, `parking/slot/P1..P6/status`, `parking/booking/+/state`, `parking/gate/barrier/state`, `parking/system/status`. Topic P3 tô đỏ: `ok:false, msg:"O da duoc dat boi SV02"` |

**Server & Dashboard (server cloud thật)**
| # | File | Nội dung |
|---|---|---|
| 7 | `cloud-dia-chi-trinh-duyet.png` | Thanh địa chỉ `https://smart-parking-ltdd2.onrender.com` + Dashboard 5 tab + banner "● Broker ONLINE" |
| 8 | `cloud-sodobai.png` | Dashboard tab **Sơ đồ bãi**: lưới 6 ô màu, log hệ thống realtime |
| 9 | `cloud-thongke.png` | Dashboard tab **Thống kê**: 4 KPI + 3 biểu đồ Chart.js (cột 7 ngày, đường theo giờ, tròn top user) |
| 10 | `cloud-lichsu.png` | Dashboard tab **Lịch sử**: 3 bảng — hóa đơn tính phí · lịch sử đặt chỗ · log thẻ RFID |
| 10b | `cloud-lichsu-chongtrung.png` | **Bằng chứng chống đặt trùng** trong bảng "Lịch sử đặt chỗ": dòng `P4 · SV02 · reserve (O da duoc dat boi SV01) · LOI` (thẻ đỏ) |
| 11 | `cloud-nguoidung.png` | Dashboard tab **Người dùng**: đăng ký SV03 → "Đăng ký thành công" + bảng user (lượt xe, chi tiêu) |
| 12 | `cloud-caidat.png` | Dashboard tab **Cài đặt**: Link server + danh sách endpoint REST/SSE |
| 13 | `terminal-api-cloud.png` | Terminal: `curl /api/health` → `{"ok":true,"mqtt":true,"online":true,"slots":6}` · `curl /api/bridge` → `{"path":"/mqtt","embedded":{"clients":2,"subscriptions":10}}` · `node test_bridge.js` → `=== KET QUA: BRIDGE HOAT DONG (2 chieu) ===` |
| 14 | `dashboard-local-sodobai.png` | Dashboard tab Sơ đồ bãi (chạy local) |
| 15 | `dashboard-cloud-thongke.png` | Dashboard tab Thống kê (bản cũ, chạy cloud) |

### Nhóm 4 – Ứng dụng di động (Lab3) — **cần chụp trên điện thoại**
14. **Ảnh App Expo Go – tab Bãi** – lưới 6 ô màu + banner ONLINE + barrier.
15. **Ảnh App – đặt chỗ** – popup kết quả "✅ Thành công / Dat o thanh cong, giu cho 5 phut".
16. **Ảnh App – tab Lịch sử** – danh sách hóa đơn có số tiền (VD `6.000đ`).
17. **Ảnh App – tab Thống kê** – biểu đồ doanh thu.
18. **Ảnh App – tab Tài khoản** – form đăng nhập / thông tin user.

### Nhóm 5 – Chứng minh tính năng nâng cấp
19. **Ảnh chống trùng** – ✅ `wokwi-chongtrung.png` + `mqtt-explorer-topics.png` (`ok:false, msg:"O da duoc dat boi SV01"`).
20. **Ảnh tính phí** – hóa đơn `{"slot":"P6","user":"SV07","minutes":95,"fee":6000}` → xem `cloud-lichsu.png`.
21. **Ảnh xác thực** – `POST /api/auth/login` sai mật khẩu → `401 Unauthorized`.
22. **Ảnh bảng thống kê 7 ngày** – ✅ `cloud-thongke.png` (4 KPI + biểu đồ cột 7 ngày).

---

### Nhom 3d - Anh minh chung MOI (da chup va them vao bao cao)

**Lab 2 - Broker**

| # | File | Noi dung |
|---|---|---|
| 23 | `broker-docker-ps.png` | `docker compose ps` + `docker logs` - broker Mosquitto 2.0.22 chay voi **4 listener** (1883 / 9001 / 8883 / 9002), log `New client connected ... (p2, c1, k60, u'app')` |
| 24 | `broker-acl-phanquyen.png` | Kiem chung ACL: user `app` **bi chan** gia mao trang thai o (`parking/slot/+/status`), user `esp32` ghi trang thai o thanh cong |

**Server cloud + Bridge**

| # | File | Noi dung |
|---|---|---|
| 25 | `cloud-bridge-2chieu.png` | `node backend/test_bridge_evidence.js wss://.../mqtt` -> `=== KET QUA: BRIDGE HOAT DONG (2 chieu) ===`: subscribe 8 topic, nhan 6 topic trang thai o, publish lenh dat cho va nhan phan hoi co **requestId khop** |
| 26 | `cloud-broker-authlog.png` | `GET /api/health`, `/api/bridge`, `/api/broker/auth-log` - nhat ky xac thuc broker: user `app` va `esp32` deu `ok: true` |

**Lab 3 - Ung dung di dong (chup tu app React Native chay THAT, noi server cloud)**

| # | File | Noi dung |
|---|---|---|
| 27 | `app-web-1-bai.png` | Tab Bai: banner `● ONLINE`, luoi 6 o mau theo trang thai, 4 nut thao tac (DAT/HUY/VAO/RA), dieu khien barrier, nhat ky realtime |
| 28 | `app-web-2-dat-cho.png` | Chon o P2 -> hop thoai chon thao tac |
| 29 | `app-web-2b-dat-cho-ket-qua.png` | Ket qua dat cho: **P2 chuyen mau vang "BAN DAT / SV01"** ngay lap tuc (du lieu tu broker, khong phai dan tay) |
| 30 | `app-web-3-lichsu.png` | Tab Lich su: 4 hoa don tinh phi (150p->9.000d, 95p->6.000d, 45p->3.000d, 12p->0d) + lich su dat cho co tag OK |
| 31 | `app-web-4-thongke.png` | Tab Thong ke: 4 KPI + bieu do cot 7 ngay + doanh thu theo gio + top nguoi dung (ve bang `View`, khong dung thu vien chart) |
| 32 | `app-web-5-taikhoan.png` | Tab Tai khoan: dang ky / dang nhap bang JWT |
| 33 | `test-suite-43-43.png` | **Bo kiem thu tu dong 43/43 PASS** - tat ca checkpoint hang tang, nghiep vu dat cho, chong trung, tinh phi, xac thuc, dich vu, dashboard, TLS va do ben du lieu deu PASS |
| 34 | `du-lieu-ben-vung.png` | **Kiem chung du lieu khong mat**: tao hoa don qua REST API -> tat server bang SIGTERM -> khoi dong lai -> 4 hoa don, 500 lan dat cho, 3 tai khoan van con nguyen |
| 35 | `app-cache-offline.png` | **Co che cache cuc bo cua App**: AsyncStorage luu 3 khoa (`parking_cfg`, `parking_cache_v1` 5 hoa don/9 dat cho/18.000d, `parking_session_v1` JWT + user CLOUD01) |
| 36 | `app-web-offline-cache.png` | **Man hinh App khi Backend OFFLINE** nhung lich su van hien thi day du tu cache: 5 luot xe, tong phi 18.000d |

> **Tong so anh minh chung trong bao cao: 28 anh** (trong `docs/BaoCao_LTDD2_BaiDoXe.docx`).
> **Cach chup anh App:** app chay that tren Expo (ban web cua cung ma nguon) voi backend cloud
> `https://smart-parking-ltdd2.onrender.com`; du lieu sinh boi simulator + broker that, khong nhap tay.


## B. Kịch bản video 3 phút

| Mốc | Nội dung | Ghi chú |
|---|---|---|
| 0:00 | Toàn cảnh Wokwi + simulator `demo` đang chạy, xe tự ra vào | quay chậm, có thấy OLED đổi |
| 0:20 | Serial Monitor: đặt chỗ `BOOK:P2:SV09`, quét thẻ RFID, barrier mở | Lab1 |
| 0:45 | Mở App: 6 ô nhảy realtime, bấm "MỞ BARRIER" | Lab3 |
| 1:10 | Đặt chỗ P3 từ App → popup thành công → ô P3 chuyển màu vàng "BẠN ĐẶT" | |
| 1:40 | **Máy 2 đặt trùng P3** → popup "❌ O da duoc dat boi SV01" | **điểm mạnh nhất, quay rõ** |
| 2:00 | Xe vào → OLED đổi `X` → xe ra → popup thanh toán + hóa đơn MQTT | |
| 2:25 | Mở Dashboard tab Thống kê → biểu đồ doanh thu nhảy số | **điểm ấn tượng** |
| 2:40 | Tắt Broker 10s → App báo OFFLINE → bật lại tự nối lại | ăn điểm ổn định |
| 2:55 | Quay nhanh 4 tab của App + đăng nhập tài khoản | |

### Lời thoại gợi ý (in ra video)
> "Đây là hệ thống bãi đỗ xe thông minh, mô phỏng 100%. Màn hình OLED hiển thị trạng thái 6 chỗ đỗ và doanh thu. Khi quét thẻ RFID, barrier tự mở cho xe đã đặt chỗ. Từ điện thoại, tôi đặt chỗ P3. Bây giờ máy thứ hai cố đặt trùng P3 — hệ thống từ chối rõ ràng nhờ kiểm tra `requestId` ngay trên ESP32. Khi xe ra, hệ thống tự tính phí và ghi hoá đơn. Dashboard thống kê cập nhật doanh thu realtime."

---

## C. Lưu ý khi quay

- Quay màn hình điện thoại (Expo Go) bằng **scrcpy** (Android) hoặc **QuickTime** (iPhone) để ghép vào video màn hình máy tính.
- Đặt sẵn cửa sổ theo thứ tự: Wokwi (trái) · App Expo Go (giữa) · Dashboard (phải).
- Bật `Auto scroll` trong Serial Monitor để log cuộn đều.
- Trước khi quay: `docker compose up -d` → `python simulator/parking_simulator.py --mode demo` → `cd backend && npm start` → `cd app && npx expo start`.
- Xóa `data/parking.json` trước khi quay nếu muốn thống kê sạch từ đầu.

---

## D. Quay demo trên SERVER CLOUD (khuyên dùng cho video nộp bài)

Ưu điểm: **không cần mở Docker / Wokwi trong lúc quay**, chỉ cần 1 trình duyệt +
1 điện thoại. Mọi thứ đều chạy trên `https://smart-parking-ltdd2.onrender.com`.

```powershell
# 1. Bật simulator kết nối broker của SERVER CLOUD (thay cho ESP32)
#    -> dùng đúng đường dẫn MQTT-over-WebSocket mà App dùng
python simulator/parking_simulator.py --mode quiet `
  --ws wss://smart-parking-ltdd2.onrender.com/mqtt --user esp32 --password esp32123

# 2. Mở Dashboard cloud
start https://smart-parking-ltdd2.onrender.com
```

Kiểm tra nhanh thiết bị đã "vào" broker cloud:
```powershell
curl https://smart-parking-ltdd2.onrender.com/api/health
# -> {"ok":true,"mqtt":true,"online":true,...}
```

Trên điện thoại: mở App → ⚙️ Cài đặt kết nối → dán
`https://smart-parking-ltdd2.onrender.com` → chế độ **Qua Backend** → Kết nối lại.

**Kịch bản quay trên cloud (2 phút):**
| Mốc | Nội dung |
|---|---|
| 0:00 | Dashboard cloud: sơ đồ 6 ô, banner "Broker ONLINE" |
| 0:20 | App: đặt chỗ P3 → popup "Thành công" → ô chuyển màu vàng |
| 0:50 | **Máy 2 đặt trùng P3** → "O da duoc dat boi SV01" (điểm mạnh nhất) |
| 1:15 | Mở barrier từ App → Dashboard đổi trạng thái ngay (SSE realtime) |
| 1:40 | Dashboard tab Thống kê → biểu đồ doanh thu |
| 1:55 | Dashboard tab Lịch sử → bảng hóa đơn + RFID |

> Nhớ: Render free có thể ngủ 15 phút → lần mở đầu quay video nên "tuyên trình" trước
> 30 giây cho server thức dậy.
