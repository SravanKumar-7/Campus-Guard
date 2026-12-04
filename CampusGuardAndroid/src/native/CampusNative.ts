import { Alert, Linking, NativeModules, PermissionsAndroid, Platform, Share, Vibration } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

const NativeBridge = NativeModules.CampusNative as
  | {
      showNotification: (id: number, channelId: string, title: string, body: string, highPriority: boolean) => void;
      startRingtone: () => void;
      stopRingtone: () => void;
      copyToClipboard: (label: string, text: string) => Promise<boolean>;
      openSmsComposer: (phonesCsv: string, message: string) => Promise<boolean>;
    }
  | undefined;

export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    return (
      granted[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED ||
      granted[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED
    );
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Platform.Version < 33) return true;
  try {
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return res === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function requestMediaPermissions(useCamera: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const perms: any[] = [];
    if (useCamera) perms.push(PermissionsAndroid.PERMISSIONS.CAMERA);
    if (Platform.Version >= 33) {
      perms.push(PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES);
    } else {
      perms.push(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE);
    }
    const res = await PermissionsAndroid.requestMultiple(perms);
    return Object.values(res).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
  } catch {
    return false;
  }
}

export async function getCurrentCoords(): Promise<{ lat: number; lng: number; live: boolean }> {
  const ok = await requestLocationPermission();
  if (!ok) {
    return { lat: 17.3457, lng: 78.7214, live: false };
  }
  return new Promise((resolve) => {
    Geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          live: true,
        }),
      () => resolve({ lat: 17.3457, lng: 78.7214, live: false }),
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 5000 }
    );
  });
}

export function showLocalNotification(
  title: string,
  body: string,
  highPriority = false,
  id = Math.floor(Date.now() % 100000)
) {
  requestNotificationPermission().then((ok) => {
    if (ok && NativeBridge?.showNotification) {
      NativeBridge.showNotification(
        id,
        highPriority ? 'campusguard_sos' : 'campusguard_updates',
        title,
        body,
        highPriority
      );
    }
  });
}

export function startIncomingRingtone() {
  try {
    Vibration.vibrate([400, 250, 400, 250, 400], true);
    NativeBridge?.startRingtone();
  } catch {}
}

export function stopIncomingRingtone() {
  try {
    Vibration.cancel();
    NativeBridge?.stopRingtone();
  } catch {}
}

export function vibratePulse(ms = 70) {
  try {
    Vibration.vibrate(ms);
  } catch {}
}

export async function copyText(label: string, text: string): Promise<boolean> {
  if (NativeBridge?.copyToClipboard) {
    return NativeBridge.copyToClipboard(label, text);
  }
  return false;
}

export async function shareCsvText(csv: string): Promise<void> {
  await Share.share({
    title: 'CampusGuard Reports Export (CSV)',
    message: csv,
  });
}

export async function dialNumber(phone: string) {
  const cleaned = phone.replace(/[^0-9+]/g, '');
  const url = `tel:${cleaned}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Cannot Open Dialer', `Please dial ${phone} directly.`);
  }
}

export async function openWhatsApp(phone: string, message: string) {
  const digits = phone.replace(/\D/g, '');
  const full = digits.length === 10 ? `91${digits}` : digits;
  const url = `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('WhatsApp Unavailable', 'Could not open WhatsApp on this device.');
  }
}

export async function openMapsLocation(lat: number, lng: number) {
  const url = `https://maps.google.com/?q=${lat},${lng}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Maps Unavailable', `Coordinates: ${lat}, ${lng}`);
  }
}

export async function openSosSms(phones: string[], message: string) {
  const csv = phones.filter(Boolean).join(',');
  if (!csv) return;
  try {
    if (NativeBridge?.openSmsComposer) {
      await NativeBridge.openSmsComposer(csv, message);
    } else {
      await Linking.openURL(`smsto:${encodeURIComponent(csv)}?body=${encodeURIComponent(message)}`);
    }
  } catch {}
}

export async function pickImageAsDataUrl(source: 'camera' | 'gallery'): Promise<string | null> {
  const ok = await requestMediaPermissions(source === 'camera');
  if (!ok) {
    Alert.alert('Permission Required', 'Please grant Camera/Photos permission to attach an image.');
    return null;
  }
  const fn = source === 'camera' ? launchCamera : launchImageLibrary;
  const result = await fn({
    mediaType: 'photo',
    maxWidth: 720,
    maxHeight: 720,
    quality: 0.7,
    includeBase64: true,
  });
  if (result.didCancel || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (!asset.base64) return null;
  const mime = asset.type || 'image/jpeg';
  return `data:${mime};base64,${asset.base64}`;
}
