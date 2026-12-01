# Deploy Backend lên cloud — lấy "Link Server cloud"

Tài liệu này mô tả cách deploy **chuẩn** để lấy link `https://xxx.onrender.com`
dùng cho ô #5 trong phiếu chấm, và cách kết nối App React Native + ESP32
vào server đó bằng **một URL duy nhất**.

---

## 0. Kiến trúc sau khi deploy (giải quyết vấn đề WebSocket)

```
┌──────────────┐  MQTT 1883   ┌─────────────────────┐
│ ESP32/Wokwi  ├─────────────>│  test.mosquitto.org │
│ Simulator    │              │  (broker public)    │
└──────────────┘              └──────────┬──────────┘
                                          │ mqtt://
                                          v
                        ┌──────────────────────────────────┐
   App React Native     │  Render: smart-parking-ltdd2     │
   ──wss://…/mqtt──────>│  • REST API  /api/*              │
                        │  • SSE       /api/stream         │
   Dashboard (web)      │  • MQTT-WS BRIDGE  /mqtt  <──────┼── 1 ket noi MQTT
   ──https://…/api/…───>│  • JSON store /opt/render/       │   duy nhat xuong
                        │    parking-data/parking.json     │   broker
                        └──────────────────────────────────┘
```

**Van de duoc giai quyet:** App React Native **chi** noi duoc MQTT qua
WebSocket (`ws://`/`wss://`). Broker public `test.mosquitto.org` mo cong
**1883** va **443** nhung **khong bat WebSocket 8084** → App khong ket noi
duoc broker cloud.

→ Backend dong vai tro **MQTT-over-WebSocket bridge** (`backend/mqttWsBridge.js`):
App noi vao `wss://<server>/mqtt`, bridge noi xuong broker bang `mqtt://`.
**Chi 1 ket noi MQTT duy nhat** xuong broker dung cho N App, va **App chi can
1 URL HTTPS duy nhat** — khong phai mo port broker, khong can IP may.

---

## 1. Deploy len Render.com (khuyen dung — free)

### Buoc 1 — Tao Web Service
1. Vao https://render.com → **Sign Up** (co tai khoan GitHub la du).
2. **New +** → **Web Service** → chon repo `Phong220205/smart-parking-ltdd2`.
3. Dien cau hinh:

| O | Gia tri |
|---|---|
| Name | `smart-parking-ltdd2` |
| Region | **Singapore** (gan VN nhat) |
| Branch | `master` |
| **Root Directory** | `backend` ← **quan trong** |
| Language | Node |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

### Buoc 2 — Environment Variables

| Key | Value | Ghi chu |
|---|---|---|
| `MQTT_URL` | `mqtt://test.mosquitto.org:1883` | broker public, khong can user/pass |
| `MQTT_USER` | *(de trong)* | broker public cho anonymous |
| `MQTT_PASS` | *(de trong)* | |
| `MQTT_WS_PATH` | `/mqtt` | duong dan WebSocket bridge |
| `JWT_SECRET` | *Generate Value* | Render tu sinh chuoi ngau nhien |
| `ADMIN_PASS` | *Generate Value* | |
| `DATA_FILE` | `/opt/render/parking-data/parking.json` | **phai nam trong Render Disk** (xem Buoc 2b) |

> **Hoac dung Blueprint**: file `render.yaml` o thu muc goc da chua san toan bo
> cau hinh tren → Render doc tu dong khi tao Blueprint.
>
> ⚠️ **Render KHONG tu cap nhat service da ton tai khi `render.yaml` thay doi.**
> File `render.yaml` chi duoc doc luc TAO service tu Blueprint. Service hien tai
> da tao roi → moi thay doi trong `render.yaml` **khong co hieu luc** tren cloud.
> => Can lam theo Buoc 2b (Dashboard) cho service dang chay.

### Buoc 2b — Giu du lieu qua restart (Render Disk) — **QUAN TRONG**

