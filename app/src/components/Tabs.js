// ============================================================================
//  COMPONENTS - Các component con của App
//  Mỗi tab là 1 component riêng -> App.js chỉ lo điều phối.
//
//  [UI 2026-11-30] Tái lớp giao diện: bo góc mềm, shadow nhẹ, dark/light
//  theme, icon khu vực thay emoji rac, layout responsive. Toan bo mau lay
//  tu useTheme() -> doi chu de la doi het giao dien ngay.
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput,
  ScrollView, ActivityIndicator, StyleSheet, Pressable,
} from 'react-native';
import { showAlert } from '../dialog';
import { SLOT_IDS, FEE_PER_HOUR, FREE_MINUTES, TABS } from '../constants';
import { money, fmtTime, slotColor, slotLabel } from '../utils';
import { useTheme, useStyles } from '../theme';
import * as API from '../api';

// =============================== HEADER ======================================
// [UI 2026-11-30] Header bo "brand mark" bo goc vong + cham sang, tach phan
// danh tinh san pham voi phan trang thai he thong. Tac nhan mot cham.
export function Header({ online, gate, freeCount, myId }) {
  const { t, isDark, toggle } = useTheme();
  const s = useStyles(t);
  return (
    <View style={s.header}>
      <View style={s.headerTop}>
        <View style={s.brandMark}>
          <Text style={s.brandTxt}>P</Text>
        </View>
        <View style={{ flex: 1, marginLeft: 11 }}>
          <Text style={s.hTitle}>SMART PARKING</Text>
          <Text style={s.hSub}>Bãi đỗ xe thông minh · IoT</Text>
        </View>
        <Pressable
          onPress={toggle}
          style={s.themeBtn}
          accessibilityLabel="Đổi giao diện sáng/tối"
        >
          <Text style={s.themeBtnTxt}>{isDark ? '☀️' : '🌙'}</Text>
        </Pressable>
      </View>

      <View style={s.hBadges}>
        <Text style={[s.badge, { backgroundColor: online ? t.ok : t.danger }]}>
          {online ? '● ONLINE' : '○ OFFLINE'}
        </Text>
        <Text style={s.badgeGhost}>🅿️ {freeCount}/6 trống</Text>
        <Text style={s.badgeGhost}>
          🚧 {gate === 'OPEN' ? 'Mở' : 'Đóng'}
        </Text>
        <Text style={s.badgeGhost}>👤 {myId}</Text>
      </View>
    </View>
  );
}

// =========================== EMPTY STATE ====================================
// [UI 2026-11-30] Khong bao gio de man hinh trong vo nghia. Icon trong khung
// glass + tieu de + mo ta ngan -> nguoi dung biet phai lam gi tiep theo.
export function EmptyState({ icon = '🗂️', title, desc }) {
  const { t } = useTheme();
  const s = useStyles(t);
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Text style={s.emptyIconTxt}>{icon}</Text>
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      {!!desc && <Text style={s.emptyDesc}>{desc}</Text>}
    </View>
  );
}

