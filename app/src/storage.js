// ============================================================================
//  STORAGE - LUU DU LIEU CUC BO (AsyncStorage)
//  ---------------------------------------------------------------------------
//  VAN DE: App React Native chay tren bo nho tam. Tat app (hoac app bi
//  Android kill do het RAM) -> moi state trong RAM mat san.
//  - Token dang nhap bi mat -> phai dang nhap lai.
//  - Lich su hoa don / lich su dat cho / thong ke bi mat -> tab "Lich su"
//    va "Thong ke" trong khi chua co Backend (offline) hoac Backend tam
//    chua phan hoi.
//
//  GIAI PHAP: ghi cache du lieu xuong AsyncStorage moi khi nhan tu Backend,
//  va doc lai tu cache khi App khoi dong (offline-first).
//  Du lieu server LUON la nguon su that; cache chi dung de:
//    1) hien thi ngay khi App mo (khong choi "man hinh trong" trong 1-2 giay)
//    2) hien thi khi mat ket noi Internet / Backend tam chua chay
// ============================================================================

import AsyncStorage from '@react-native-async-storage/async-storage';

const K_CACHE = 'parking_cache_v1';
const K_SESSION = 'parking_session_v1';

// --------------------------- Cache du lieu tu Backend ------------------------
/**
 * @param {object} data  { receipts, bookings, users, stats }
 */
export async function saveCache(data) {
  try {
    const cur = (await AsyncStorage.getItem(K_CACHE)) || '{}';
    const old = JSON.parse(cur);
    const merged = { ...old, ...data, savedAt: Date.now() };
    await AsyncStorage.setItem(K_CACHE, JSON.stringify(merged));
    return true;
  } catch {
    return false;
  }
}

export async function loadCache() {
  try {
    const raw = await AsyncStorage.getItem(K_CACHE);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && typeof d === 'object' ? d : null;
  } catch {
    return null;
  }
}

export async function clearCache() {
  try { await AsyncStorage.removeItem(K_CACHE); } catch { /* ignore */ }
}

// --------------------------- Session dang nhap ------------------------------
/**
 * Luu token + user sau khi dang nhap, de tat app mo lai van con dang nhap.
 * @param {string} token  JWT
 * @param {object} user   thong tin nguoi dung
 */
export async function saveSession(token, user) {
  try {
    await AsyncStorage.setItem(K_SESSION, JSON.stringify({ token, user, savedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export async function loadSession() {
  try {
    const raw = await AsyncStorage.getItem(K_SESSION);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && d.token ? d : null;
  } catch {
    return null;
  }
}

export async function clearSession() {
  try { await AsyncStorage.removeItem(K_SESSION); } catch { /* ignore */ }
}