> 🔴 **Ly do du lieu bi mat:** Render free tier — moi lan deploy/restart tao
> container MOI, filesystem bi xoa sach. File trong thu muc source
> (`/opt/render/project/src/...`) cung bi xoa vì source duoc clone lai.
> => `parking.json` + `.bak` bien mat, lich su (hoa don, dat cho, tai khoan) = 0.
>
> ✅ **Cach khac phuc:** gan **Render Persistent Disk**.

**Trong Render Dashboard → service `smart-parking-ltdd2`:**

| Buoc | Thao tac |
|---|---|
| 1 | Tab **Disks** → **New Disk** |
| 2 | Name: `parking-data` |
| 3 | Mount Path: `/opt/render/parking-data` |
| 4 | Size: `1 GB` |
| 5 | **Save**, roi **Deploy lại** (Render tu gan disk vao container moi) |

> ✅ **KHONG CAN sua bien moi truong `DATA_FILE`.**
> Backend da tu dong quet thu muc disk da gan (`backend/server.js` →
> `findMountedDiskDir()`) va chuyen sang dung no ngay khi container khoi dong.
> → Chi can **tao Render Disk + Deploy lai** la du.
>
> Neu ban VAN muon dat `DATA_FILE` = `/opt/render/parking-data/parking.json`
> (khong bat buoc) thi backend cung uu tien gia tri nay.

**Kiem tra da gan dung chua:**
```powershell
curl https://smart-parking-ltdd2.onrender.com/api/health/deep
# "storage":{"persistent":true,"source":"render-disk",...}  -> OK, du lieu ben vung
# "storage":{"persistent":false,"source":"render-source",...} -> CHUA gan, du lieu se mat
```

### Buoc 3 — Lay link
Sau khi deploy thanh cong (2–4 phut):
```
https://smart-parking-ltdd2.onrender.com
```
→ Day chinh la **link server cloud** dien vao o #5.

### Buoc 4 — Kiem tra
```powershell
# 1. Backend song?
curl https://smart-parking-ltdd2.onrender.com/api/health
# {"ok":true,"mqtt":true,"online":false,"slots":6,"ts":...}

# 2. Bridge MQTT-WS san sang?
curl https://smart-parking-ltdd2.onrender.com/api/bridge
# {"ok":true,"path":"/mqtt","clients":0,...}

# 3. Dashboard web
# mo https://smart-parking-ltdd2.onrender.com  -> giao dien 5 tab
```
> ⚠️ **Render free ngu sau ~15 phut khong co request** → lan truy cap dau tien
> co the mat **30–60 giay** de khoi dong lai. App da co tu reconnect 2 giay
> nen se tu ket noi lai sau khi server thuc day.

---

## 1b. Du lieu mau (dashboard co so lieu ngay khi deploy)

`data/` duoc `.gitignore` (dung — khong commit du lieu runtime), nen container
Render moi se co **database rong** → bieu do trong, GV cham diem khong co gi.

Backend da giai quyet bang **auto-seed**:

| Item | Gia tri |
|---|---|
| File mau | `backend/seed-data.json` (duoc commit vao repo) |
| Tu dong | Backend tu nap file mau **lan dau** khi DB rong (< 50 hoa don) |
| Noi dung | 14 ngay · 808 hoa don · 2464 lan dat cho · 1616 log RFID · 24 tai khoan |
| Doanh thu | ~7.047.000 VND / 14 ngay (~500.000 VND/ngay) |
| Tat | Dat env `AUTO_SEED=0` |

Kiem tra tren cloud:
```powershell
curl https://smart-parking-ltdd2.onrender.com/api/stats
# "days":[...7 ngay...], "byHour7":[24 gia tri], "topUsers":[...]
```

### Nap lai du lieu thu cong (khi da co du lieu cu va muon lam moi)

