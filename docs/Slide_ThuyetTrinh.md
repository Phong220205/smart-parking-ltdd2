# SLIDE THUYẾT TRÌNH – BÃI ĐỖ XE THÔNG MINH (10-12 phút) — Phiên bản 2.0

> Quy ước: mỗi slide **1 hình minh hoạ + 3–5 dòng chữ**. Demo live 2 điện thoại đặt trùng P3.

---

### Slide 1 – Bìa
- Tên đề tài: **BÃI ĐỖ XE THÔNG MINH (SMART PARKING)**
- Học phần LTDD2 · Nhóm ... · Lớp ... · GVHD ... · Học kỳ ...
- *Gợi ý hình: logo trường + ảnh sơ đồ 6 ô.*

### Slide 2 – Vấn đề thực tế
- Bãi xe thủ công: **không biết ô nào trống**, phải chạy vòng tìm.
- **Tranh chỗ giờ cao điểm** – mất thời gian và năng lượng.
- Không có cơ chế **giữ chỗ từ xa**, vẫn phải bố trí người trực.
- **Tính phí thủ công** dễ sai, và **không có dữ liệu** để quản lý bãi.
- *Gợi ý hình: ảnh bãi xe đông, biển số xếp hàng.*

### Slide 3 – Mục tiêu & phạm vi
| Lab | Mục tiêu |
|---|---|
| Lab1 | ESP32: 6 IR, RFID RC522, Servo barrier, **OLED SSD1306**, Buzzer; MQTT + LWT + reconnect |
| Lab2 | Mosquitto Docker: 1883 + 9001 WebSocket, ACL phân quyền, QoS1 + retain |
| Lab3 | App React Native Expo: sơ đồ 6 ô realtime, đặt/hủy chỗ, barrier, popup thanh toán, banner ONLINE |
| Server | REST + SSE + lưu JSON + JWT + thống kê doanh thu |

- **Toàn bộ mô phỏng 100%** – không cần phần cứng thật.
- *Gợi ý hình: sơ đồ khối 4 tầng.*

### Slide 4 – Kiến trúc hệ thống
```
ESP32 (thật/Wokwi)  ──MQTT 1883──▶  Mosquitto Broker  ──WS 9001──▶  App React Native
6 IR · RFID · Servo · OLED                                          (4 tab)
                                              │
                                              └──MQTT──▶  Backend Express ──▶ Web Dashboard (5 tab)
                                                            REST + SSE + JSON + JWT
```
- **3 tầng tách bạch**: thiết bị (trạng thái vật lý) → truyền tải → nghiệp vụ.
- ESP32 là **nguồn sự thật duy nhất** cho trạng thái ô.
- *Gợi ý hình: sơ đồ khối vẽ tay + mũi tên luồng dữ liệu.*

### Slide 5 – Giao thức MQTT (chi tiết bảng)
| Topic | Hướng | QoS | Retain |
|---|---|---|---|
| `parking/slot/<ID>/status` | ESP32 → App | 1 | ✅ |
| `parking/slots/snapshot` | ESP32 → App | 1 | ✅ |
| `parking/booking/<ID>/set` | App → ESP32 | 1 | ❌ |
| `parking/booking/<ID>/state` | ESP32 → App | 1 | ✅ |
| `parking/gate/barrier/cmd` | App → ESP32 | 1 | ❌ |
| `parking/billing/receipt` | ESP32 → App | 1 | ✅ |
| `parking/system/status` | ESP32 → App | 1 | ✅ (LWT) |

- **Chống trùng bằng `requestId`**: App gửi kèm `requestId`, chỉ nhận `state` có **cùng `requestId`** mới coi là thành công.
- **ACL**: user `app` chỉ được *đọc* trạng thái, *ghi* lệnh → không thể giả mạo cảm biến.
- *Gợi ý hình: ảnh log broker hiện PUBLISH/SUBSCRIBE.*

### Slide 6 – Phần cứng & giả lập (Lab1)
| Cảm biến | Chân | | Cảm biến | Chân |
|---|---|---|---|---|
| IR P1..P6 | 13,12,14,27,26,25 | | RFID RC522 | SS5, RST4, SPI 18/19/23 |
| Servo barrier | 15 | | OLED SSD1306 | SDA21, SCL22 |
| Buzzer | 2 | | | |

