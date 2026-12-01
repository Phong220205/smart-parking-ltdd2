// ============================================================================
//  THEME - Chu de giao dien (Dark / Light) cho App React Native
//  ---------------------------------------------------------------------------
//  Tach rieng de App.js va component chi dung qua hook useTheme().
//  Lua chon cua nguoi dung duoc luu vao AsyncStorage -> mo App lai van
//  giu nguyen chu de da chon (offline-first, khong phai tai lai tu server).
//
//  React Native KHONG ho tro CSS variables, nen moi mau deu la hex cu the
//  trong 2 bang mau DARK / LIGHT. Component dung:
//      const t = useTheme();
//      <View style={{ backgroundColor: t.surface }} />
//  va goi useStyles(t) de tao StyleSheet theo chu de hien tai.
// ============================================================================

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { useColorScheme, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'parking_theme_v1';

// ---------------------------------------------------------------------------
//  BANG MAU
// ---------------------------------------------------------------------------
//  [DESIGN SYSTEM] Dong bo voi web (backend/public/theme.js):
//    - Nen toi hon mot chu -> cam giac "trung tam dieu hanh ban dem"
//    - Mau nhan xanh lam ngoc (cyan) -> cong nghe, khong neon
//    - Mau trang thai: xanh (free) / do (occupied) / vang (mine) / tim (reserved)
// ---------------------------------------------------------------------------
export const DARK = {
  mode: 'dark',
  // nen
  bg: '#060910',
  bgElev: '#0F1622',
  surface: '#0F1622',
  surface2: '#161F2E',
  surface3: '#1E293B',
  border: '#22304A',
  borderSoft: 'rgba(148,176,220,0.10)',
  borderStrong: 'rgba(148,176,220,0.20)',
  // chu
  text: '#EAF1FB',
  textDim: '#94A6C2',
  textFaint: '#5E708C',
  textOnAccent: '#04121F',
  // mau chu de
  accent: '#38BDF8',
  accent2: '#818CF8',
  accent3: '#22D3EE',
  accentSoft: 'rgba(56,189,248,0.12)',
  accentBorder: 'rgba(56,189,248,0.38)',
  headerBg: '#0A0F1A',
  headerBorder: 'rgba(148,176,220,0.10)',
  // trang thai
  ok: '#34D399',
  okSoft: 'rgba(52,211,153,0.13)',
  warn: '#FBBF24',
  warnSoft: 'rgba(251,191,36,0.13)',
  danger: '#FB7185',
  dangerSoft: 'rgba(251,113,133,0.13)',
  info: '#60A5FA',
  infoSoft: 'rgba(96,165,250,0.13)',
  // o do
  slotFree: '#10B981',
  slotOccupied: '#F43F5E',
  slotMine: '#F59E0B',
  slotReserved: '#8B5CF6',
  // phu
  barTrack: 'rgba(148,176,220,0.10)',
  shadow: '#000000',
  shadowOpacity: 0.45,
  inputBg: '#0A0F1A',
  divider: 'rgba(148,176,220,0.10)',
  scrim: 'rgba(4,8,16,0.62)',
};

export const LIGHT = {
  mode: 'light',
  bg: '#F1F5FB',
  bgElev: '#FFFFFF',
  surface: '#FFFFFF',
  surface2: '#F5F8FD',
  surface3: '#E9EFF9',
  border: '#DAE3F0',
  borderSoft: 'rgba(15,23,42,0.07)',
  borderStrong: 'rgba(15,23,42,0.14)',
  text: '#0B1220',
  textDim: '#4B5C77',
  textFaint: '#8394AC',
  textOnAccent: '#FFFFFF',
  accent: '#2563EB',
  accent2: '#6D28D9',
  accent3: '#0891B2',
  accentSoft: 'rgba(37,99,235,0.08)',
  accentBorder: 'rgba(37,99,235,0.28)',
  headerBg: '#FFFFFF',
  headerBorder: 'rgba(15,23,42,0.07)',
  ok: '#059669',
  okSoft: 'rgba(5,150,105,0.10)',
  warn: '#B45309',
  warnSoft: 'rgba(180,83,9,0.10)',
  danger: '#E11D48',
  dangerSoft: 'rgba(225,29,72,0.10)',
  info: '#2563EB',
  infoSoft: 'rgba(37,99,235,0.09)',
  slotFree: '#10B981',
  slotOccupied: '#E11D48',
  slotMine: '#D97706',
  slotReserved: '#7C3AED',
  barTrack: 'rgba(15,23,42,0.08)',
  shadow: '#0F172A',
  shadowOpacity: 0.09,
  inputBg: '#FFFFFF',
  divider: 'rgba(15,23,42,0.07)',
  scrim: 'rgba(15,23,42,0.35)',
};

const ThemeCtx = createContext({
  t: DARK,
  mode: 'dark',
  isDark: true,
  toggle: () => {},
  setMode: () => {},
  ready: false,
});

export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState(system === 'light' ? 'light' : 'dark');
  const [ready, setReady] = useState(false);

  // Doc lua chon da luu (neu co) -> dung no thay vi mau he thong.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(KEY);
        if (alive && (saved === 'dark' || saved === 'light')) setModeState(saved);
      } catch { /* bo qua -> dung mau he thong */ }
      if (alive) setReady(true);
    })();
    return () => { alive = false; };
  }, []);

  const setMode = useCallback((m) => {
    const next = m === 'light' ? 'light' : 'dark';
    setModeState(next);
    AsyncStorage.setItem(KEY, next).catch(() => {});
  }, []);

  const toggle = useCallback(() => {
    setModeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      AsyncStorage.setItem(KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(() => {
    const t = mode === 'light' ? LIGHT : DARK;
    return { t, mode, isDark: mode === 'dark', toggle, setMode, ready };
  }, [mode, toggle, setMode, ready]);

  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

/** Hook lay chu de hien tai. */
export function useTheme() {
  return useContext(ThemeCtx);
}

/**
 * Tao StyleSheet theo chu de. Dung nhu:
 *   const s = useMemo(() => makeStyles(t), [t]);
 */
export function makeStyles(t) {
  return StyleSheetLike({
    root: { flex: 1, backgroundColor: t.bg },

    // ---- Header ----
    header: {
      paddingTop: 44,
      paddingHorizontal: 16,
      paddingBottom: 12,
      backgroundColor: t.headerBg,
      borderBottomWidth: 1,
      borderBottomColor: t.headerBorder,
    },
    headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    // [DESIGN] Logo bo goc vong + gradient accent -> nhan dang "command center"
    brandMark: {
      width: 40, height: 40, borderRadius: 13,
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: t.accent,
      shadowColor: t.accent, shadowOpacity: 0.45, shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 }, elevation: 5,
    },
    brandTxt: { color: t.textOnAccent, fontSize: 19, fontWeight: '900' },
    hTitle: { color: t.text, fontSize: 17.5, fontWeight: '800', letterSpacing: 0.6, flex: 1 },
    hSub: { color: t.textFaint, fontSize: 10.5, marginTop: 2, letterSpacing: 0.3 },
    themeBtn: {
      width: 38, height: 38, borderRadius: 12,
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: t.surface2, borderWidth: 1, borderColor: t.border,
    },
    themeBtnTxt: { fontSize: 17 },
    hBadges: { flexDirection: 'row', alignItems: 'center', marginTop: 11, flexWrap: 'wrap' },
    badge: {
      color: t.textOnAccent, paddingHorizontal: 10, paddingVertical: 4,
      borderRadius: 999, fontSize: 10.5, fontWeight: '800', marginRight: 6,
      letterSpacing: 0.3, overflow: 'hidden',
    },
    badgeGhost: {
      color: t.textDim, paddingHorizontal: 9, paddingVertical: 4,
      borderRadius: 999, fontSize: 10.5, fontWeight: '700', marginRight: 6,
      backgroundColor: t.surface2, borderWidth: 1, borderColor: t.border, overflow: 'hidden',
    },

    // ---- Tab bar ----
    tabBar: {
      flexDirection: 'row',
      backgroundColor: t.bgElev,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
      paddingHorizontal: 8,
      paddingTop: 8,
    },
    tabBtn: {
      flex: 1, paddingVertical: 10, alignItems: 'center',
      borderRadius: 12, marginHorizontal: 3, marginBottom: 8,
    },
    tabBtnAct: { backgroundColor: t.accentSoft, borderWidth: 1, borderColor: t.accentBorder },
    tabIco: { fontSize: 15, marginBottom: 3 },
    tabTxt: { fontSize: 11, color: t.textDim, fontWeight: '700' },
    tabTxtAct: { color: t.accent, fontWeight: '800' },

    // ---- Body ----
    body: { flex: 1, paddingHorizontal: 14, paddingTop: 12 },

    // ---- Luoi o do ----
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
    // [DESIGN] O do duoc nang len thanh "chip" glass co vien sang -> co cham rieng so voi card
    slot: {
      width: '31.8%', marginHorizontal: '1.1%', marginBottom: 9,
      borderRadius: 16, paddingVertical: 12, paddingHorizontal: 8, minHeight: 86,
      alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: t.borderSoft,
      backgroundColor: t.surface,
      shadowColor: t.shadow, shadowOpacity: t.shadowOpacity * 0.7, shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 }, elevation: 2,
    },
    slotPending: { opacity: 0.45 },
    slotId: { fontSize: 19, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
    slotSt: { color: 'rgba(255,255,255,0.92)', fontWeight: '700', fontSize: 10, marginTop: 2 },
    slotU: { color: 'rgba(255,255,255,0.85)', fontSize: 9.5, marginTop: 1 },
    // Vien sang trang tren moi o do (chi con o da thuc su)
    slotGlow: {
      position: 'absolute', top: 0, left: 8, right: 8, height: 3,
      borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.55)',
    },

    // ---- Card ----
    card: {
      backgroundColor: t.surface, borderRadius: 18, padding: 16, marginTop: 12,
      borderWidth: 1, borderColor: t.borderSoft,
      shadowColor: t.shadow, shadowOpacity: t.shadowOpacity, shadowRadius: 14,
      shadowOffset: { width: 0, height: 5 }, elevation: 4,
    },
    // [DESIGN] Tieu de card co "vien sang" ben trai -> phan cap thi giac
    cardHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    cardAccent: {
      width: 3, height: 15, borderRadius: 2, marginRight: 9,
      backgroundColor: t.accent,
    },
    rowTitle: { fontSize: 14.5, fontWeight: '800', color: t.text, flex: 1 },
    rowSub: { fontSize: 11.5, color: t.textFaint, marginTop: 3, lineHeight: 16 },

    // ---- Buttons ----
    row: { flexDirection: 'row', justifyContent: 'space-between' },
    btn: {
      flex: 1, backgroundColor: t.accent, paddingVertical: 13, borderRadius: 13,
      marginHorizontal: 4, alignItems: 'center', justifyContent: 'center',
      shadowColor: t.accent, shadowOpacity: 0.28, shadowRadius: 9,
      shadowOffset: { width: 0, height: 3 }, elevation: 3,
    },
    btnT: { color: t.textOnAccent, fontWeight: '800', fontSize: 13 },
    btnGhost: {
      flex: 1, backgroundColor: t.surface2, paddingVertical: 13, borderRadius: 13,
      marginHorizontal: 4, alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: t.border,
    },
    btnGhostT: { color: t.text, fontWeight: '800', fontSize: 13 },
    btnSm: {
      paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10,
      backgroundColor: t.surface3, marginRight: 6, marginTop: 6,
      borderWidth: 1, borderColor: t.borderSoft,
    },
    btnSmT: { color: t.text, fontWeight: '700', fontSize: 11 },

    // ---- Inputs ----
    lbl: {
      fontSize: 10.5, color: t.textDim, marginTop: 12, marginBottom: 6,
      fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase',
    },
    inp: {
      borderWidth: 1, borderColor: t.border, borderRadius: 13, paddingHorizontal: 14,
      paddingVertical: 12, backgroundColor: t.inputBg, fontSize: 14, color: t.text,
    },

    // ---- Misc text ----
    note: { fontSize: 11.5, color: t.textFaint, marginVertical: 8, lineHeight: 17 },
    h2: { fontWeight: '800', marginTop: 18, marginBottom: 8, fontSize: 14.5, color: t.text },
    linkBtn: { marginTop: 10, paddingVertical: 6 },
    linkTxt: { color: t.accent, fontWeight: '800', fontSize: 12.5 },
    log: {
      fontSize: 11, color: t.textDim, marginBottom: 3, fontFamily: 'monospace',
      backgroundColor: t.surface2, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8,
    },
    center: { alignItems: 'center', paddingVertical: 40 },

    // ---- KPI ----
    kpiRow: { flexDirection: 'row', marginTop: 8, marginHorizontal: -4 },
    kpi: {
      flex: 1, backgroundColor: t.surface, borderRadius: 14, padding: 13, marginHorizontal: 4,
      alignItems: 'center', borderWidth: 1, borderColor: t.borderSoft, marginTop: 8,
      shadowColor: t.shadow, shadowOpacity: t.shadowOpacity, shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 }, elevation: 2,
    },
    kpiV: { fontSize: 18, fontWeight: '800', color: t.accent },
    kpiL: { fontSize: 10.5, color: t.textFaint, marginTop: 3, textAlign: 'center' },

    // ---- List item ----
    rowItem: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      backgroundColor: t.surface, borderRadius: 13, padding: 13, marginBottom: 8,
      borderWidth: 1, borderColor: t.borderSoft,
    },
    rowVal: { fontSize: 15, fontWeight: '800', color: t.ok },

    // ---- Tag ----
    tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, fontSize: 10.5, fontWeight: '800' },
    tagOk: { backgroundColor: t.okSoft, color: t.ok },
    tagNo: { backgroundColor: t.dangerSoft, color: t.danger },

    // ---- Bar chart ----
    barRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 9 },
    barLbl: { width: 56, fontSize: 11, color: t.textDim, fontWeight: '700' },
    barTrack: { flex: 1, height: 14, backgroundColor: t.barTrack, borderRadius: 7, overflow: 'hidden' },
    barFill: { height: 14, borderRadius: 7 },
    barVal: { width: 72, textAlign: 'right', fontSize: 11, color: t.textDim, fontWeight: '700' },
    hourRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
    hourLbl: { width: 32, fontSize: 10, color: t.textFaint, fontWeight: '700' },

    // ---- Mini segmented ----
    tabsMini: { flexDirection: 'row', marginTop: 8, backgroundColor: t.surface2, borderRadius: 11, padding: 3 },
    miniBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 9 },
    miniBtnAct: { backgroundColor: t.accent },
    miniTxt: { fontWeight: '800', color: t.textDim, fontSize: 12 },
    miniTxtAct: { color: '#fff' },

    msg: { marginTop: 10, fontSize: 12.5, fontWeight: '700' },

    // ---- Chart container ----
    // [DESIGN] Container co chieu cao co dinh de khong bi "nhay" khi Chart render
    chartBox: {
      height: 168, borderRadius: 16, marginTop: 12, overflow: 'hidden',
      backgroundColor: t.surface2, borderWidth: 1, borderColor: t.borderSoft,
    },
    chartBoxLg: { height: 210 },

    // ---- Status chip ----
    chip: {
      flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9,
      paddingVertical: 4, borderRadius: 999, marginRight: 6, marginTop: 5,
      backgroundColor: t.surface3, borderWidth: 1, borderColor: t.borderSoft,
    },
    chipDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    chipTxt: { fontSize: 10.5, fontWeight: '700', color: t.textDim },

    // ---- Empty state ----
    empty: { alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24 },
    emptyIcon: {
      width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
      backgroundColor: t.surface2, borderWidth: 1, borderColor: t.borderSoft, marginBottom: 14,
    },
    emptyIconTxt: { fontSize: 26 },
    emptyTitle: { fontSize: 14.5, fontWeight: '800', color: t.text, marginBottom: 5 },
    emptyDesc: { fontSize: 12, color: t.textFaint, textAlign: 'center', lineHeight: 18 },

    // ---- Section divider / eyebrow ----
    eyebrow: {
      fontSize: 10, color: t.textFaint, fontWeight: '800', letterSpacing: 1.2,
      textTransform: 'uppercase', marginTop: 16, marginBottom: 8,
    },
    divider: { height: 1, backgroundColor: t.divider, marginVertical: 12 },
  });
}

// StyleSheet.create giong StyleSheet.create cua react-native nhung de file
// nay khong can import StyleSheet (dung cho ca web).
function StyleSheetLike(obj) {
  return StyleSheet.create(obj);
}

/** Hook tien: useMemo + makeStyles theo chu de. */
export function useStyles(t) {
  return useMemo(() => makeStyles(t), [t]);
}
