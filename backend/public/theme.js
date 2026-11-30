/* ==========================================================================
   THEME.JS - Chu de giao dien Dashboard Web (Dark / Light)
   --------------------------------------------------------------------------
   Classich script (khong dung ES module) de load truc tiep bang <script src>.
   Toan bo mau duoc tach ra o day va gan vao CSS variable tren <html>,
   nen doi chu de = doi gia tri bien -> khong can viet lai CSS.

   Lua chon duoc luu vao localStorage -> mo lai trinh duyet van giu chu de.
   ========================================================================== */
(function () {
  'use strict';

  var THEMES = {
    dark: {
      '--bg': '#080B12',
      '--bg-2': '#0D1220',
      '--surface': '#121A28',
      '--surface-2': '#1A2434',
      '--surface-3': '#223047',
      '--border': '#25324A',
      '--border-soft': 'rgba(255,255,255,0.07)',
      '--text': '#E8EFF9',
      '--text-dim': '#93A4BC',
      '--text-faint': '#64748B',
      '--accent': '#38BDF8',
      '--accent-2': '#818CF8',
      '--accent-soft': 'rgba(56,189,248,0.13)',
      '--accent-border': 'rgba(56,189,248,0.40)',
      '--on-accent': '#04121F',
      '--ok': '#34D399',
      '--ok-soft': 'rgba(52,211,153,0.14)',
      '--warn': '#FBBF24',
      '--warn-soft': 'rgba(251,191,36,0.14)',
      '--danger': '#FB7185',
      '--danger-soft': 'rgba(251,113,133,0.14)',
      '--info': '#60A5FA',
      '--shadow': 'rgba(0,0,0,0.45)',
      '--grid-line': 'rgba(255,255,255,0.055)',
      '--chart-grid': 'rgba(255,255,255,0.08)',
      '--chart-tick': '#8FA0B8',
      '--slot-free': '#10B981',
      '--slot-occupied': '#F43F5E',
      '--slot-mine': '#F59E0B',
      '--slot-reserved': '#8B5CF6'
    },
    light: {
      '--bg': '#EEF2F8',
      '--bg-2': '#F7F9FD',
      '--surface': '#FFFFFF',
      '--surface-2': '#F4F7FC',
      '--surface-3': '#E7EEF8',
      '--border': '#DBE3EF',
      '--border-soft': 'rgba(15,23,42,0.08)',
      '--text': '#0F172A',
      '--text-dim': '#546378',
      '--text-faint': '#8A99AF',
      '--accent': '#2563EB',
      '--accent-2': '#7C3AED',
      '--accent-soft': 'rgba(37,99,235,0.09)',
      '--accent-border': 'rgba(37,99,235,0.30)',
      '--on-accent': '#FFFFFF',
      '--ok': '#059669',
      '--ok-soft': 'rgba(5,150,105,0.11)',
      '--warn': '#B45309',
      '--warn-soft': 'rgba(180,83,9,0.11)',
      '--danger': '#E11D48',
      '--danger-soft': 'rgba(225,29,72,0.11)',
      '--info': '#2563EB',
      '--shadow': 'rgba(15,23,42,0.10)',
      '--grid-line': 'rgba(15,23,42,0.06)',
      '--chart-grid': 'rgba(15,23,42,0.10)',
      '--chart-tick': '#64748B',
      '--slot-free': '#10B981',
      '--slot-occupied': '#E11D48',
      '--slot-mine': '#F59E0B',
      '--slot-reserved': '#7C3AED'
    }
  };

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

  // Export ra window de index.html dung duoc.
  window.THEMES = THEMES;
  window.loadThemeMode = loadThemeMode;
  window.applyTheme = applyTheme;
  window.toggleTheme = toggleTheme;
})();
