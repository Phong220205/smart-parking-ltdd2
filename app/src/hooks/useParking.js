// ============================================================================
//  HOOK useParking - Gom toàn bộ logic MQTT realtime + quản lý trạng thái
//  Tách khỏi component để App.js chỉ còn lo render.
//  ---------------------------------------------------------------------------
//  onEvent(type, data) được gọi khi nhận message MQTT:
//    conn         -> boolean (true = đang kết nối)
//    status       -> { id, occupied, reservedBy, currentUser }
//    snapshot     -> { slots: [...], gate }
//    bookingState -> { slot, state, user, requestId, ok, msg }
//    gate         -> { gate, openedBy }
//    rfid         -> { card, slot, event }
//    receipt      -> { slot, user, minutes, fee }
// ============================================================================

import { useEffect, useRef, useState, useCallback } from 'react';
import { showAlert } from '../dialog';
import {
  connectParking, loadCfg, saveCfg, reserveSlot, cancelSlot, gateCmd,
  DEFAULT_CFG, resolveMqttUrl,
} from '../parkingMqtt';
import * as API from '../api';
import { BOOKING_TIMEOUT_MS } from '../constants';
import { formatNumber } from '../utils';
import {
  saveCache, loadCache, saveSession, loadSession, clearSession,
} from '../storage';