// =========================== TAB BAR ====================================
export function TabBar({ tab, onChange }) {
  const { t } = useTheme();
  const s = useStyles(t);
  return (
    <View style={s.tabBar}>
      {TABS.map(([k, l, icon]) => {
        const act = tab === k;
        return (
          <Pressable
            key={k}
            onPress={() => onChange(k)}
            style={[s.tabBtn, act && s.tabBtnAct]}
          >
            <Text style={[s.tabIco, act && { opacity: 1 }]}>{icon}</Text>
            <Text style={[s.tabTxt, act && s.tabTxtAct]}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// =========================== TAB 1: BAI ======================================
export function ParkingTab({
  slots, gate, cfg, log, pending, mqttUrl,
  onReserve, onCancel, onGate, onEnter, onExit, onCfg,
}) {
  const { t } = useTheme();
  const s = useStyles(t);
  const [showCfg, setShowCfg] = useState(false);
  const [local, setLocal] = useState(cfg);
  const [sel, setSel] = useState('P1');
  useEffect(() => setLocal(cfg), [cfg]);

  const selSlot = { id: sel, ...(slots[sel] || {}) };

  const pick = (id, sInfo) => {
    setSel(id);
    if (sInfo.occupied) {
      showAlert(`Ô ${id} — CÓ XE`, 'Chọn thao tác:', [
        { text: '🚗 Xác nhận xe ra', onPress: () => onExit(id) },
        { text: 'Đóng', style: 'cancel' },
      ]);
      return;
    }
    showAlert(`Ô ${id} — ${slotLabel(sInfo, cfg.myId)}`, 'Chọn thao tác:', [
      { text: '📌 Đặt chỗ', onPress: () => onReserve(id) },
      { text: '✖ Hủy đặt', onPress: () => onCancel(id) },
      { text: '🚗 Xe vào ô', onPress: () => onEnter(id) },
      { text: 'Đóng', style: 'cancel' },
    ]);
  };

  return (
    <View>
      {/* Luoi 6 o */}
      <View style={s.grid}>
        {SLOT_IDS.map((id) => {
          const info = { id, occupied: false, reservedBy: null, ...(slots[id] || {}) };
          const isPending = Object.values(pending).includes(id);
          const bg = slotColor(info, cfg.myId, t);
          const isSel = id === sel;
          return (
            <Pressable
              key={id}
              style={[
                s.slot,
                { backgroundColor: bg },
                isSel && { borderColor: t.text, borderWidth: 1.5 },
                isPending && s.slotPending,
              ]}
              onPress={() => pick(id, info)}
            >
              {/* Vien sang tren -> o dang chon/hoat dong cham mat */}
              {!isPending && <View style={s.slotGlow} />}
              <Text style={s.slotId}>{id}</Text>
              <Text style={s.slotSt}>{slotLabel(info, cfg.myId)}</Text>
              {!!info.reservedBy && <Text style={s.slotU}>{info.reservedBy}</Text>}
              {!!info.currentUser && info.occupied && <Text style={s.slotU}>{info.currentUser}</Text>}
              {isPending && <Text style={s.slotU}>⏳...</Text>}
            </Pressable>
          );
        })}
      </View>

      {/* Thao tac tren o dang chon */}
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={s.cardAccent} />
          <Text style={s.rowTitle}>Thao tác ô {sel}</Text>
        </View>
        <Text style={s.rowSub}>
          Trạng thái: {slotLabel(selSlot, cfg.myId)}
          {selSlot.reservedBy ? ` • người giữ: ${selSlot.reservedBy}` : ''}
        </Text>
        <View style={[s.row, { marginTop: 10 }]}>
          <Pressable style={[s.btn, { backgroundColor: t.ok }]} onPress={() => onReserve(sel)}>
            <Text style={s.btnT}>📌 ĐẶT</Text>
          </Pressable>
          <Pressable style={[s.btn, { backgroundColor: t.danger }]} onPress={() => onCancel(sel)}>
            <Text style={s.btnT}>✖ HUỶ</Text>
          </Pressable>
        </View>
        <View style={s.row}>
          <Pressable style={[s.btn, { backgroundColor: t.accent2 }]} onPress={() => onEnter(sel)}>
            <Text style={s.btnT}>🚗 VÀO</Text>
          </Pressable>
          <Pressable style={s.btnGhost} onPress={() => onExit(sel)}>
            <Text style={s.btnGhostT}>🚪 RA</Text>
          </Pressable>
        </View>
      </View>

      {/* Barrier */}
      <View style={[s.row, { marginTop: 10 }]}>
        <Pressable style={[s.btn, { backgroundColor: t.ok }]} onPress={() => onGate('OPEN')}>
          <Text style={s.btnT}>🔓 MỞ BARRIER</Text>
        </Pressable>
        <Pressable style={s.btnGhost} onPress={() => onGate('CLOSE')}>
          <Text style={s.btnGhostT}>🔒 ĐÓNG</Text>
        </Pressable>
      </View>

      <Text style={s.note}>
        Giá: miễn phí {FREE_MINUTES} phút đầu, sau đó {money(FEE_PER_HOUR)}/giờ. Giữ chỗ 5 phút.
        2 máy cùng đặt 1 ô: máy đến sau bị từ chối (chống trùng ở Broker + requestId).
      </Text>

      {/* Cai dat */}
      <Pressable style={s.linkBtn} onPress={() => setShowCfg((v) => !v)}>
        <Text style={s.linkTxt}>
          {showCfg ? '▼ Ẩn cài đặt kết nối' : '⚙️ Cài đặt kết nối (nhập link server)'}
        </Text>
      </Pressable>
      {showCfg && (
        <View style={s.card}>
          <Text style={s.lbl}>Link server (Backend REST + MQTT bridge)</Text>
          <TextInput
            style={s.inp}
            value={local.base}
            onChangeText={(x) => setLocal({ ...local, base: x })}
            placeholder="https://xxx.onrender.com  hoặc  http://192.168.1.10:3000"
            placeholderTextColor={t.textFaint}
            autoCapitalize="none"
          />
          <Text style={s.note}>
            Chỉ cần 1 link duy nhất. App tự suy ra:{'\n'}• REST: {'{link}'}/api/...{'\n'}• MQTT WebSocket: ws(s)://{'{host}'}/mqtt
          </Text>

          <Text style={s.lbl}>Mã sinh viên</Text>
          <TextInput
            style={s.inp}
            value={local.myId}
            onChangeText={(x) => setLocal({ ...local, myId: x })}
            placeholder="VD: SV01"
            placeholderTextColor={t.textFaint}
          />

          <Text style={s.lbl}>Chế độ kết nối</Text>
          <View style={s.tabsMini}>
            <Pressable
              style={[s.miniBtn, local.mode !== 'broker' && s.miniBtnAct]}
              onPress={() => setLocal({ ...local, mode: 'bridge' })}>
              <Text style={[s.miniTxt, local.mode !== 'broker' && s.miniTxtAct]}>🌐 Qua Backend</Text>
            </Pressable>
            <Pressable
              style={[s.miniBtn, local.mode === 'broker' && s.miniBtnAct]}
              onPress={() => setLocal({ ...local, mode: 'broker' })}>
              <Text style={[s.miniTxt, local.mode === 'broker' && s.miniTxtAct]}>📡 Thẳng Broker</Text>
            </Pressable>
          </View>

          {local.mode === 'broker' && (
            <>
              <Text style={s.lbl}>MQTT WebSocket của Broker (nếu broker có bật WS)</Text>
              <TextInput
                style={s.inp}
                value={local.brokerWs}
                onChangeText={(x) => setLocal({ ...local, brokerWs: x })}
                placeholder="ws://192.168.1.10:9001"
                placeholderTextColor={t.textFaint}
                autoCapitalize="none"
              />

              <Text style={s.lbl}>Tài khoản Broker (ACL phân quyền)</Text>
              <TextInput
                style={s.inp}
                value={local.brokerUser}
                onChangeText={(x) => setLocal({ ...local, brokerUser: x })}
                placeholder="app"
                placeholderTextColor={t.textFaint}
                autoCapitalize="none"
              />
              <TextInput
                style={s.inp}
                value={local.brokerPass}
                onChangeText={(x) => setLocal({ ...local, brokerPass: x })}
                placeholder="app123"
                placeholderTextColor={t.textFaint}
                secureTextEntry
              />

              <Text style={s.lbl}>Mã hoá SSL/TLS</Text>
              <View style={s.tabsMini}>
                <Pressable
                  style={[s.miniBtn, !local.brokerTls && s.miniBtnAct]}
                  onPress={() => setLocal({ ...local, brokerTls: false })}>
                  <Text style={[s.miniTxt, !local.brokerTls && s.miniTxtAct]}>🔓 Không mã hoá</Text>
                </Pressable>
                <Pressable
                  style={[s.miniBtn, local.brokerTls && s.miniBtnAct]}
                  onPress={() => setLocal({ ...local, brokerTls: true })}>
                  <Text style={[s.miniTxt, local.brokerTls && s.miniTxtAct]}>🔒 wss:// (TLS)</Text>
                </Pressable>
              </View>
              {local.brokerTls && (
                <Text style={s.note}>
                  Broker local dùng chứng thư tự ký (broker/config/certs/ca.crt). Nếu App báo
                  lỗi chứng thư, tắt bước xác thực bên dưới (chỉ dùng khi demo nộp bài).
                </Text>
              )}
              {local.brokerTls && (
                <Pressable
                  style={s.linkBtn}
                  onPress={() => setLocal({ ...local, rejectUnauthorized: !local.rejectUnauthorized })}>
                  <Text style={s.linkTxt}>
                    {local.rejectUnauthorized !== false ? '☑️' : '☐'} Xác thực chứng thư CA của broker
                  </Text>
                </Pressable>
              )}
            </>
          )}

          <View style={[s.card, { backgroundColor: t.surface2, elevation: 0, marginTop: 12 }]}>
            <Text style={s.rowSub}>URL MQTT sẽ dùng:</Text>
            <Text style={s.log}>{mqttUrl || '(chưa nhập link server)'}</Text>
          </View>

          <Pressable style={[s.btn, { marginTop: 10 }]} onPress={() => onCfg(local)}>
            <Text style={s.btnT}>🔌 KẾT NỐI LẠI</Text>
          </Pressable>
        </View>
      )}

      {/* Nhat ky */}
      <Text style={s.h2}>📋 Nhật ký sự kiện</Text>
      {log.length === 0 ? (
        <EmptyState
          icon="📡"
          title="Chưa có sự kiện nào"
          desc="Log realtime sẽ hiển thị ngay khi có tin nhắn MQTT từ backend hoặc thiết bị IoT."
        />
      ) : (
        log.map((l, i) => <Text key={i} style={s.log}>{l}</Text>)
      )}
    </View>
  );
}

// =========================== TAB 2: LICH SU ==================================
export function HistoryTab({ receipts, bookings }) {
  const { t } = useTheme();
  const s = useStyles(t);
  const total = receipts.reduce((acc, r) => acc + Number(r.fee || 0), 0);
  return (
    <View>
      <View style={s.kpiRow}>
        <View style={s.kpi}>
          <Text style={s.kpiV}>{receipts.length}</Text>
          <Text style={s.kpiL}>Lượt xe</Text>
        </View>
        <View style={s.kpi}>
          <Text style={[s.kpiV, { color: t.ok }]}>{money(total)}</Text>
          <Text style={s.kpiL}>Tổng phí</Text>
        </View>
      </View>

      <Text style={s.h2}>🧾 Hóa đơn tính phí</Text>
      {receipts.length === 0 ? (
        <EmptyState
          icon="🧾"
          title="Chưa có hóa đơn"
          desc="Hóa đơn được tạo khi xe ra khỏi ô đỗ và hệ thống tính phí theo thời gian gửi xe."
        />
      ) : (
        receipts.map((r, i) => (
          <View key={i} style={s.rowItem}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>Ô {r.slot} — {r.user || 'KHACH'}</Text>
              <Text style={s.rowSub}>{r.minutes || 0} phút • {fmtTime(r.ts)}</Text>
            </View>
            <Text style={s.rowVal}>{money(r.fee)}</Text>
          </View>
        ))
      )}

      <Text style={s.h2}>📌 Lịch sử đặt chỗ</Text>
      {bookings.length === 0 ? (
        <EmptyState
          icon="📌"
          title="Chưa có lịch sử đặt chỗ"
          desc="Thao tác đặt/hủy chỗ trên ô đỗ sẽ được ghi lại tại đây theo thời gian thực."
        />
      ) : (
        bookings.map((b, i) => (
          <View key={i} style={s.rowItem}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>Ô {b.slot} — {b.user || '-'}</Text>
              <Text style={s.rowSub}>{b.action} • {fmtTime(b.ts)}</Text>
            </View>
            <Text style={[s.tag, b.ok ? s.tagOk : s.tagNo]}>{b.ok ? 'OK' : 'LỖI'}</Text>
          </View>
        ))
      )}
    </View>
  );
}

// =========================== TAB 3: THONG KE ==================================
export function StatsTab({ stats, onRefresh }) {
  const { t } = useTheme();
  const s = useStyles(t);
  if (!stats) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={t.accent} />
        <Text style={[s.note, { marginTop: 12 }]}>Đang tải thống kê từ Backend...</Text>
        <Text style={s.note}>Kiểm tra Link server trong tab ⚙️ Cài đặt kết nối.</Text>
      </View>
    );
  }
  const maxDay = Math.max(1, ...stats.days.map((d) => d.revenue));
  const maxHour = Math.max(1, ...stats.byHour);
  return (
    <View>
      <View style={s.kpiRow}>
        <View style={s.kpi}>
          <Text style={s.kpiV}>{money(stats.revenueToday)}</Text>
          <Text style={s.kpiL}>Doanh thu hôm nay</Text>
        </View>
        <View style={s.kpi}>
          <Text style={[s.kpiV, { color: t.ok }]}>{money(stats.totalRevenue)}</Text>
          <Text style={s.kpiL}>Tổng doanh thu</Text>
        </View>
      </View>
      <View style={s.kpiRow}>
        <View style={s.kpi}>
          <Text style={[s.kpiV, { color: t.accent2 }]}>{stats.totalSessions}</Text>
          <Text style={s.kpiL}>Lượt xe</Text>
        </View>
        <View style={s.kpi}>
          <Text style={[s.kpiV, { color: t.warn }]}>{stats.free}/{stats.total}</Text>
          <Text style={s.kpiL}>Ô trống</Text>
        </View>
      </View>

      <Text style={s.h2}>📈 Doanh thu 7 ngần gần nhất</Text>
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={s.cardAccent} />
          <Text style={s.rowTitle}>Biểu đồ doanh thu</Text>
        </View>
        {stats.days.map((d) => (
          <View key={d.date} style={s.barRow}>
            <Text style={s.barLbl}>{d.date.slice(5)}</Text>
            <View style={s.barTrack}>
              <View style={[s.barFill, { width: `${Math.round((d.revenue / maxDay) * 100)}%`, backgroundColor: t.accent }]} />
            </View>
            <Text style={s.barVal}>{money(d.revenue)}</Text>
          </View>
        ))}
      </View>

      <Text style={s.h2}>⏰ Doanh thu theo giờ</Text>
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={[s.cardAccent, { backgroundColor: t.ok }]} />
          <Text style={s.rowTitle}>Phân bố theo khung giờ</Text>
        </View>
        {stats.byHour.map((v, h) => (
          <View key={h} style={s.hourRow}>
            <Text style={s.hourLbl}>{h}h</Text>
            <View style={s.barTrack}>
              <View style={[s.barFill, { backgroundColor: t.ok, width: `${Math.round((v / maxHour) * 100)}%` }]} />
            </View>
          </View>
        ))}
      </View>

      <Text style={s.h2}>👥 Top người dùng</Text>
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={[s.cardAccent, { backgroundColor: t.accent2 }]} />
          <Text style={s.rowTitle}>Người dùng tích cực nhất</Text>
        </View>
        {(stats.topUsers || []).length === 0 ? (
          <Text style={s.note}>Chưa có dữ liệu người dùng. Thống kê sẽ có dữ liệu sau khi có lượt xe gửi.</Text>
        ) : (
          (stats.topUsers || []).map((u, i) => (
            <View key={i} style={s.barRow}>
              <Text style={s.barLbl}>{u.user}</Text>
              <View style={s.barTrack}>
                <View style={[s.barFill, { backgroundColor: t.accent2, width: `${Math.min(100, u.sessions * 12)}%` }]} />
              </View>
              <Text style={s.barVal}>{u.sessions} lượt</Text>
            </View>
          ))
        )}
      </View>

      <Pressable style={[s.btn, { marginTop: 14 }]} onPress={onRefresh}>
        <Text style={s.btnT}>🔄 LÀM MỚI</Text>
      </Pressable>
    </View>
  );
}

// =========================== TAB 4: TAI KHOAN ================================
export function AccountTab({ user, cfg, onLogin, onLogout, onCfg }) {
  const { t } = useTheme();
  const s = useStyles(t);
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [mode, setMode] = useState('login');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const doLogin = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await API.login(u.trim(), p);
      onLogin(r.user, r.token);
      setMsg('✅ Đăng nhập thành công');
      setP('');
    } catch (e) { setMsg('❌ ' + e.message); }
    setBusy(false);
  };

  const doRegister = async () => {
    setBusy(true); setMsg('');
    try {
      await API.register(u.trim(), p, name.trim(), plate.trim());
      setMsg('✅ Đăng ký thành công, đăng nhập luôn');
      const r = await API.login(u.trim(), p);
      onLogin(r.user, r.token);
      setP('');
    } catch (e) { setMsg('❌ ' + e.message); }
    setBusy(false);
  };

  if (user) {
    return (
      <View>
        {/* The "profile card" - avatar tron + ten -> co cham rieng, khong phai text thuan */}
        <View style={s.card}>
          <View style={s.cardHead}>
            <View style={[s.cardAccent, { backgroundColor: t.ok }]} />
            <Text style={s.rowTitle}>Hồ sơ người dùng</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <View style={s.brandMark}>
              <Text style={s.brandTxt}>{(user.name || user.username || '?').charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[s.rowTitle, { fontSize: 16 }]}>{user.name || user.username}</Text>
              <Text style={s.rowSub}>Mã: {user.username} • Biển số: {user.plate || 'chưa cập nhật'}</Text>
            </View>
          </View>
          <View style={s.divider} />
          <Text style={s.rowSub}>Đang dùng làm <Text style={{ color: t.accent, fontWeight: '800' }}>{cfg.myId}</Text> trong thao tác đặt chỗ.</Text>
        </View>
        <Pressable style={[s.btn, { backgroundColor: t.danger, marginTop: 12 }]} onPress={onLogout}>
          <Text style={s.btnT}>🚪 ĐĂNG XUẤT</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      <View style={s.tabsMini}>
        <Pressable style={[s.miniBtn, mode === 'login' && s.miniBtnAct]} onPress={() => setMode('login')}>
          <Text style={[s.miniTxt, mode === 'login' && s.miniTxtAct]}>Đăng nhập</Text>
        </Pressable>
        <Pressable style={[s.miniBtn, mode === 'register' && s.miniBtnAct]} onPress={() => setMode('register')}>
          <Text style={[s.miniTxt, mode === 'register' && s.miniTxtAct]}>Đăng ký</Text>
        </Pressable>
      </View>

      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={s.cardAccent} />
          <Text style={s.rowTitle}>
            {mode === 'login' ? 'Đăng nhập hệ thống' : 'Tạo tài khoản mới'}
          </Text>
        </View>
        <Text style={s.lbl}>Tên đăng nhập</Text>
        <TextInput
          style={s.inp}
          value={u}
          onChangeText={setU}
          placeholder="VD: SV01"
          placeholderTextColor={t.textFaint}
          autoCapitalize="none"
        />
        {mode === 'register' && (
          <>
            <Text style={s.lbl}>Họ tên</Text>
            <TextInput style={s.inp} value={name} onChangeText={setName} placeholder="Nguyễn Văn A" placeholderTextColor={t.textFaint} />
            <Text style={s.lbl}>Biển số xe</Text>
            <TextInput
              style={s.inp}
              value={plate}
              onChangeText={setPlate}
              placeholder="30A-123.45"
              placeholderTextColor={t.textFaint}
              autoCapitalize="characters"
            />
          </>
        )}
        <Text style={s.lbl}>Mật khẩu</Text>
        <TextInput
          style={s.inp}
          value={p}
          onChangeText={setP}
          placeholder="Mật khẩu"
          placeholderTextColor={t.textFaint}
          secureTextEntry
        />
        {!!msg && <Text style={[s.msg, { color: msg.startsWith('✅') ? t.ok : t.danger }]}>{msg}</Text>}
        <Pressable
          style={[s.btn, { marginTop: 12 }]}
          disabled={busy}
          onPress={mode === 'login' ? doLogin : doRegister}
        >
          {busy
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.btnT}>{mode === 'login' ? '🔑 ĐĂNG NHẬP' : '📝 ĐĂNG KÝ'}</Text>}
        </Pressable>
      </View>

      <Text style={s.note}>
        Tài khoản lưu ở Backend (file JSON). Đăng nhập để xem lịch sử cá nhân và nạp tiền ví.
        Không có Backend thì vẫn dùng được chức năng đặt chỗ qua MQTT.
      </Text>
    </View>
  );
}

// ============ STYLE CUA BACKWARD-COMPAT (import cu de khong vỡ) ==============
export const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f5f6fa' },
});