```powershell
# 1. Tao du lieu moi (14 ngay) + nap thang len cloud
python simulator/seed_data.py --days 14 --reset --upload https://smart-parking-ltdd2.onrender.com

# 2. Hoac tao file roi upload bang curl
python simulator/seed_data.py --days 14 --reset --out data/seed.json
curl -X POST https://smart-parking-ltdd2.onrender.com/api/admin/seed -F "file=@data/seed.json"
```

> Endpoint `/api/admin/seed` ghi **that** xuong dia ngay (`writeDbNow()`), nen du
> lieu ton tai sau restart. Dat env `ADMIN_SEED_KEY` de khoa endpoint nay.

### Tai khoan trong du lieu mau

| Tai khoan | Mat khau |
|---|---|
| `SV01` … `SV24` | `sv01@123` … `sv24@123` (chu thuong) |

---

## 2. Ket noi App React Native vao server cloud

Mo App → tab **🅿️ Bai** → **⚙️ Cai dat ket noi (nhap link server)**:

| O | Nhap |
|---|---|
| Link server | `https://smart-parking-ltdd2.onrender.com` |
| Ma sinh vien | `SV01` (hoac `SV02` de demo 2 may) |
| Che do | **🌐 Qua Backend** (mac dinh) |

App tu suy ra:
- REST API → `https://smart-parking-ltdd2.onrender.com/api/...`
- MQTT WebSocket → `wss://smart-parking-ltdd2.onrender.com/mqtt`

> **Che do 📡 Thang Broker**: dung khi ban tu chay Broker co bat WebSocket
> (`ws://<IP-may>:9001`) — vi du khi demo offline trong lop.

---

## 3. Ket noi ESP32 (Wokwi) vao broker cloud

Firmware mac dinh da tro san broker public:

```cpp
const char* MQTT_HOST = "test.mosquitto.org";
const int   MQTT_PORT = 1883;
```

Chi can nap lai `esp32/parking_firmware.ino` len Wokwi → ESP32, Simulator va
Backend cloud deu dung chung mot broker → du lieu hien thi dong bo tren
Dashboard cloud.

Simulator tren may local cung chi can doi broker:
```powershell
python simulator/parking_simulator.py --mode demo --host test.mosquitto.org --user "" --password ""
```

---

## 4. Broker public dung cho do an

| Dich vu | Free tier | Ghi chu |
|---|---|---|
| **test.mosquitto.org** | khong gioi han (cong cong) | 1883 + 443, **khong co WebSocket** → dung bridge |
| HiveMQ Cloud | 100 client | Co WebSocket + TLS, quan ly tai khoan |
| EMQX Cloud Serverless | 1M session/phut | Dashboard dep, chup anh bao cao |
| Mosquitto tren VPS/Oracle Free | tu quan | Giong `broker/docker-compose.yml` trong repo |

---

## 5. Neu muon tu host broker (khong dung broker cong cong)

```powershell
cd broker
docker compose up -d
```
- ESP32/Simulator → `mqtt://<IP-may>:1883`
- App (che do *Thang Broker*) → `ws://<IP-may>:9001`
- Backend cloud → `MQTT_URL = mqtt://<IP-may>:1883`
  (can mo port 1883 tren router — hoac dung `ngrok tcp 1883`)

---

## 6. Bang so sanh cac phuong an "link server cloud"

| Phuong an | Uu | Nhuoc | Link |
|---|---|---|---|
| **Render.com** (khuyen dung) | Link `.onrender.com` lau dai, HTTPS, mien phi, co badge CI | Ngu 15 phut khong request | `https://<ten>.onrender.com` |
| Cloudflare Tunnel | Mien phi, link `*.trycloudflare.com` | **Chi song khi may ban bat** | tam |
| localtunnel (`loca.lt`) | Nhanh, khong can dang nhap | Tat may la mat link | tam |
| VPS / Oracle Cloud | Kiem soat hoan toan | Ton cong cau hinh | `https://<IP>` |