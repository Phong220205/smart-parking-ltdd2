// ============================================================================
//  DIALOG - Hop nhat Alert (native) va fallback cho Web
//  ---------------------------------------------------------------------------
//  LY DO can file nay:
//    react-native-web (ban dung de chup minh chung tren trinh duyet) dat
//    Alert.alert = () => {} - ham rong. Neu goi Alert.alert tren Web thi
//    (1) khong bao gio hien hop thoai => nguoi dung khong thay ket qua,
//    (2) khong the thao tac "Dat cho" vi nhan nut o -> Alert tra ve undefined.
//
//  Giai phap: dung Alert.native khi dang chay tren may that (React Native),
//  con tren Web dung window.confirm (browser co san) de hien thi hop thoai.
//  => cung mot API, cung mot hau qua, chay duoc tren ca 2 nen tang.
// ============================================================================

import { Alert, Platform } from 'react-native';

/**
 * Hien thi hop thoai co the.
 * @param {string} title
 * @param {string} message
 * @param {Array} buttons - [{ text, onPress, style }]
 */
export function showAlert(title, message, buttons) {
  if (Platform.OS === 'web') {
    if (!buttons || buttons.length === 0) {
      window.alert(`${title}\n\n${message || ''}`);
      return;
    }
    // Web: hien thi 1 hop thoai xac nhan, gan voi nut "OK"/ dau tien.
    const ok = window.confirm(`${title}\n\n${message || ''}`);
    if (ok) {
      const first = buttons.find((b) => b.style !== 'cancel');
      if (first && typeof first.onPress === 'function') first.onPress();
    }
    return;
  }
  Alert.alert(title, message, buttons);
}

/** Hop thoai thong bao nhanh (1 nut) */
export const notify = (title, message) => showAlert(title, message, [{ text: 'OK' }]);
