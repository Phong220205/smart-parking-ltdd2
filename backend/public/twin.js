/* ==========================================================================
   TWIN.JS - DIGITAL TWIN ENGINE (2D top-down, xe chuyen dong that)
   --------------------------------------------------------------------------
   YEU CAU:
     - Phai la "Digital Twin": moi TRANG THAI o do deu lay tu Backend/IoT that,
       khong phai hinh anh xe dung yen hay animation gia lap.
     - Khi co du lieu moi (dat cho / xe vao / xe ra), xe phai DI CHUYEN:
         vuao cong -> chay theo duong -> doi vao o do -> dung lai.
     - Neu khong co du lieu moi, o do hien trang thai that (co xe / trong /
       da dat) cua Backend.

   KIEN TRUC:
     - Scene: 1 canvas 2D, ve theo he toa do pixel co dinh (900 x 520).
     - Occupancy: snapshot slot tu /api/status -> o do lay mau theo that.
     - Traffic: doc /api/bookings + /api/receipts -> suy ra cac SU KIEN
       (enter / exit / reserve) -> phat ra "van chuyen" cho xe chay tren
       duong. Chi dung du lieu that, khong random.
     - Vehicle: moi xe co vong tron, huong, vi tri, mau -> chay theo duong
       cong diem (duong ben ngoai -> duong noi bo -> o do).

   KY THUAT:
     - Canvas 2D thuan, khong thu vien ngoai -> nhanh, nhe.
     - requestAnimationFrame + fixed timestep de chuyen dong on dinh.
     - Devicepixelratio-aware -> khong mo` khi hien tren Retina/4K.
   ========================================================================== */