- ⚠️ **Bài học**: phải dùng `board-ssd1306` + `esp:D21/D22` – sai chân thì màn **trắng xanh** dù code đúng.
- Lệnh Serial demo: `BOOK:P1:SV01`, `ENTER:P1:SV01`, `EXIT:P1`, `RFID:A1B2C3`, `DEMO`.
- **BOM ~400–500k** nếu mua thật.

![Màn hình OLED SSD1306 của ESP32 trong trình mô phỏng Wokwi](anh/wokwi-oled.png)

### Slide 7 – Broker (Lab2)
- `docker-compose.yml` – image `eclipse-mosquitto:2.0`, **4 listener**:
  **1883** (MQTT/TCP) · **9001** (WebSocket) · **8883** (MQTT/**TLS**) · **9002** (WebSocket/**TLS**).
- User `esp32/esp32123` (thiết bị) và `app/app123` (ứng dụng) + file `acl.conf`.
- **ACL phân quyền**: App chỉ **đọc** topic trạng thái, chỉ **ghi** topic lệnh → App **không thể giả mạo cảm biến**.
- **Mã hoá SSL/TLS**: `make_certs.py` tự sinh CA + chứng thư (RSA-2048/SHA-256) → kiểm thử **5/5 PASS**, client không tin CA bị TLS **từ chối**.
- QoS 1 + Retain cho snapshot/booking/gate → App mới vào thấy ngay trạng thái.
- **LWT**: ESP32 mất mạng → Broker tự publish `{"online":false}`.
- *Gợi ý hình: ảnh `docker compose ps` + log `CONNECT / PUBLISH` + log test TLS.*

![Broker Mosquitto chạy trong Docker với 4 listener 1883 / 9001 / 8883 / 9002](anh/broker-docker-ps.png)

![Kiểm chứng ACL: user app bị chặn giả mạo trạng thái ô, user esp32 ghi trạng thái ô thành công](anh/broker-acl-phanquyen.png)

### Slide 7b – Bảo mật Broker (điểm ăn điểm Lab2)
| Yêu cầu phiếu chấm | Cách hiện thực | Minh chứng |
|---|---|---|
| Xác thực người dùng | `password_file`, `allow_anonymous false` | 2 user: `esp32`, `app` |
| Phân quyền topic | `acl.conf` — App chỉ đọc trạng thái, chỉ ghi lệnh | App không publish được trạng thái ô |
| **Mã hoá (TLS)** | 2 listener TLS + chứng thư tự ký có CA/SAN/AKI | `test_tls.py` → **5/5 PASS**, TLSv1.3 |
| Nhật ký (log) | `log_type all` + `connection_messages true` | Log CONNECT/PUBLISH đầy đủ |
| Nhiều client đồng thời | Broker + App + ESP32 + simulator cùng lúc | Test suite chạy song song 4 client |

### Slide 8 – Server & Web Dashboard (nâng cấp)
- **Backend Node/Express**: 19 endpoint REST + **SSE realtime** (`/api/stream`).
- Lưu trữ bền vững `data/parking.json` – không cần database.
- **JWT token** ký HMAC-SHA256, mật khẩu hash SHA-256.
- **Bảo mật API**: rate limit 120 req/phút/IP → 429 · validate input (mã ô `P1..P6`, allowlist action) → 400 · 404/500 JSON chuẩn · log request kèm thời gian xử lý.
- **Chẩn đoán**: `GET /api/health/deep` → uptime, MQTT, số liệu, bộ nhớ.
- **Dashboard 5 tab**: Sơ đồ bãi · Thống kê (Chart.js) · Lịch sử · Người dùng · Cài đặt.

![Web Dashboard trên server cloud - tab Sơ đồ bãi với lưới 6 ô realtime](anh/cloud-sodobai.png)

### Slide 8b – MQTT-over-WebSocket Bridge & Server cloud (điểm nhấn kỹ thuật)
- **Vấn đề thật**: App React Native chỉ nối MQTT qua **WebSocket**; broker public
  mở 1883 + 443 nhưng **không bật WS 8084** → App không kết nối được broker cloud.
- **Giải pháp**: Backend làm proxy `wss://<server>/mqtt` → `mqtt://<broker>:1883`.
- **1 kết nối MQTT duy nhất** chia sẻ cho N App · lọc topic theo client · tự phát lại retain · cache message.
- **Server cloud thật (Render free)**: `https://smart-parking-ltdd2.onrender.com`
  → REST + SSE + Dashboard + bridge, tất cả trong **1 URL duy nhất**.
- **Trong App chỉ nhập 1 dòng** → App tự suy ra REST + MQTT-WS.
- **Broker nội bộ có xác thực** → client (App/ESP32/simulator/test) đều phải gửi
  `user/password`; App dùng `app/app123` (chỉ đọc + gửi lệnh).
- **Tự dò cổng trống**: nếu 1883 bị chiếm, broker chuyển sang 1884 và báo qua
  `/api/health → brokerPort` (thiết bị/App cấu hình theo).

![Tab Thống kê trên dashboard cloud với 3 biểu đồ Chart.js](anh/cloud-thongke.png)

![Kiem chung MQTT over WebSocket bridge hoat dong 2 chieu tren server cloud that](anh/cloud-bridge-2chieu.png)

![Nhat ky xac thuc broker tren cloud voi cac user app va esp32 deu dang nhap thanh cong](anh/cloud-broker-authlog.png)

### Slide 9 – Ứng dụng di động (Lab3)
- **4 tab**: 🅿️ Bãi · 🧾 Lịch sử · 📊 Thống kê · 👤 Tài khoản.
- Màu ô: xanh trống / đỏ có xe / vàng bạn đặt / cam đã đặt.
- Đăng nhập được (đăng ký, JWT, ví nạp tiền, lịch sử cá nhân).
- Xử lý lỗi: banner ONLINE/OFFLINE, **timeout đặt chỗ 5s**, tự reconnect 2s, `try/catch` payload.
- **Cấu trúc tách component/service rõ ràng** (từ 584 dòng → App.js còn 78 dòng):
  `App.js` (điều phối) · `components/Tabs.js` (view) · `hooks/useParking.js` (logic) ·
`parkingMqtt.js` + `api.js` (service) · `constants.js` + `utils.js` (dùng chung).

![Man hinh tab Bai cua ung dung di dong voi luoi 6 o, banner ONLINE va 4 nut thao tac](anh/app-web-1-bai.png)

### Slide 9b – App di động: đặt chỗ & thanh toán
- **Luồng đặt chỗ**: chọn ô trống → hiện popup xác nhận → broker ghi `booking/<ID>/set` → ESP32 nhận và giữ ô.
- **Popup thanh toán** hiển thị mã chỗ (SV01), thời gian giữ chỗ **5 phút**, số dư ví.
- **Màu ô realtime**: xanh trống / đỏ có xe / vàng bạn đặt / cam đã đặt.
- **Tính phí hiển thị ngay**: 30 phút đầu miễn phí → 3000đ/giờ làm tròn lên.

![Ket qua dat cho o P2 tren ung dung di dong, o chuyen mau vang ban dat voi ma SV01](anh/app-web-2b-dat-cho-ket-qua.png)

### Slide 9c – App di động: lịch sử, thống kê, tài khoản
- **Lịch sử**: bảng hóa đơn (mã chỗ, giờ vào/ra, phí) + lịch sử đặt chỗ cá nhân.
- **Thống kê**: 4 KPI (tổng phiên, doanh thu, tỷ lệ lấp đầy, chỗ trống) + 3 biểu đồ (theo ngày / theo giờ / top user).
- **Tài khoản**: đăng nhập, đăng ký, ví nạp tiền, đổi mật khẩu — JWT lưu an toàn.
- **Banner ONLINE/OFFLINE** cập nhật theo trạng thái kết nối MQTT của App.

![Tab Lich su cua ung dung di dong voi bang hoa don tinh phi va lich su dat cho](anh/app-web-3-lichsu.png)

![Tab Thong ke cua ung dung di dong voi 4 KPI va 3 bieu do ve bang View](anh/app-web-4-thongke.png)

![Tab Tai khoan cua ung dung di dong voi form dang nhap va dang ky](anh/app-web-5-taikhoan.png)

*Các ảnh trên chụp từ chối ứng dụng React Native đang chạy thật, nối server cloud — ổ P2 chuyển màu vàng “BẠN ĐặT” là do broker sinh ra, không phải dữ liệu dán tay.*

### Slide 10 – Quy tắc nghiệp vụ
- **Tính phí**: 30 phút đầu miễn phí → sau đó **3000đ/giờ** (làm tròn lên). *Test: 95 phút → 6000đ.*
- **Giữ chỗ 5 phút** – hết hạn tự hủy, giải phóng ô.
- **RFID**: quét thẻ → mở barrier cho ô đã đặt; ghi nhớ thẻ ↔ user.
- **Barrier tự đóng sau 5 giây**.
- *Gợi ý hình: sơ đồ luồng booking.*

### Slide 11 – Kiểm thử tự động (43/43 PASS)
- **Bộ test end-to-end 1 lệnh**: `python simulator/test_suite.py` → `KET QUA: 43/43 PASS`.
- Tự bật/tắt simulator `quiet`, tự sinh tài khoản thử nghiệm không trùng lặp.
| Nhóm | Checkpoint | KQ |
|---|---|---|
| Hạ tầng | Broker + Backend + MQTT online, đủ 6 ô | ✅ |
| Đặt chỗ | `POST /api/booking` + **chống trùng SV02 bị từ chối** | ✅ |
| Vòng đời xe | Xe vào/ra + **tính phí 95p → 6000đ, ≤30p → 0đ** | ✅ |
| Barrier | `POST /api/gate OPEN` → `gate=OPEN` | ✅ |
| Thống kê | Doanh thu 7 ngày · 24 mốc giờ · top user | ✅ |
| Xác thực | Đăng ký/đăng nhập · nạp tiền · **sai mật khẩu → 401** | ✅ |
| Dịch vụ | `health/deep` · 404 JSON · **validate sai → 400** | ✅ |
| **Bridge WS** | **App → Broker → App, đúng `requestId`** | ✅ |
| **Broker TLS** | **MQTT/TLS 8883 + WSS 9002 + client không tin CA bị từ chối** | ✅ |
| Dashboard | HTML · 5 tab · Chart.js · **SSE realtime** | ✅ |
| **Độ bền dữ liệu** | File trên đĩa · JSON hợp lệ (atomic) · có `.bak` · dữ liệu mới đã ghi đĩa | ✅ |

- **CI GitHub Actions**: mỗi lần push tự chạy lại 43 checkpoint + kiểm tra syntax firmware/backend/app (5 file JS backend, 3 file Python simulator, 9 file JSX).
  *Kết quả thực tế trên GitHub: `KET QUA: 43/43 PASS` + `KET QUA TLS: 5/5 PASS` + app syntax OK.*
- **13 bug đã tìm & sửa**: OLED trắng xanh · lệnh ENTER bị IR ghi đè · nhiễu bounce nút bấm · token JWT sai · barrier không lưu `db.gate` · test SSE đọc theo byte bị treo · test 404 mất mã HTTP · bridge sai thứ tự route · chứng thư thiếu AuthorityKeyIdentifier.
- **4 bug đã tìm & sửa (đợt 17/11/2026)**: bridge thiếu user/password → "Bad username or password" (FAIL cả trên cloud) · backend nối nhầm broker khi cổng 1883 bị chiếm · simulator không bật TLS khi nối `wss://` cloud · log trùng do đăng ký listener lặp.
- **4 bug đã tìm & sửa (đợt 30/11/2026 — mất lịch sử)**: ghi file không atomic → file JSON hỏng khi tắt đúng lúc ghi · debounce 400ms nuốt dòng cuối · Render free tier xoá `/tmp` mỗi lần restart · simulator không re-subscribe sau reconnect (MQTT clean session).
  → **CI hiện xanh thật: 43/43 PASS + TLS 5/5 PASS.**

![Ket qua bo kiem thu tu dong 43/43 PASS - tat ca checkpoint hang tang, nghiep vu dat cho, chong trung, tinh phi, xac thuc, dich vu, dashboard, TLS va do ben du lieu deu PASS](anh/test-suite-43-43.png)

### Slide 11b – Đảm bảo dữ liệu không mất khi tắt App/Server
- **Vấn đề**: tắt app là mất hết lịch sử (hóa đơn, đặt chỗ, tài khoản).
- **4 nguyên nhân độc lập** đều đã sửa:
  1. Ghi file **không atomic** → dùng `.tmp` + `fsync` + `rename` (atomic).
  2. **Debounce 400ms** nuốt dòng cuối → thêm `flushDb()` + handler `SIGINT`/`SIGTERM`.
  3. Render free tier **xoá `/tmp`** khi restart → đổi `DATA_FILE` sang thư mục có ghi.
  4. Simulator **không re-subscribe** sau reconnect (MQTT clean session) → `on_connect` subscribe lại.
- **Phía App**: module `storage.js` lưu **cache lịch sử** + **session JWT** vào `AsyncStorage` → tắt app mở lại vẫn xem lịch sử, không phải đăng nhập lại.
- **Kiểm chứng**: tạo hóa đơn → tắt server (SIGTERM) → khởi động lại → **4 hóa đơn, 500 booking, 3 user vẫn còn nguyên**.

![Minh chung du lieu khong mat khi tat va khoi dong lai server - tao hoa don qua REST API, tat server bang SIGTERM, khoi dong lai va kiem tra 4 hoa don, 500 lan dat cho, 3 tai khoan van con nguyen](anh/du-lieu-ben-vung.png)

### Slide 11c – App offline-first: tắt app vẫn không mất lịch sử
- **Vấn đề**: App bị Android kill / người dùng đóng app → mất trạng thái trong RAM.
- **Giải pháp**: module `app/src/storage.js` lưu cache lịch sử + session JWT vào **AsyncStorage**.
- App đọc cache **trước** khi gọi API → hiển thị dữ liệu ngay, không còn "màn hình trống".
- Backend offline → vẫn xem được lịch sử cũ; token hết hạn → tự báo đăng nhập lại.
- **Minh chứng**: tắt App → mở lại với Backend offline → lịch sử **5 lượt xe / 18.000đ** vẫn nguyên, vẫn *"Đã đăng nhập – CLOUD01"*.

![Minh chung co che cache cuc bo cua App React Native - AsyncStorage luu 3 khoa gom cau hinh, cache lich su 5 hoa don va session JWT, khi tat app mo lai voi Backend offline van hien thi du lich su va van dang nhap](anh/app-cache-offline.png)

![Man hinh tab Lich su cua App khi Backend offline nhung du lieu van hien thi day du tu cache AsyncStorage voi 5 luot xe va tong phi 18.000d](anh/app-web-offline-cache.png)

![Serial Monitor Wokwi - log kết nối MQTT và trạng thái 6 ô được cập nhật mỗi giây](anh/wokwi-serial2.png)

### Slide 12 – Kết luận & hướng phát triển
- **Kết luận**: hệ thống 4 tầng chạy liên thông, mô phỏng 100%, đạt đủ yêu cầu 3 lab + server + nâng cấp.
- **Hạn chế**: chưa có phần cứng thật, thanh toán online thật, lưu JSON thay database.
- **Hướng phát triển**: thanh toán QR · camera nhận diện biển số (ESP32-CAM + OCR) · dự báo chỗ trống bằng ML · phân quyền vai trò · push notification.
- **Link repo + QR video demo**.
- **Server cloud**: https://smart-parking-ltdd2.onrender.com (mở được ngay, không cần cài gì).
- *Gợi ý hình: QR code GitHub + QR YouTube + QR server cloud.*

---

## Phụ lục trình bày
- **Bố cục thời gian**: Slide 1–5 (4 phút) · Slide 6–9 (4 phút) · Slide 10–11 (2 phút) · Slide 12 (1 phút) + **demo live 2 phút**.
- **Demo live nên làm**: 2 điện thoại cùng đặt P3 → 1 thành công, 1 báo *"O da duoc dat boi SV01"*; sau đó mở Web Dashboard tab Thống kê để thấy doanh thu tăng.
