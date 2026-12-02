# CACH CHAY DU AN MOI LAN (da deploy cloud xong)

TOM TAT 1 DONG: Mo thu muc du an -> double-click `CHAY_DU_AN.bat` -> xong.
Hoac go trong terminal: `python run_project.py`

---

## TOM TAT

Ban DA deploy cloud xong (`https://smart-parking-ltdd2.onrender.com`).
Server, broker, web dashboard, du lieu demo - tat ca da san sang 24/7 tren Render.

Con dung 1 viec phai lam moi lan trinh bay: khoi dong "thiet bi that" (simulator)
de web + App co du lieu that thay vi du lieu ao.

```
+-------------------------------------------------------------+
|  1. Chay:  python run_project.py   (hoac double-click .bat)  |
|                          v                                  |
|  2. Mo:    https://smart-parking-ltdd2.onrender.com         |
|                          v                                  |
|  3. App RN: dan link vao "Cai dat ket noi" -> Ket noi        |
|                          v                                  |
|  4. Bam nut tren web -> App hien ngay trang thai o do        |
|                          v                                  |
|  5. Ctrl+C de dung khi trinh bay xong                        |
+-------------------------------------------------------------+
```

---

## CACH 1 - Double-click (khuyen nghi cho GV)

1. Mo thu muc `D:\LTDD2` tren File Explorer
2. **Double-click `CHAY_DU_AN.bat`**
3. Mot cua so den hien ra, doi den khi thay:

```
==================================================================
  SMART PARKING - CHE DO CLOUD (Render)
==================================================================
  Server    : https://smart-parking-ltdd2.onrender.com
  MQTT-WS   : wss://smart-parking-ltdd2.onrender.com/mqtt
  Tai khoan : esp32 / esp32123

[1/4] Kiem tra server cloud...
  OK - broker online, 6 o gui
[2/4] Dung simulator cu (neu co)...
  Da dung 1 process cu
[3/4] Bat thiet bi ao tren cloud...
  Backend tu dong tat 'thiet bi ao' khi simulator that ket noi.
[4/4] Khoi dong simulator (thiet bi that) ket noi cloud...
  [WS] MQTT-over-WebSocket -> wss://smart-parking-ltdd2.onrender.com/mqtt
  [SIM] Connected + subscribed ({'session present': 0})

==================================================================
  SAN SANG
==================================================================
  Web Dashboard : https://smart-parking-ltdd2.onrender.com
  App React Native : dien link tren vao 'Cai dat ket noi'
  Che do simulator : quiet  (chi chay khi co lenh tu App)

  Nhan Ctrl+C de dung.
```

4. **Giu cua so den do mo** -> mo trinh duyet vao web -> bam nut thu.
5. Xong thi **nhan `Ctrl + C`** trong cua so den de dung.

> CANH BAO: **Dung dong cua so den** khi dang trinh bay - dong la simulator dung,
> cloud quay ve che do thiet bi ao.

---

## CACH 2 - Terminal (dung hang ngay)

```powershell
cd d:\LTDD2
python run_project.py
```

### Tat ca cac lenh

| Lenh | Tac dung |
|---|---|
| `python run_project.py` | **Chay du an (cloud)** - lenh chinh |
| `python run_project.py --check` | Chi xem trang thai cloud (khong chay gi) |
| `python run_project.py --mode demo` | Simulator tu sinh xe vao/ra (demo tu dong) |
| `python run_project.py --local` | Chay local tren may (khong can mang) |
| `python run_project.py --stop` | Dung moi process dang chay |
| `python run_project.py --help` | Xem tat ca tuy chon |

> `--mode demo` dung khi **khong co ai bam nut** nhung van muon web co xe chay
> de bieu do "Doanh thu" va "Top nguoi dung" dep. Mac dinh la `quiet`
> (chi co xe khi App/Web ra lenh -> de chung minh luong du lieu).

---

## KET NOI APP REACT NATIVE (lam 1 lan, sau do tu nho)