(function () {
  'use strict';

  const W = 960;
  const H = 540;

  /* =====================================================================
   *  HINH HOC BAI XE
   *  ---------------------------------------------------------------------
   *                    +--------------------------------------+
   *      P1            P2            P3          |            |
   *    [_____]      [_____]      [_____]        |  KHU QUAY  |
   *    [_____]      [_____]      [_____]        |    DAU     |
   *  --------------------------------------------|            |
   *    [_____]      [_____]      [_____]        |            |
   *    [_____]      [_____]      [_____]        |            |
   *      P4            P5            P6          |            |
   *    +-------------+-------------+------------+------------+
   *    |     CỔNG VÀO                  |     CỔNG RA        |
   *    +--------------------------------------------------+
   * ===================================================================== */
  const GEO = {
    lot: { x: 28, y: 24, w: 904, h: 372 },
    road: { x: 28, y: 408, w: 904, h: 76 },
    aisle: { x: 62, y: 176, w: 800, h: 84 },

    slots: [
      { id: 'P1', x: 186, y: 42, w: 176, h: 118, face: 'down' },
      { id: 'P2', x: 386, y: 42, w: 176, h: 118, face: 'down' },
      { id: 'P3', x: 586, y: 42, w: 176, h: 118, face: 'down' },
      { id: 'P4', x: 186, y: 270, w: 176, h: 118, face: 'up' },
      { id: 'P5', x: 386, y: 270, w: 176, h: 118, face: 'up' },
      { id: 'P6', x: 586, y: 270, w: 176, h: 118, face: 'up' }
    ],

    gates: [
      { id: 'IN', x: 118, label: 'CỔNG VÀO' },
      { id: 'OUT', x: 842, label: 'CỔNG RA' }
    ],

    turn: { x: 786, y: 42, w: 130, h: 118 }
  };

  const CAR_W = 34;   // chieu rong xe (hoa ngang)
  const CAR_H = 58;   // chieu dai xe (moc chieu doc)

  /* =====================================================================
   *  TIEN ICH
   * ===================================================================== */
  const css = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /** Diem cach giua 2 diem. */
  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  /* =====================================================================
   *  DUONG DI (WAYPOINT GRAPH)
   *  Xe chay theo cac diem -> tao duong cong "thong minh" chu khong
   *  phai hinh anh gia lap.
   * ===================================================================== */
  const slotById = {};
  GEO.slots.forEach((s) => { slotById[s.id] = s; });

  /** Diem "dau xe" cua mot o do (vi tri xe dung trong o). */
  function slotAnchor(s) {
    return {
      x: s.x + s.w / 2,
      y: s.face === 'down' ? s.y + s.h - CAR_H / 2 - 8 : s.y + CAR_H / 2 + 8
    };
  }

  /** Diem tiep giac tren duong noi bo cua mot o do. */
  function slotAislePoint(s) {
    return {
      x: s.x + s.w / 2,
      y: s.face === 'down' ? GEO.aisle.y + GEO.aisle.h : GEO.aisle.y
    };
  }

  const ROAD_MID = GEO.road.y + GEO.road.h / 2;

  /* Diem giao giua duong noi bo voi duong ben ngoai (truc cho 2 cong). */
  const JUNCTION = {
    IN: { x: GEO.gates[0].x, y: GEO.aisle.y + GEO.aisle.h / 2 },
    OUT: { x: GEO.gates[1].x, y: GEO.aisle.y + GEO.aisle.h / 2 }
  };

  /**
   * Duong di cua xe (waypoint) - dua tren hinh hoc that cua bai:
   *
   *   ENTER (cong vao):
   *     1. Xuat hien ngoai khung, ben duoi cong vao
   *     2. Chay len qua cong vao (x = CỔNG VÀO) vao duong ben ngoai
   *     3. Chay ngang tren duong ben ngoai ve phai, nang len duong noi bo
   *     4. Chay doc tren duong noi bo toi canh o do
   *     5. Lui vao o do
   *
   *   EXIT (cong ra):
   *     1. Ra khoi o do len duong noi bo
   *     2. Chay doc tren duong noi bo ve phai, nang xuong duong ben ngoai
   *     3. Chay ngang tren duong ben ngoai sang phai, toi cong ra
   *     4. Chay xuong qua cong ra, xuat hien ngoai khung
   */
  function buildPath(type, slotId) {
    const s = slotById[slotId];
    if (!s) return [];
    const inGate = GEO.gates[0], outGate = GEO.gates[1];
    const aisleMid = GEO.aisle.y + GEO.aisle.h / 2;

    let pts;
    if (type === 'enter') {
      pts = [
        // 1. Xuat hien ngoai khung, ngay ben duoi cong vao
        { x: inGate.x, y: GEO.road.y + GEO.road.h + 30 },
        // 2. Qua cong vao, len den duong ben ngoai
        { x: inGate.x, y: ROAD_MID },
        // 3. Chay ngang sang phai va nang len duong noi bo
        { x: JUNCTION.IN.x, y: ROAD_MID },
        { x: JUNCTION.IN.x, y: aisleMid },
        // 4. Chay doc tren duong noi bo toi canh o do
        { x: s.x + s.w / 2, y: aisleMid },
        slotAislePoint(s),
        // 5. Lui vao o do
        slotAnchor(s)
      ];
    } else {
      // EXIT
      pts = [
        slotAnchor(s),
        slotAislePoint(s),
        // 2. Chay doc tren duong noi bo ve phai
        { x: s.x + s.w / 2, y: aisleMid },
        { x: JUNCTION.OUT.x, y: aisleMid },
        // 3. Nang xuong duong ben ngoai
        { x: JUNCTION.OUT.x, y: ROAD_MID },
        // 4. Chay qua cong ra, xuat hien ngoai khung
        { x: outGate.x, y: ROAD_MID },
        { x: outGate.x, y: GEO.road.y + GEO.road.h + 30 }
      ];
    }

    // [FIX] Loai bo cac diem TRUNG NHAU lien tiep.
    //   Cong vao trung voi diem giao (JUNCTION.IN.x === inGate.x) nen duong
    //   di co doan dai = 0 -> xe mat 1 frame o moi do va khong "bam" duong.
    //   Loai bo diem thua giup duong di lien mach, xe chay muot hon.
    const clean = [];
    for (const p of pts) {
      const last = clean[clean.length - 1];
      if (last && Math.abs(last.x - p.x) < 0.5 && Math.abs(last.y - p.y) < 0.5) continue;
      clean.push(p);
    }
    return clean;
  }

  /* =====================================================================
   *  XE (VEHICLE)
   * ===================================================================== */
  class Vehicle {
    constructor(path, opts) {
      this.path = path;
      this.seg = 0;
      this.t = 0;                 // ti le trong segment hien tai (0..1)
      this.speed = opts.speed || 78;   // px / giay
      this.color = opts.color || css('--car-body');
      this.color2 = opts.color2 || css('--car-body-2');
      this.user = opts.user || '';
      this.slot = opts.slot || '';
      this.kind = opts.kind || 'enter';
      this.done = false;
      this.dead = false;
      this.parked = false;

      const p0 = path[0];
      this.x = p0.x;
      this.y = p0.y;
      this.angle = 0;
      this.wheelAngle = 0;
      this.opacity = 0;
    }

    /** Cap nhat vi tri theo thoi gian. */
    update(dt) {
      // [FIX] Xe da den dau -> chi con fade out roi bi xoa.
      //   Truoc day `if (this.done) return;` o dau ham lam opacity BAO TAI
      //   o gia tri 1 -> xe "dong" vinh vien tren canvas, khong bao gio bien mat,
      //   va Scene.vehicles phinh len -> nhung chong xe chong tren nhau.
      //   Bay gio: done = da toi dich, van phai chay tiep de fade out + dead.
      if (this.done) {
        this.opacity = Math.max(0, this.opacity - dt * 1.6);
        if (this.opacity <= 0) this.dead = true;
        return;
      }

      // Fade in khi xuat hien
      this.opacity = Math.min(1, this.opacity + dt * 4.5);

      const from = this.path[this.seg];
      const to = this.path[this.seg + 1];
      if (!to) {
        this.done = true;
        return;
      }

      const len = dist(from, to);
      if (len < 0.001) { this.seg++; return; }

      this.t += (this.speed * dt) / len;

      if (this.t >= 1) {
        // chuyen sang segment moi, giu phan du
        const carry = this.t - 1;
        this.seg++;
        this.t = carry;
        const nf = this.path[this.seg];
        const nt = this.path[this.seg + 1];
        if (!nt) {
          this.done = true;
          this.x = nf.x; this.y = nf.y;
          return;
        }
        this.x = nf.x; this.y = nf.y;
        return;
      }

      const e = easeInOut(this.t);
      this.x = lerp(from.x, to.x, e);
      this.y = lerp(from.y, to.y, e);

      // Huong xe theo duong (bo qua khi segment quay dau goc)
      const ang = Math.atan2(to.y - from.y, to.x - from.x);
      if (Math.abs(to.y - from.y) > 6 || Math.abs(to.x - from.x) > 6) {
        this.angle = ang;
      }
      this.wheelAngle += (this.speed * dt) / 12;

      // Xe da dung han trong o do -> bao ngoai (dashboard se dong bo lai
      // trang thai tu Backend, khong tu gia lap).
      // [FIX] Truoc day chi kiem tra khi T cua segment CUOI da >= 0.98.
      //   Nhung `this.t` bi "carry" sang segment moi khi T >= 1, nen no
      //   thuong NHO hon 1 -> dieu kien khong bao gio dung -> onArrive
      //   (dong bo lai trang thai tu Backend) KHONG chay.
      //   -> Doi sang: bao khi xe da den waypoint CUOI (segment cuoi + t gan 1).
      const lastSeg = this.path.length - 2;
      if (this.kind === 'enter' && this.seg >= lastSeg && this.t >= 0.9) {
        if (!this.parked) {
          this.parked = true;
          if (typeof Scene.onVehicleArrive === 'function') {
            Scene.onVehicleArrive(this.slot, this.user);
          }
        }
      }
    }

    /** Ve xe top-down: than xe, kinh, den, vong quay. */
    draw(ctx) {
      if (this.opacity <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = this.opacity;
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle + Math.PI / 2);   // hinh 2D mac dinh huong "len"

      // Bong duoi
      ctx.save();
      ctx.globalAlpha = this.opacity * 0.5;
      ctx.fillStyle = css('--car-shadow');
      ctx.beginPath();
      ctx.ellipse(3, 5, CAR_W * 0.52, CAR_H * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Than xe (bo goc tron, gradient doc cho khoi 3D)
      const grad = ctx.createLinearGradient(-CAR_W / 2, 0, CAR_W / 2, 0);
      grad.addColorStop(0, this.color2);
      grad.addColorStop(0.42, this.color);
      grad.addColorStop(1, this.color2);
      ctx.fillStyle = grad;
      roundRect(ctx, -CAR_W / 2, -CAR_H / 2, CAR_W, CAR_H, 11);
      ctx.fill();

      // Vien sang
      ctx.strokeStyle = 'rgba(255,255,255,0.30)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Kinh truoc + sau
      ctx.fillStyle = css('--car-glass');
      roundRect(ctx, -CAR_W / 2 + 5, -CAR_H / 2 + 9, CAR_W - 10, 13, 4);
      ctx.fill();
      roundRect(ctx, -CAR_W / 2 + 6, CAR_H / 2 - 19, CAR_W - 12, 10, 3.5);
      ctx.fill();

      // Den phia truoc
      ctx.fillStyle = css('--car-light');
      roundRect(ctx, -CAR_W / 2 + 4, -CAR_H / 2 + 2.5, 7, 4, 1.6);
      ctx.fill();
      roundRect(ctx, CAR_W / 2 - 11, -CAR_H / 2 + 2.5, 7, 4, 1.6);
      ctx.fill();

      // Vong quay
      ctx.save();
      ctx.strokeStyle = 'rgba(8, 12, 20, 0.75)';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      const wy = CAR_H / 2 - 12;
      ctx.beginPath();
      ctx.moveTo(-CAR_W / 2 - 1.5, wy - 6);
      ctx.lineTo(-CAR_W / 2 - 1.5, wy + 6);
      ctx.moveTo(CAR_W / 2 - 1.5, wy - 6);
      ctx.lineTo(CAR_W / 2 - 1.5, wy + 6);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }
  }

  /* =====================================================================
   *  SCENE (BO DEM)
   * ===================================================================== */
  const Scene = {
    canvas: null,
    ctx: null,
    dpr: 1,
    vehicles: [],
    slots: {},          // trang thai o do tu backend
    my: 'SV01',
    gate: 'CLOSED',
    last: 0,
    raf: null,
    running: false,
    seenEvents: new Set(),
    booted: false,
    bootAt: 0,            // moc thoi gian mo trang -> bo qua su kien cu
    clock: 0,            // dong ho noi bo cho hieu ung quet radar
    onVehicleArrive: null
  };

  /* ---------- Khoi tao ---------- */
  function init() {
    Scene.canvas = document.getElementById('twin');
    if (!Scene.canvas) return;
    Scene.ctx = Scene.canvas.getContext('2d');
    Scene.bootAt = Date.now();
    resize();
    window.addEventListener('resize', resize);

    Scene.canvas.addEventListener('click', onCanvasClick);
    Scene.canvas.addEventListener('mousemove', onCanvasHover);
    Scene.canvas.addEventListener('mouseleave', () => { Scene.hover = null; });
  }

  function resize() {
    if (!Scene.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    Scene.dpr = dpr;
    Scene.canvas.width = W * dpr;
    Scene.canvas.height = H * dpr;
    Scene.canvas.style.aspectRatio = `${W} / ${H}`;
    const ctx = Scene.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------- Hien thi ---------- */
  /**
   * Ve lai khung hinh. Neu co xe dang chay, vong lap animation (rAF) se
   * tu ve lai - ham nay chi dung khi Scene DUNG (khong co xe chay).
   * Nho vay viec poll du lieu moi khong lam "nhap nhay" khung hinh.
   */
  function draw() {
    const ctx = Scene.ctx;
    if (!ctx) return;
    if (Scene.vehicles.length > 0) return;   // rAF lo phan ve
    drawFrame(ctx, Scene.clock);
  }

  /** Ve 1 khung hinh day du (nen, duong, o do, cong, xe). */
  function drawFrame(ctx, t) {
    ctx.clearRect(0, 0, W, H);

    drawBackdrop(ctx);
    drawRoads(ctx);
    drawScan(ctx, t || 0);
    drawSlots(ctx);
    drawGates(ctx);
    drawCars(ctx);
    drawHud(ctx);
  }

  /** Nen + luoi hoa ti (phong cach "digital twin"). */
  function drawBackdrop(ctx) {
    ctx.fillStyle = css('--bg-2');
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = css('--grid-line');
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
    }
    ctx.restore();

    // Vien ben trong
    ctx.save();
    const vg = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, W * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /** Duong ben ngoai (2 chieu) + duong noi bo (1 chieu). */
  function drawRoads(ctx) {
    const line = css('--grid-line');

    // San bai
    ctx.save();
    ctx.fillStyle = css('--surface');
    roundRect(ctx, GEO.lot.x, GEO.lot.y, GEO.lot.w, GEO.lot.h, 18);
    ctx.fill();
    ctx.restore();

    // Duong ben ngoai
    ctx.save();
    ctx.fillStyle = css('--asphalt');
    roundRect(ctx, GEO.road.x, GEO.road.y, GEO.road.w, GEO.road.h, 14);
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Vach ke duong ben ngoai
    ctx.save();
    ctx.strokeStyle = css('--asphalt-line');
    ctx.lineWidth = 2.4;
    ctx.setLineDash([16, 14]);
    ctx.beginPath();
    ctx.moveTo(GEO.road.x + 20, ROAD_MID);
    ctx.lineTo(GEO.road.x + GEO.road.w - 20, ROAD_MID);
    ctx.stroke();
    ctx.restore();

    // Duong noi bo
    ctx.save();
    ctx.fillStyle = css('--asphalt');
    roundRect(ctx, GEO.aisle.x, GEO.aisle.y, GEO.aisle.w, GEO.aisle.h, 14);
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.stroke();
    ctx.restore();

    // Vach dai o do -> duong noi bo
    ctx.save();
    ctx.strokeStyle = css('--asphalt-line');
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 8]);
    GEO.slots.forEach((s) => {
      const edge = s.face === 'down' ? s.y + s.h : s.y;
      ctx.beginPath();
      ctx.moveTo(s.x + 8, edge);
      ctx.lineTo(s.x + 8, GEO.aisle.y);
      ctx.moveTo(s.x + s.w - 8, edge);
      ctx.lineTo(s.x + s.w - 8, GEO.aisle.y);
      ctx.stroke();
    });
    ctx.restore();

    // Khu quay dau
    ctx.save();
    ctx.fillStyle = css('--surface-2');
    ctx.globalAlpha = 0.5;
    roundRect(ctx, GEO.turn.x, GEO.turn.y, GEO.turn.w, GEO.turn.h, 12);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.strokeStyle = css('--border');
    ctx.stroke();
    ctx.fillStyle = css('--text-faint');
    ctx.font = '700 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KHU QUAY ĐẦU', GEO.turn.x + GEO.turn.w / 2, GEO.turn.y + GEO.turn.h / 2 + 3);
    ctx.textAlign = 'left';
    ctx.restore();

    // Mui ten chieu
    drawArrows(ctx);
  }

  function arrow(ctx, x, y, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -6.5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawArrows(ctx) {
    ctx.save();
    ctx.fillStyle = css('--accent');

    // Duong ngoai: chieu vao (sang phai) o nua tren, chieu ra (sang trai) o nua duoi
    [220, 480, 740].forEach((dx) => {
      arrow(ctx, GEO.road.x + dx, ROAD_MID - 19, 0, 0.30);
      arrow(ctx, GEO.road.x + dx, ROAD_MID + 19, Math.PI, 0.30);
    });

    // Duong noi bo: chay sang phai
    [180, 480, 760].forEach((dx) => {
      arrow(ctx, GEO.aisle.x + dx, GEO.aisle.y + GEO.aisle.h / 2, 0, 0.42);
    });

    ctx.restore();
  }

  /** O do: nen, vien, ma o, trang thai, van xe dung. */
  function drawSlots(ctx) {
    GEO.slots.forEach((s) => {
      const info = Scene.slots[s.id] || {};
      const state = slotState(info, Scene.my);
      const color = state.color;

      // Nen o do
      ctx.save();
      if (state.active) {
        const g = ctx.createLinearGradient(s.x, s.y, s.x, s.y + s.h);
        g.addColorStop(0, hexA(color, 0.30));
        g.addColorStop(1, hexA(color, 0.10));
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = css('--surface-2');
      }
      roundRect(ctx, s.x, s.y, s.w, s.h, 12);
      ctx.fill();
      ctx.restore();

      // Vien
      ctx.save();
      ctx.strokeStyle = state.active ? color : css('--border');
      ctx.lineWidth = state.active ? 2 : 1;
      ctx.setLineDash(state.active ? [] : [7, 6]);
      roundRect(ctx, s.x, s.y, s.w, s.h, 12);
      ctx.stroke();
      ctx.restore();

      // Vach trang dau (noi dung xe)
      ctx.save();
      ctx.strokeStyle = state.active ? color : css('--border-strong');
      ctx.lineWidth = 4;
      ctx.setLineDash([]);
      ctx.beginPath();
      if (s.face === 'down') {
        ctx.moveTo(s.x + 12, s.y + s.h - 6);
        ctx.lineTo(s.x + s.w - 12, s.y + s.h - 6);
      } else {
        ctx.moveTo(s.x + 12, s.y + 6);
        ctx.lineTo(s.x + s.w - 12, s.y + 6);
      }
      ctx.stroke();
      ctx.restore();

      const cx = s.x + s.w / 2;
      const cy = s.y + s.h / 2;

      // Ma o
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = state.active ? color : css('--text-dim');
      ctx.font = '800 24px system-ui, sans-serif';
      ctx.fillText(s.id, cx, cy - 12);

      // Trang thai
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.fillStyle = state.active ? hexA(color, 0.95) : css('--text-faint');
      ctx.fillText(state.label, cx, cy + 12);

      // Nguoi dung
      const who = info.reservedBy || info.currentUser || '';
      if (who) {
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillStyle = css('--text-faint');
        ctx.fillText(who, cx, cy + 30);
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    });
  }

  /** Trang thai o do -> mau + nhan. */
  function slotState(info, my) {
    if (info.occupied) {
      return { color: css('--slot-occupied'), label: 'CÓ XE', active: true };
    }
    if (info.reservedBy) {
      if (info.reservedBy === my) {
        return { color: css('--slot-mine'), label: 'BẠN ĐẶT', active: true };
      }
      return { color: css('--slot-reserved'), label: 'ĐÃ ĐẶT', active: true };
    }
    return { color: css('--slot-free'), label: 'TRỐNG', active: false };
  }

  /** Cong vao/ra + thanh chan (barrier dong/mo theo trang thai that). */
  function drawGates(ctx) {
    const topY = GEO.aisle.y + GEO.aisle.h;
    const open = String(Scene.gate).toUpperCase() === 'OPEN';

    GEO.gates.forEach((g) => {
      const gw = 84;
      const gx = g.x - gw / 2;

      // Duong danh cong
      ctx.save();
      ctx.fillStyle = css('--asphalt');
      roundRect(ctx, gx, topY - 2, gw, GEO.road.y + GEO.road.h - topY + 2, 10);
      ctx.fill();
      ctx.strokeStyle = css('--grid-line');
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Cot cong
      ctx.fillStyle = css('--surface-3');
      ctx.strokeStyle = css('--border');
      ctx.lineWidth = 1;
      [gx - 11, gx + gw - 2].forEach((px) => {
        roundRect(ctx, px, topY - 8, 13, 22, 5);
        ctx.fill();
        ctx.stroke();
      });

      // Thanh chan: ngang khi DONG, day khi MO
      const by = topY + 30;
      ctx.save();
      if (open) {
        // Thanh gac len (mo)
        ctx.translate(gx + gw - 6, by + 2);
        ctx.rotate(-Math.PI / 2.4);
        ctx.fillStyle = css('--ok');
        roundRect(ctx, -3, 0, 6, gw - 12, 3);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        roundRect(ctx, -3, 0, 2.4, gw - 12, 1.2);
        ctx.fill();
      } else {
        // Thanh nằm ngang (dong)
        ctx.fillStyle = css('--surface-3');
        roundRect(ctx, gx + 3, by, gw - 6, 9, 4);
        ctx.fill();
        ctx.fillStyle = css('--danger');
        for (let i = 0; i < 5; i++) {
          ctx.save();
          ctx.translate(gx + 7 + i * 15, by + 4.5);
          ctx.rotate(-Math.PI / 4);
          ctx.fillRect(-4, -4, 8, 9);
          ctx.restore();
        }
      }
      ctx.restore();

      // Nhan cong + den trang thai
      ctx.fillStyle = css('--text-dim');
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(g.label, g.x, by + 26);

      ctx.beginPath();
      ctx.fillStyle = open ? css('--ok') : css('--danger');
      ctx.arc(g.x, by + 34, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
    });
  }

  /** Ve cac xe dang chay (bang xe tren duong). */
  function drawCars(ctx) {
    Scene.vehicles.forEach((v) => v.draw(ctx));
  }

  /** HUD: nen thong tin goc, don vi, so xe dang chay. */
  function drawHud(ctx) {
    ctx.save();
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillStyle = css('--text-faint');
    ctx.fillText('DIGITAL TWIN · TOP-DOWN', 34, GEO.lot.y + 18);
    ctx.restore();
  }

  /**
   * Van quet radar - quet ngang theo chieu duong noi bo, tao cam giac
   * "he thong dang giam sat". Chi la hien thi, khong phai du lieu gia lap.
   */
  function drawScan(ctx, t) {
    const y = GEO.aisle.y + GEO.aisle.h / 2;
    const span = 220;
    const x = GEO.aisle.x + 20 + ((t * 0.16) % (GEO.aisle.w - span - 40));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Vet quet
    const g = ctx.createLinearGradient(x, 0, x + span, 0);
    g.addColorStop(0, 'rgba(56,189,248,0)');
    g.addColorStop(0.75, css('--scan-line').replace(/[\d.]+\)$/, '0.16)'));
    g.addColorStop(1, css('--scan-line').replace(/[\d.]+\)$/, '0.42)'));
    ctx.fillStyle = g;
    ctx.fillRect(x, GEO.aisle.y + 2, span, GEO.aisle.h - 4);

    // Vet sang
    ctx.fillStyle = css('--scan-line');
    ctx.fillRect(x + span - 2, GEO.aisle.y + 2, 2, GEO.aisle.h - 4);

    ctx.restore();
  }

  /** Hex -> rgba(hex, alpha). */
  function hexA(hex, a) {
    if (!hex) return `rgba(56,189,248,${a})`;
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }

  /* =====================================================================
   *  VONG LAP
   * ---------------------------------------------------------------------
   *  Dung requestAnimationFrame (mua 60fps, dung cua trinh duyet) + 1
   *  fallback interval. Fallback la BAT BUOC trong 2 truong hop:
   *    1. Tab chuyen sang background -> rAF bi treo -> xe dung im.
   *    2. Trinh duyet headless / khong render (VD: hien thi tren TV,
   *       may chay dong) -> rAF khong bao gio chay.
   *  Fallback luôn chay (thong thuong 30fps) va tu dung khi rAF hoat dong
   *  binh thuong -> khong ton tai 2 vong lap chay song song.
   * ===================================================================== */
  let fallbackId = null;
  let lastFallback = 0;

  function tick(dt) {
    if (!Scene.ctx) return;
    Scene.vehicles.forEach((v) => v.update(dt));
    Scene.vehicles = Scene.vehicles.filter((v) => !v.dead);
    Scene.clock = (Scene.clock || 0) + dt;
    drawFrame(Scene.ctx, Scene.clock);
  }

  function loop(ts) {
    if (!Scene.running) return;
    const dt = Scene.last ? Math.min(0.05, (ts - Scene.last) / 1000) : 0.016;
    Scene.last = ts;

    tick(dt);

    // rAF dang chay binh thuong -> tat fallback de khong ve 2 lan
    if (fallbackId) { clearInterval(fallbackId); fallbackId = null; }

    Scene.raf = requestAnimationFrame(loop);
  }

  /** Vong lap fallback: chay khi rAF bi treo (tab an / headless). */
  function fallbackLoop() {
    if (!Scene.running) return;
    const now = Date.now();
    const dt = lastFallback ? Math.min(0.06, (now - lastFallback) / 1000) : 0.016;
    lastFallback = now;

    // Chi ve khi rAF khong chay (cau hinh cu: Scene.last khong doi)
    const rafStalled = !Scene.last || (now - Scene.last) > 400;
    if (rafStalled) tick(dt);

    fallbackId = setTimeout(fallbackLoop, 33);
  }

  function start() {
    if (Scene.running) return;
    Scene.running = true;
    Scene.last = 0;
    lastFallback = 0;
    Scene.raf = requestAnimationFrame(loop);
    // Bat fallback ngay -> no tu tat khi rAF bat dau chay lai
    if (!fallbackId) fallbackId = setTimeout(fallbackLoop, 400);
  }

  function stop() {
    Scene.running = false;
    if (Scene.raf) cancelAnimationFrame(Scene.raf);
    if (fallbackId) { clearTimeout(fallbackId); fallbackId = null; }
  }

  /* =====================================================================
   *  TUONG TACH (INTERACTION)
   * ===================================================================== */
  function canvasPos(evt) {
    const r = Scene.canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - r.left) / r.width) * W,
      y: ((evt.clientY - r.top) / r.height) * H
    };
  }

  function onCanvasHover(evt) {
    const p = canvasPos(evt);
    let hit = null;
    GEO.slots.forEach((s) => {
      if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) hit = s;
    });
    Scene.hover = hit;
    Scene.canvas.style.cursor = hit ? 'pointer' : 'default';
    if (hit) {
      const info = Scene.slots[hit.id] || {};
      const st = slotState(info, Scene.my);
      Scene.canvas.title = `${hit.id} — ${st.label}${info.currentUser ? ' · ' + info.currentUser : ''}${info.reservedBy ? ' · đặt bởi ' + info.reservedBy : ''}`;
    } else {
      Scene.canvas.title = '';
    }
  }

  /** Click vao o do -> bam nut "Vao"/"Ra" tuong ung. */
  function onCanvasClick(evt) {
    const p = canvasPos(evt);
    const s = GEO.slots.find((sl) =>
      p.x >= sl.x && p.x <= sl.x + sl.w && p.y >= sl.y && p.y <= sl.y + sl.h);
    if (!s) return;
    const info = Scene.slots[s.id] || {};
    if (info.occupied) {
      if (typeof window.exitSlot === 'function') window.exitSlot(s.id);
    } else if (typeof window.enterSlot === 'function') {
      window.enterSlot(s.id);
    }
  }

  /* =====================================================================
   *  API TU SERVER - suy ra van chuyen tu DU LIEU THAT
   * ===================================================================== */
  const CAR_COLORS = [
    ['#38BDF8', '#0EA5E9'], ['#34D399', '#059669'], ['#FBBF24', '#D97706'],
    ['#FB7185', '#E11D48'], ['#818CF8', '#6366F1'], ['#22D3EE', '#0891B2'],
    ['#F472B6', '#DB2777'], ['#A3E635', '#65A30D']
  ];
  let colorIdx = 0;
  function nextColor() {
    const c = CAR_COLORS[colorIdx % CAR_COLORS.length];
    colorIdx++;
    return c;
  }

  /**
   * Cap nhat trang thai o do (tu /api/status).
   * @param {object} slots  { P1: {occupied, reservedBy, currentUser}, ... }
   */
  function setSlots(slots) {
    Scene.slots = slots || {};
  }

  function setGate(g) { Scene.gate = g || 'CLOSED'; }

  function setMy(my) { Scene.my = my || 'SV01'; }

  /**
   * Tiep nhan su kien tu backend (booking / receipt) -> tao xe chay.
   * @param {'enter'|'exit'} kind
   * @param {string} slotId
   * @param {string} user
   */
  function pushVehicle(kind, slotId, user) {
    if (!slotById[slotId]) return;
    const path = buildPath(kind, slotId);
    if (!path.length) return;
    const [c1, c2] = nextColor();
    const v = new Vehicle(path, {
      color: c1, color2: c2, user, slot: slotId, kind,
      speed: kind === 'exit' ? 88 : 74
    });
    Scene.vehicles.push(v);
    if (Scene.vehicles.length > 8) Scene.vehicles.shift();
    start();
  }

  /**
   * Doc su kien tu /api/bookings (chua xu ly) va /api/receipts.
   * Chi tao xe khi thay su kien MOI -> khong phai lai moi lan poll.
   */
  async function syncEvents(apiBase) {
    try {
      const boot = Scene.bootAt;

      // Goc 2 request (khong phai 2 lan tuan) -> ton tai request cho backend
      const [bkRes, rcRes] = await Promise.all([
        fetch(apiBase + '/api/bookings?limit=40'),
        fetch(apiBase + '/api/receipts?limit=40')
      ]);
      if (!bkRes.ok || !rcRes.ok) return;   // rate limit / loi -> thu lai vong sau
      const bk = await bkRes.json();
      const rc = await rcRes.json();
      if (!Array.isArray(bk) || !Array.isArray(rc)) return;

      // --- Vao o do: booking co state ENTERED / action 'entered' ---
      bk.forEach((b) => {
        const ts = Number(b.ts || 0);
        if (ts && ts < boot) return;              // su kien cu -> bo qua
        const key = 'b:' + ts + ':' + (b.slot || '') + ':' + (b.user || '');
        if (Scene.seenEvents.has(key)) return;
        Scene.seenEvents.add(key);

        const st = String(b.state || b.action || '').toLowerCase();
        if (st === 'entered' || st === 'enter' || st === 'occup') {
          pushVehicle('enter', b.slot, b.user);
        }
      });

      // --- Ra o do: receipt ---
      rc.forEach((r) => {
        const ts = Number(r.ts || 0);
        if (ts && ts < boot) return;              // su kien cu -> bo qua
        const key = 'r:' + ts + ':' + (r.slot || '') + ':' + (r.user || '');
        if (Scene.seenEvents.has(key)) return;
        Scene.seenEvents.add(key);
        pushVehicle('exit', r.slot, r.user);
      });

      // Giu gioi han bo nho
      if (Scene.seenEvents.size > 400) {
        const arr = Array.from(Scene.seenEvents);
        Scene.seenEvents = new Set(arr.slice(-200));
      }
    } catch (e) { /* backend chua san -> bo qua, vong poll sau se thu lai */ }
  }

  /* =====================================================================
   *  EXPORT
   * ===================================================================== */
  window.Twin = {
    init, start, stop, draw,
    setSlots, setGate, setMy,
    pushVehicle, syncEvents,
    GEO, buildPath,
    /** Callback khi xe dung o do: (slotId, user) -> dashboard tu tai du lieu. */
    onArrive(fn) { Scene.onVehicleArrive = fn; },
    get vehicles() { return Scene.vehicles.length; },
    /** Debug/inspection: vi tri + trang thai hien tai cua cac xe. */
    inspect() {
      return {
        running: Scene.running,
        last: Scene.last,
        dpr: Scene.dpr,
        ctxOk: !!Scene.ctx,
        cars: Scene.vehicles.map((v) => ({
          slot: v.slot, kind: v.kind, user: v.user,
          x: Math.round(v.x), y: Math.round(v.y),
          seg: v.seg, t: +v.t.toFixed(2), done: v.done, parked: v.parked,
          opacity: +v.opacity.toFixed(2)
        }))
      };
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
