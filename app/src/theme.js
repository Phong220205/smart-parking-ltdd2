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
export const DARK = {
  mode: 'dark',
  // nen
  bg: '#0A0E15',
  bgElev: '#111826',
  surface: '#141C29',
  surface2: '#1B2534',
  surface3: '#223047',
  border: '#26344A',
  borderSoft: 'rgba(255,255,255,0.07)',
  // chu
  text: '#E9EFF8',
  textDim: '#93A4BC',
  textFaint: '#64748B',
  textOnAccent: '#04121F',
  // mau chu de
  accent: '#38BDF8',
  accent2: '#818CF8',
  accentSoft: 'rgba(56,189,248,0.14)',
  accentBorder: 'rgba(56,189,248,0.38)',
  headerBg: '#0D1420',
  headerBorder: '#1E2A3D',
  // trang thai
  ok: '#34D399',
  okSoft: 'rgba(52,211,153,0.15)',
  warn: '#FBBF24',
  warnSoft: 'rgba(251,191,36,0.15)',
  danger: '#FB7185',
  dangerSoft: 'rgba(251,113,133,0.15)',
  info: '#60A5FA',
  infoSoft: 'rgba(96,165,250,0.15)',
  // o do
  slotFree: '#10B981',
  slotOccupied: '#F43F5E',
  slotMine: '#F59E0B',
  slotReserved: '#8B5CF6',
  // phu
  barTrack: 'rgba(255,255,255,0.07)',
  shadow: '#000000',
  shadowOpacity: 0.4,
  inputBg: '#0F1622',
  divider: 'rgba(255,255,255,0.08)',
  scrim: 'rgba(0,0,0,0.6)',
};

export const LIGHT = {
  mode: 'light',
  bg: '#F1F5FB',
  bgElev: '#FFFFFF',
  surface: '#FFFFFF',
  surface2: '#F5F8FD',
  surface3: '#E9EFF8',
  border: '#DCE4F0',
  borderSoft: 'rgba(15,23,42,0.08)',
  text: '#0F172A',
  textDim: '#55647C',
  textFaint: '#8494AB',
  textOnAccent: '#FFFFFF',
  accent: '#2563EB',
  accent2: '#7C3AED',
  accentSoft: 'rgba(37,99,235,0.10)',
  accentBorder: 'rgba(37,99,235,0.30)',
  headerBg: '#FFFFFF',
  headerBorder: '#E4EAF3',
  ok: '#059669',
  okSoft: 'rgba(5,150,105,0.12)',
  warn: '#B45309',
  warnSoft: 'rgba(180,83,9,0.12)',
  danger: '#E11D48',
  dangerSoft: 'rgba(225,29,72,0.12)',
  info: '#2563EB',
  infoSoft: 'rgba(37,99,235,0.12)',
  slotFree: '#10B981',
  slotOccupied: '#E11D48',
  slotMine: '#F59E0B',
  slotReserved: '#7C3AED',
  barTrack: '#E4EBF5',
  shadow: '#0F172A',
  shadowOpacity: 0.08,
  inputBg: '#FFFFFF',
  divider: 'rgba(15,23,42,0.08)',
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
    hTitle: { color: t.text, fontSize: 18, fontWeight: '800', letterSpacing: 0.2, flex: 1 },
    hSub: { color: t.textDim, fontSize: 11.5, marginTop: 2 },
    themeBtn: {
      width: 38, height: 38, borderRadius: 19,
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: t.surface2, borderWidth: 1, borderColor: t.border,
    },
    themeBtnTxt: { fontSize: 17 },
    hBadges: { flexDirection: 'row', alignItems: 'center', marginTop: 10, flexWrap: 'wrap' },
    badge: {
      color: t.textOnAccent, paddingHorizontal: 10, paddingVertical: 4,
      borderRadius: 9, fontSize: 10.5, fontWeight: '800', marginRight: 6,
      letterSpacing: 0.3, overflow: 'hidden',
    },
    badgeGhost: {
      color: t.textDim, paddingHorizontal: 9, paddingVertical: 4,
      borderRadius: 9, fontSize: 10.5, fontWeight: '700', marginRight: 6,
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
      flex: 1, paddingVertical: 9, alignItems: 'center',
      borderRadius: 10, marginHorizontal: 3, marginBottom: 8,
    },
    tabBtnAct: { backgroundColor: t.accentSoft, borderWidth: 1, borderColor: t.accentBorder },
    tabTxt: { fontSize: 12, color: t.textDim, fontWeight: '700' },
    tabTxtAct: { color: t.accent },

    // ---- Body ----
    body: { flex: 1, paddingHorizontal: 14, paddingTop: 12 },

    // ---- Luoi o do ----
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
    slot: {
      width: '31.8%', marginHorizontal: '1.1%', marginBottom: 9,
      borderRadius: 14, padding: 10, minHeight: 84,
      alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: t.borderSoft,
    },
    slotPending: { opacity: 0.45 },
    slotId: { fontSize: 19, fontWeight: '800', color: '#fff' },
    slotSt: { color: 'rgba(255,255,255,0.92)', fontWeight: '700', fontSize: 10, marginTop: 2 },
    slotU: { color: 'rgba(255,255,255,0.85)', fontSize: 9.5, marginTop: 1 },

    // ---- Card ----
    card: {
      backgroundColor: t.surface, borderRadius: 16, padding: 14, marginTop: 10,
      borderWidth: 1, borderColor: t.borderSoft,
      shadowColor: t.shadow, shadowOpacity: t.shadowOpacity, shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 }, elevation: 3,
    },
    rowTitle: { fontSize: 14.5, fontWeight: '800', color: t.text },
    rowSub: { fontSize: 11.5, color: t.textDim, marginTop: 3, lineHeight: 16 },

    // ---- Buttons ----
    row: { flexDirection: 'row', justifyContent: 'space-between' },
    btn: {
      flex: 1, backgroundColor: t.accent, paddingVertical: 12, borderRadius: 12,
      marginHorizontal: 4, alignItems: 'center', justifyContent: 'center',
    },
    btnT: { color: '#fff', fontWeight: '800', fontSize: 13 },
    btnGhost: {
      flex: 1, backgroundColor: t.surface2, paddingVertical: 12, borderRadius: 12,
      marginHorizontal: 4, alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: t.border,
    },
    btnGhostT: { color: t.text, fontWeight: '800', fontSize: 13 },
    btnSm: {
      paddingVertical: 7, paddingHorizontal: 12, borderRadius: 9,
      backgroundColor: t.surface3, marginRight: 5, marginTop: 5,
    },
    btnSmT: { color: t.text, fontWeight: '700', fontSize: 11 },

    // ---- Inputs ----
    lbl: { fontSize: 11.5, color: t.textDim, marginTop: 10, marginBottom: 5, fontWeight: '700' },
    inp: {
      borderWidth: 1, borderColor: t.border, borderRadius: 12, paddingHorizontal: 13,
      paddingVertical: 11, backgroundColor: t.inputBg, fontSize: 14, color: t.text,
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
