/* ==========================================================================
   MAP.JS - Ve so do bai do xe 2D (top-down) tren Canvas
   --------------------------------------------------------------------------
   YEU CAU:
     - Duong giao thong ben ngoai + cong vao / cong ra + thanh chan (barrier).
     - Duong noi bo (aisle) + 6 o do P1..P6 co so + vach ke duong + mui ten.
     - Khu vuc quay dau (turning area) o ben phai.
     - Trang thai o do lay tu Backend realtime va doi mau ngay.
   KY THUAT:
     - Canvas 2D thuan, khong thu vien ngoai -> nhanh, nhe, chay duoc offline.
     - Ve lai khi co du lieu moi (drawMap) va khi doi theme.
   ========================================================================== */
(function () {
  'use strict';

  const W = 900, H = 460;
  // ------------------------------------------------------------------------
  //  HINH HOC BAI XE (toa do pixel trong canvas 900 x 460)
  //
  //        +--------------------------------------------------+
  //        |   P1        P2        P3        |  khu quay dau  |
  //        |  [____]   [____]   [____]     |                |
  //        |  --------------------------  |                |   <- duong noi bo
  //        |  [____]   [____]   [____]     |                |
  //        |   P4        P5        P6        |                |
  //        +--------------------------------------------------+
  //          |                                            |
  //        CONG VAO                                   CONG RA
  //        +------------------------------------------------+
  //                    DUONG BEN NGOAI
  // ------------------------------------------------------------------------
  const GEO = {
    lot:   { x: 24,  y: 20,  w: 852, h: 360 },   // vung bai (20..380)
    road:  { x: 24,  y: 392, w: 852, h: 56  },   // duong ben ngoai (392..448)
    aisle: { x: 56,  y: 168, w: 788, h: 74  },   // duong noi bo (168..242)

    // 6 o do: 2 hang x 3 cot, giu canh phai de lai duong cho cong
    slots: [
      { id: 'P1', x: 170, y: 38,  w: 160, h: 112, face: 'down' },
      { id: 'P2', x: 350, y: 38,  w: 160, h: 112, face: 'down' },
      { id: 'P3', x: 530, y: 38,  w: 160, h: 112, face: 'down' },
      { id: 'P4', x: 170, y: 260, w: 160, h: 112, face: 'up'   },
      { id: 'P5', x: 350, y: 260, w: 160, h: 112, face: 'up'   },
      { id: 'P6', x: 530, y: 260, w: 160, h: 112, face: 'up'   },
    ],

    // Cong vao / cong ra (nam trong hai hanh lang trong o cua bai)
    gates: [
      { id: 'IN',  x: 96,  label: 'CỔNG VÀO' },
      { id: 'OUT', x: 804, label: 'CỔNG RA'  },
    ],

    // Khu vuc quay dau (gom o goc tren phai, khong de xuat)
    turn: { x: 712, y: 38, w: 144, h: 112 },
  };

  const GATE_W = 72;   // be cong
  const GATE_H = 22;   // thanh chan

  // ---- Tranh / mau ------------------------------------------------------
  function css(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ---- Nen + duong ------------------------------------------------------
  function drawRoads(ctx) {
    const asphalt = css('--bg-2');
    const line = css('--grid-line');

    // nen bai
    ctx.fillStyle = css('--surface');
    roundRect(ctx, GEO.lot.x, GEO.lot.y, GEO.lot.w, GEO.lot.h, 16);
    ctx.fill();

    // duong ben ngoai
    ctx.fillStyle = asphalt;
    roundRect(ctx, GEO.road.x, GEO.road.y, GEO.road.w, GEO.road.h, 12);
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();

    // vach ke duong ben ngoai (2 lan)
    ctx.save();
    ctx.strokeStyle = css('--text-faint');
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(GEO.road.x + 16, GEO.road.y + GEO.road.h / 2);
    ctx.lineTo(GEO.road.x + GEO.road.w - 16, GEO.road.y + GEO.road.h / 2);
    ctx.stroke();
    ctx.restore();

    // duong noi bo
    ctx.fillStyle = asphalt;
    roundRect(ctx, GEO.aisle.x, GEO.aisle.y, GEO.aisle.w, GEO.aisle.h, 12);
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.stroke();

    // vach dai o do -> duong noi bo
    ctx.save();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    GEO.slots.forEach((s) => {
      const edge = s.face === 'down' ? s.y + s.h : s.y;
      ctx.beginPath();
      ctx.moveTo(s.x + 6, edge);
      ctx.lineTo(s.x + 6, GEO.aisle.y);
      ctx.moveTo(s.x + s.w - 6, edge);
      ctx.lineTo(s.x + s.w - 6, GEO.aisle.y);
      ctx.stroke();
    });
    ctx.restore();

    // khu vuc quay dau
    ctx.save();
    ctx.fillStyle = css('--surface-2');
    ctx.globalAlpha = 0.55;
    roundRect(ctx, GEO.turn.x, GEO.turn.y, GEO.turn.w, GEO.turn.h, 10);
    ctx.fill();
    ctx.setLineDash([]);
    ctx.strokeStyle = css('--border');
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = css('--text-faint');
    ctx.font = '700 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KHU QUAY ĐẦU', GEO.turn.x + GEO.turn.w / 2, GEO.turn.y + GEO.turn.h / 2 + 3);
    ctx.restore();
  }

  // ---- Mui ten chi huong ------------------------------------------------
  function arrow(ctx, x, y, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawArrows(ctx) {
    ctx.save();
    ctx.fillStyle = css('--accent');
    ctx.globalAlpha = 0.45;

    // duong ben ngoai: 2 chieu (vao -> phai, ra -> trai)
    [200, 420, 640].forEach((dx) => {
      arrow(ctx, GEO.road.x + dx, GEO.road.y + 15, 0);
      arrow(ctx, GEO.road.x + dx, GEO.road.y + GEO.road.h - 15, Math.PI);
    });

    // duong noi bo: chay sang phai
    [140, 400, 660].forEach((dx) => {
      arrow(ctx, GEO.aisle.x + dx, GEO.aisle.y + GEO.aisle.h / 2, 0);
    });

    ctx.restore();
  }

  // ---- Cong vao / cong ra + thanh chan ---------------------------------
  function drawGates(ctx) {
    const topY = GEO.aisle.y + GEO.aisle.h;   // 242
    GEO.gates.forEach((g) => {
      const gx = g.x - GATE_W / 2;

      // duong danh cong: tu duong noi bo xuong duong ben ngoai
      ctx.save();
      ctx.fillStyle = css('--bg-2');
      roundRect(ctx, gx, topY - 2, GATE_W, GEO.road.y + GEO.road.h - topY + 2, 8);
      ctx.fill();
      ctx.strokeStyle = css('--grid-line');
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // hai cot cong
      ctx.fillStyle = css('--surface-3');
      ctx.strokeStyle = css('--border');
      ctx.lineWidth = 1;
      [gx - 10, gx + GATE_W - 2].forEach((px) => {
        roundRect(ctx, px, topY - 6, 12, 20, 4);
        ctx.fill();
        ctx.stroke();
      });

      // thanh chan (barrier) + vach cam quang
      const by = topY + 26;
      ctx.fillStyle = css('--text-faint');
      roundRect(ctx, gx + 2, by, GATE_W - 4, GATE_H, 4);
      ctx.fill();
      ctx.fillStyle = css('--danger');
      for (let i = 0; i < 4; i++) ctx.fillRect(gx + 6 + i * 16, by + 2, 8, GATE_H - 4);

      // nhan cong
      ctx.fillStyle = css('--text-dim');
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(g.label, g.x, by + GATE_H + 13);
      ctx.textAlign = 'left';
    });
  }

  // ---- O do -------------------------------------------------------------
  function slotPalette(slot, my) {
    if (slot.occupied) return css('--slot-occupied');
    if (slot.reservedBy) return slot.reservedBy === my ? css('--slot-mine') : css('--slot-reserved');
    return css('--slot-free');
  }

  function drawSlots(ctx, slots, my) {
    GEO.slots.forEach((s) => {
      const info = slots[s.id] || {};
      const color = slotPalette(info, my);
      const active = info.occupied || !!info.reservedBy;

      // nen o do
      ctx.save();
      ctx.fillStyle = active ? color : css('--surface-2');
      ctx.globalAlpha = active ? 0.22 : 1;
      roundRect(ctx, s.x, s.y, s.w, s.h, 10);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = active ? color : css('--border');
      ctx.lineWidth = active ? 2 : 1;
      ctx.setLineDash(active ? [] : [6, 5]);
      roundRect(ctx, s.x, s.y, s.w, s.h, 10);
      ctx.stroke();
      ctx.restore();

      // vach trang dau o (noi dung) - noi xe dung vao
      ctx.save();
      ctx.strokeStyle = active ? color : css('--border');
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.beginPath();
      if (s.face === 'down') {
        ctx.moveTo(s.x + 10, s.y + s.h - 5);
        ctx.lineTo(s.x + s.w - 10, s.y + s.h - 5);
      } else {
        ctx.moveTo(s.x + 10, s.y + 5);
        ctx.lineTo(s.x + s.w - 10, s.y + 5);
      }
      ctx.stroke();
      ctx.restore();

      // ma o do
      const cx = s.x + s.w / 2;
      const cy = s.y + s.h / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = active ? color : css('--text-dim');
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(s.id, cx, cy - 10);

      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillStyle = active ? css('--text-dim') : css('--text-faint');
      const label = info.occupied ? 'CÓ XE'
        : info.reservedBy ? (info.reservedBy === my ? 'BẠN ĐẶT' : 'ĐÃ ĐẶT') : 'TRỐNG';
      ctx.fillText(label, cx, cy + 10);

      const who = info.reservedBy || info.currentUser || '';
      if (who) {
        ctx.font = '600 9.5px system-ui, sans-serif';
        ctx.fillStyle = css('--text-faint');
        ctx.fillText(who, cx, cy + 26);
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    });
  }

  // ---- Vien bai ---------------------------------------------------------
  function drawLotEdge(ctx) {
    ctx.save();
    ctx.strokeStyle = css('--border');
    ctx.lineWidth = 1;
    roundRect(ctx, GEO.lot.x, GEO.lot.y, GEO.lot.w, GEO.lot.h, 16);
    ctx.stroke();
    ctx.restore();
  }

  // ---- Hien thi ---------------------------------------------------------
  function drawMap(slots, my) {
    const cv = document.getElementById('map');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = css('--surface');
    ctx.fillRect(0, 0, W, H);

    drawRoads(ctx);
    drawArrows(ctx);
    drawSlots(ctx, slots || {}, my || 'SV01');
    drawGates(ctx);
    drawLotEdge(ctx);
  }

  window.drawMap = drawMap;

  document.addEventListener('DOMContentLoaded', () => drawMap({}, 'SV01'));
})();