export function useParking() {
  const [cfg, setCfg] = useState({ ...DEFAULT_CFG });
  const [online, setOnline] = useState(false);
  const [slots, setSlots] = useState({});
  const [gate, setGate] = useState('CLOSED');
  const [log, setLog] = useState([]);
  const [pending, setPending] = useState({});
  const [stats, setStats] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState([]);
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  const client = useRef(null);
  const pendingRef = useRef({});

  const pushLog = useCallback((m) => {
    setLog((l) => [`${new Date().toLocaleTimeString()} ${m}`, ...l].slice(0, 40));
  }, []);

  // -------------------------- Tai du lieu REST -----------------------------
  const refreshRemote = useCallback(async () => {
    try {
      // Luon dung getStats() cho phan Thong ke: /api/status tra ve
      // { slots, gate, free, total, revenue } - KHONG co days/byHour/topUsers
      // => gan nham se lam StatsTab crash ("Cannot read properties of undefined").
      const [s, r, b, u] = await Promise.all([
        API.getStats().catch(() => null),
        API.getReceipts(50).catch(() => []),
        API.getBookings(50).catch(() => []),
        API.getUsers().catch(() => []),
      ]);
      if (s) setStats(s);
      setReceipts(r || []); setBookings(b || []); setUsers(u || []);

      // [FIX] "Tat app -> mat lich su": luu cache xuong bo nho tam cua may.
      //   Khi Backend tam khong phan hoi (offline) hoac App vua mo, ta doc
      //   lai tu cache de nguoi dung van thay lich su cu.
      //   CHI cache khi du lieu thuc su hop le (Array / Object co nghia),
      //   tranh cache nham response loi (HTML) lam App hong o lan mo sau.
      const validStats = s && typeof s === 'object' && !s.error && Array.isArray(s.days);
      saveCache({
        stats: validStats ? s : null,
        receipts: Array.isArray(r) ? r : [],
        bookings: Array.isArray(b) ? b : [],
        users: Array.isArray(u) ? u : [],
      });
    } catch { /* backend chua chay -> bo qua, dung du lieu cache */ }
  }, []);

  const loadStats = useCallback(async () => {
    try { setStats(await API.getStats()); } catch { /* ignore */ }
  }, []);

  // -------------------------- Khoi tao / khoi dong lai MQTT -----------------
  const start = useCallback((c) => {
    try { client.current?.end(); } catch {}
    let cl;
    try {
      cl = connectParking(c, (type, d) => {
      if (type === 'conn') {
        setOnline(d);
        pushLog(d ? 'Đã kết nối Broker' : 'Mất kết nối Broker');
      } else if (type === 'status') {
        setSlots((s) => ({ ...s, [d.id]: d }));
      } else if (type === 'snapshot') {
        const o = {};
        for (const x of d.slots || []) o[x.id] = x;
        setSlots((s) => ({ ...s, ...o }));
        setGate(d.gate || 'CLOSED');
      } else if (type === 'gate') {
        setGate(d.gate);
      } else if (type === 'bookingState') {
        // Chi xu ly khi requestId khop lenh ta vua gui
        if (d.requestId && pendingRef.current[d.requestId]) {
          setPending((p) => { const n = { ...p }; delete n[d.requestId]; return n; });
          delete pendingRef.current[d.requestId];
          showAlert(d.ok ? '✅ Thành công' : '❌ Thất bại', d.msg || d.state, [{ text: 'OK' }]);
        } else if (d.requestId) {
          pushLog(`Đặt chỗ ${d.slot}: ${d.msg}`);
        }
        if (['FREE', 'RESERVED', 'OCCUPIED', 'EXPIRED'].includes(d.state)) {
          setSlots((s) => ({
            ...s,
            [d.slot]: {
              ...s[d.slot],
              id: d.slot,
              reservedBy: (d.state === 'FREE' || d.state === 'EXPIRED')
                ? null
                : (s[d.slot]?.reservedBy || d.user),
            },
          }));
        }
        if (d.state === 'EXPIRED') pushLog(`⏰ ${d.slot}: ${d.msg}`);
      } else if (type === 'receipt') {
        showAlert('🧾 Thanh toán', `Ô ${d.slot}: ${d.minutes} phút - ${formatNumber(d.fee || 0)}đ`, [{ text: 'OK' }]);
        pushLog(`Thu ${d.fee}đ ô ${d.slot}`);
        refreshRemote();
      } else if (type === 'rfid') {
        pushLog(`RFID ${d.card || ''} ${d.event || ''} ${d.slot || ''}`);
      }
      });
    } catch (e) {
      // Loi cau hinh / ket noi -> KHONG crash app, chi bao loi ro rang.
      setOnline(false);
      pushLog(`⚠️ ${e.message}`);
      return;
    }
    client.current = cl;
  }, [pushLog, refreshRemote]);

  // Khoi tao 1 lan khi mo App
  useEffect(() => {
    (async () => {
      const c = await loadCfg();
      API.setApiBase(c.base);
      setCfg(c);
      start(c);

      // [FIX] "Tat app -> mat lich su / mat phien dang nhap"
      //   Doc cache + session tu bo nho tam TRUOC khi goi API,
      //   nguoi dung thay du lieu ngay lap tuc (khong choi "man hinh trong").
      const [cache, sess] = await Promise.all([loadCache(), loadSession()]);
      if (cache) {
        if (Array.isArray(cache.receipts)) setReceipts(cache.receipts);
        if (Array.isArray(cache.bookings)) setBookings(cache.bookings);
        if (Array.isArray(cache.users)) setUsers(cache.users);
        // Chi dung stats da cache khi no HOP LE (co du lieu 7 ngay),
        // tranh StatsTab crash khi cache rong/hop le khong.
        if (cache.stats && !cache.stats.error && Array.isArray(cache.stats.days)) {
          setStats(cache.stats);
        }
      }
      if (sess && sess.token && sess.user) {
        setToken(sess.token);
        setUser(sess.user);
        // Token da het han -> xoa session, khong giu lai trang thai gia
        try {
          const me = await API.getMe(sess.token);
          if (me && me.user) setUser(me.user);
        } catch {
          clearSession();
        }
      }
    })();
    return () => { try { client.current?.end(); } catch {} };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { refreshRemote(); loadStats(); }, [refreshRemote, loadStats]);

  // -------------------------- Thao tac dat cho -----------------------------
  const doReserve = useCallback((id) => {
    if (!client.current) return;
    const requestId = reserveSlot(client.current, id, cfg.myId);
    pendingRef.current[requestId] = id;
    setPending((p) => ({ ...p, [requestId]: id }));
    pushLog(`Gửi đặt ${id}...`);
    // Timeout: khong co phan hoi -> bao loi ro rang cho nguoi dung
    setTimeout(() => setPending((p) => {
      if (p[requestId]) {
        const n = { ...p }; delete n[requestId];
        delete pendingRef.current[requestId];
        pushLog(`Đặt ${id} TIMEOUT - kiểm tra Broker`);
        showAlert('Timeout', 'Không nhận phản hồi từ bãi. Kiểm tra kết nối Broker.', [{ text: 'OK' }]);
        return n;
      }
      return p;
    }), BOOKING_TIMEOUT_MS);
  }, [cfg.myId, pushLog]);

  const doCancel = useCallback((id) => {
    try { cancelSlot(client.current, id, cfg.myId); } catch {}
  }, [cfg.myId]);

  const doGate = useCallback((cmd) => {
    try { gateCmd(client.current, cmd, cfg.myId); } catch {}
  }, [cfg.myId]);

  const doEnter = useCallback((id) => {
    API.postEnter(id, cfg.myId).catch(() => {});
  }, [cfg.myId]);

  const doExit = useCallback((id) => {
    API.postExit(id, cfg.myId).catch(() => {});
  }, [cfg.myId]);

  // Luu cau hinh + ket noi lai
  const applyCfg = useCallback((c) => {
    API.setApiBase(c.base);
    setCfg(c);
    saveCfg(c);
    start(c);
  }, [start]);

  // [FIX] Luu session xuong bo nho tam -> tat app mo lai van con dang nhap.
  const login = useCallback((u, t) => {
    setUser(u); setToken(t);
    saveSession(t, u);
  }, []);
  const logout = useCallback(() => {
    setUser(null); setToken(null);
    clearSession();
  }, []);

  return {
    // trạng thái
    cfg, online, slots, gate, log, pending, stats, receipts, bookings, users, user, token,
    // hành động
    start, applyCfg, doReserve, doCancel, doGate, doEnter, doExit,
    loadStats, refreshRemote, login, logout,
    // tiện ích
    mqttUrl: resolveMqttUrl(cfg),
  };
}