1. Mo App -> tab **Cai dat ket noi**
2. O **Link server**: dan `https://smart-parking-ltdd2.onrender.com`
3. O **Ma sinh vien**: `SV01` (may 2 thi `SV02`)
4. Chon che do **Qua Backend**
5. Bam **Ket noi / Ap dung** -> toast "Da ket noi"

> App tu suy ra ca REST lan MQTT-WS tu 1 link duy nhat.
> Khong can mang WiFi giong nhau - dung link cloud thi moi thu qua Internet.

---

## KIEM TRA NHANH (10 giay)

Bam nut tren web -> App phai hien ngay:

| Bam tren web | App/Web phai hien |
|---|---|
| **Xe vao** (P1) | O P1 doi sang **CO XE**, App dong bo trong <1s |
| **Xe ra** (P1) | O P1 ve **TRONG** + hoa don 1 phut / 0d |
| **Mo barrier** | Trang thai cong -> **OPEN** |

**Kiem tra thiet bi that dang chay:**
```powershell
python run_project.py --check
```
```
  Thiet bi that online : True     <- phai la True
  Thiet bi ao  active  : False    <- phai la False (backend da tat ao)
  Broker clients       : 3
```

---

## 4 TINH HUONG THUONG GAP & CACH XU LY

### 1. "Broker OFFLINE" / "Thiet bi ao" tren web
**Nguyen nhan:** simulator chua chay (da tat may / dong cua so).
**Cach sua:** chay lai `python run_project.py`.

### 2. "Render free co the dang ngu - doi toi da 30-60 giay"
**Nguyen nhan:** Render free ngu sau ~15 phut khong co request.
**Cach sua:** doi 30-60 giay roi thu lai. Script da tu kiem tra va bao loi ro rang.

### 3. Web khong cap nhat du lieu
**Cach sua:** refresh trang (F5). Neu van khong -> kiem tra `python run_project.py --check`.

### 4. Mat du lieu sau khi deploy
**Nguyen nhan:** Render free **chua gan Persistent Disk** -> moi lan deploy container moi, du lieu cu mat.

**Hien trang:** backend **tu seed lai du lieu demo day du** moi lan deploy
(808 hoa don - 2.464 dat cho - 24 tai khoan) -> **van trinh bay duoc binh thuong**.

**Muon du lieu song vinh vien:** xem `docs/HUONG_DAN_GAN_RENDER_DISK.md`
( Render **free khong ho tro** Persistent Disk - can plan tra phi hoac doi nha cung cap).

---

## CAU TRUC SAU KHI CHAY

```
D:\LTDD2\
|-- CHAY_DU_AN.bat        <- double-click de chay (cach 1)
|-- run_project.py        <- script chinh (cach 2)
|-- simulator\
|   +-- _run_cloud.log    <- log lan chay gan nhat (tu dong ghi de)
|-- backend\              <- code server (da deploy len Render)
|-- app\                  <- code React Native
|-- esp32\                <- firmware (da build OK tren Wokwi)
+-- docs\                 <- tai lieu + bang chung
```

---

## CAN CUU?

### Khong chay duoc script
```powershell
cd d:\LTDD2
python --version          # phai >= 3.10
cd backend; npm install   # neu bao thieu module
```

### Muon chay local (khong can mang, offline)
```powershell
python run_project.py --local
```
-> Web: `http://localhost:3000` - App RN dan `http://localhost:3000`
( App RN tren dien thoai can **cung WiFi** voi may tinh)

### Tai lieu lien quan
| File | Noi dung |
|---|---|
| `LINK_NOP_BAI.md` | Link nop bai + huong dan nhap link vao App |
| `docs/CHUNG_MINH_LUONG_DU_LIEU.md` | Bang chung luong App <- Broker <- Thiet bi |
| `docs/HUONG_DAN_GAN_RENDER_DISK.md` | Cach gan disk de du lieu ben vung |
| `docs/WOKWI_CAP_NHAT.md` | Huong dan cap nhat firmware tren Wokwi |
