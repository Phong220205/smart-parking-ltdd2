/* ==========================================================================
   THEME.JS - DESIGN SYSTEM / CHU DE GIAO DIEN (Dark / Light)
   --------------------------------------------------------------------------
   Classic script (khong dung ES module) de load truc tiep bang <script src>.

   Toan bo mau duoc tach ra o day va gan vao CSS variable tren <html>,
   nen doi chu de = doi gia tri bien -> khong can viet lai CSS.

   Lua chon duoc luu vao localStorage -> mo lai trinh duyet van giu chu de.

   [DESIGN SYSTEM] Cac token duoc chuan hoa theo thu tu:
     - Surface   : nen nen tang / card / hover / active
     - Ink       : chu chinh / phu / mo
     - Accent    : mau nhan + bien theo trang thai
     - Radius    : 4 cap bo goc
     - Shadow    : 3 cap do sau
     - Motion    : thoi luong chuan hoa cho tat ca animation
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------------
   * MOTION TOKENS - thoi luong chuan hoa dung chung cho ca UI.
   * Moi hieu ung phai coi "mot nhip" -> giao dien co cam giac dong bo.
   * ------------------------------------------------------------------- */
  var MOTION = {
    '--dur-instant': '90ms',
    '--dur-fast': '160ms',
    '--dur-base': '260ms',
    '--dur-slow': '420ms',
    '--dur-slower': '700ms',
    '--ease-out': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ease-in-out': 'cubic-bezier(0.65, 0, 0.35, 1)',
    '--ease-spring': 'cubic-bezier(0.34, 1.56, 0.64, 1)'
  };

  /* ---------------------------------------------------------------------
   * DARK THEME - "Trung tam dieu hanh Smart City ban dem"
   *   Nen toi hon mot chút, mau nhan xanh lam ngoc (cyan) de co cam giac
   *   cong nghe, khong neon.
   * ------------------------------------------------------------------- */
  var DARK = {
    '--bg': '#060910',
    '--bg-2': '#0A0F1A',
    '--surface': '#0F1622',
    '--surface-2': '#161F2E',
    '--surface-3': '#1E293B',
    '--surface-glass': 'rgba(18, 27, 42, 0.72)',

    '--border': '#22304A',
    '--border-soft': 'rgba(148, 176, 220, 0.10)',
    '--border-strong': 'rgba(148, 176, 220, 0.20)',

    '--text': '#EAF1FB',
    '--text-dim': '#94A6C2',
    '--text-faint': '#5E708C',

    '--accent': '#38BDF8',
    '--accent-2': '#818CF8',
    '--accent-3': '#22D3EE',
    '--accent-soft': 'rgba(56, 189, 248, 0.12)',
    '--accent-border': 'rgba(56, 189, 248, 0.38)',
    '--accent-glow': 'rgba(56, 189, 248, 0.28)',
    '--on-accent': '#04121F',

    '--ok': '#34D399',
    '--ok-soft': 'rgba(52, 211, 153, 0.13)',
    '--warn': '#FBBF24',
    '--warn-soft': 'rgba(251, 191, 36, 0.13)',
    '--danger': '#FB7185',
    '--danger-soft': 'rgba(251, 113, 133, 0.13)',
    '--info': '#60A5FA',
    '--info-soft': 'rgba(96, 165, 250, 0.13)',

    '--shadow': 'rgba(0, 0, 0, 0.50)',
    '--shadow-soft': 'rgba(0, 0, 0, 0.28)',
    '--shadow-lg': 'rgba(0, 0, 0, 0.62)',
    '--ring': 'rgba(56, 189, 248, 0.55)',

    '--grid-line': 'rgba(148, 176, 220, 0.055)',
    '--chart-grid': 'rgba(148, 176, 220, 0.09)',
    '--chart-tick': '#8FA0B8',

    '--slot-free': '#10B981',
    '--slot-occupied': '#F43F5E',
    '--slot-mine': '#F59E0B',
    '--slot-reserved': '#8B5CF6',

    /* Digital Twin: mau xe + duong + san */
    '--car-body': '#38BDF8',
    '--car-body-2': '#0EA5E9',
    '--car-glass': '#0B1220',
    '--car-light': '#FDE68A',
    '--car-shadow': 'rgba(0, 0, 0, 0.45)',
    '--asphalt': '#0A0F1A',
    '--asphalt-line': 'rgba(148, 176, 220, 0.22)',
    '--scan-line': 'rgba(56, 189, 248, 0.55)'
  };

  /* ---------------------------------------------------------------------
   * LIGHT THEME - "Trung quan ly sang, phong cach Apple/Stripe"
   *   Nen xam xanh nhat, mat khuong kiem sang, tuong phan du tu khi dua
   *   ra ngoai troi (trinh bay tren may / may chieu).
   * ------------------------------------------------------------------- */
  var LIGHT = {
    '--bg': '#F1F5FB',
    '--bg-2': '#E7EDF7',
    '--surface': '#FFFFFF',
    '--surface-2': '#F5F8FD',
    '--surface-3': '#E9EFF9',
    '--surface-glass': 'rgba(255, 255, 255, 0.78)',

    '--border': '#DAE3F0',
    '--border-soft': 'rgba(15, 23, 42, 0.07)',
    '--border-strong': 'rgba(15, 23, 42, 0.14)',

    '--text': '#0B1220',
    '--text-dim': '#4B5C77',
    '--text-faint': '#8394AC',

    '--accent': '#2563EB',
    '--accent-2': '#6D28D9',
    '--accent-3': '#0891B2',
    '--accent-soft': 'rgba(37, 99, 235, 0.08)',
    '--accent-border': 'rgba(37, 99, 235, 0.28)',
    '--accent-glow': 'rgba(37, 99, 235, 0.20)',
    '--on-accent': '#FFFFFF',

    '--ok': '#059669',
    '--ok-soft': 'rgba(5, 150, 105, 0.10)',
    '--warn': '#B45309',
    '--warn-soft': 'rgba(180, 83, 9, 0.10)',
    '--danger': '#E11D48',
    '--danger-soft': 'rgba(225, 29, 72, 0.10)',
    '--info': '#2563EB',
    '--info-soft': 'rgba(37, 99, 235, 0.09)',

    '--shadow': 'rgba(15, 23, 42, 0.10)',
    '--shadow-soft': 'rgba(15, 23, 42, 0.05)',
    '--shadow-lg': 'rgba(15, 23, 42, 0.16)',
    '--ring': 'rgba(37, 99, 235, 0.45)',

    '--grid-line': 'rgba(15, 23, 42, 0.055)',
    '--chart-grid': 'rgba(15, 23, 42, 0.09)',
    '--chart-tick': '#64748B',

    '--slot-free': '#10B981',
    '--slot-occupied': '#E11D48',
    '--slot-mine': '#D97706',
    '--slot-reserved': '#7C3AED',

    '--car-body': '#2563EB',
    '--car-body-2': '#1D4ED8',
    '--car-glass': '#0F172A',
    '--car-light': '#FEF3C7',
    '--car-shadow': 'rgba(15, 23, 42, 0.22)',
    '--asphalt': '#CBD5E1',
    '--asphalt-line': 'rgba(71, 85, 105, 0.42)',
    '--scan-line': 'rgba(37, 99, 235, 0.45)'
  };

  var THEMES = { dark: DARK, light: LIGHT };
  var KEY = 'parking_dash_theme';

  /** Doc chu de da luu (mac dinh: theo prefers-color-scheme). */
  function loadThemeMode() {
    try {
      var saved = localStorage.getItem(KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) { /* private mode -> dung mac dinh */ }
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches)
      ? 'light' : 'dark';
  }

  /** Luu chu de va gan CSS variable vao <html>. */
  function applyTheme(mode) {
    var vars = THEMES[mode] || THEMES.dark;
    var root = document.documentElement;
    Object.keys(MOTION).forEach(function (k) { root.style.setProperty(k, MOTION[k]); });
    Object.keys(vars).forEach(function (k) { root.style.setProperty(k, vars[k]); });
    root.setAttribute('data-theme', mode);
    try { localStorage.setItem(KEY, mode); } catch (e) { /* ignore */ }
    return mode;
  }

  /** Doi qua lai dark/light. */
  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme') || 'dark';
    return applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  window.THEMES = THEMES;
  window.MOTION = MOTION;
  window.loadThemeMode = loadThemeMode;
  window.applyTheme = applyTheme;
  window.toggleTheme = toggleTheme;
})();
