import { Alert, Linking, NativeModules, PermissionsAndroid, Platform, Share, Vibration } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { MediaMeta } from '../types';

const NativeBridge = NativeModules.CampusNative as
  | {
      showNotification: (id: number, channelId: string, title: string, body: string, highPriority: boolean) => void;
      startRingtone: () => void;
      stopRingtone: () => void;
      copyToClipboard: (label: string, text: string) => Promise<boolean>;
      openSmsComposer: (phonesCsv: string, message: string) => Promise<boolean>;
      getOtaInfo: () => Promise<{ otaVersionCode: number; binaryVersionCode: number }>;
      confirmOtaHealthy: () => void;
      downloadAndApplyOta: (bundleUrl: string, otaVersionCode: number, expectedSha256: string, apiKey: string) => Promise<boolean>;
      restartApp: () => void;
      pickDocument: () => Promise<{ name: string; mimeType: string; size: number; dataUrl: string } | null>;
      renderPdfPage: (sourceDataOrUrl: string, pageIndex: number, apiKey: string) => Promise<{ pageCount: number; pageIndex: number; width: number; height: number; imageDataUrl: string }>;
      saveDocumentToDownloads: (fileName: string, mimeType: string, sourceDataOrUrl: string, apiKey: string) => Promise<{ ok: boolean; fileName: string; folder: string }>;
    }
  | undefined;

export async function pickSmartLibDocument(): Promise<{ name: string; mimeType: string; size: number; dataUrl: string } | null> {
  if (!NativeBridge?.pickDocument) {
    throw new Error('Document picker requires the latest CampusGuard APK');
  }
  return await NativeBridge.pickDocument();
}

export async function renderPdfPageNative(
  sourceDataOrUrl: string,
  pageIndex: number,
  apiKey: string
): Promise<{ pageCount: number; pageIndex: number; width: number; height: number; imageDataUrl: string }> {
  if (!NativeBridge?.renderPdfPage) {
    throw new Error('In-app PDF viewer requires the latest CampusGuard APK');
  }
  return await NativeBridge.renderPdfPage(sourceDataOrUrl, pageIndex, apiKey);
}

export async function saveDocumentToDownloadsNative(
  fileName: string,
  mimeType: string,
  sourceDataOrUrl: string,
  apiKey: string
): Promise<{ ok: boolean; fileName: string; folder: string }> {
  if (!NativeBridge?.saveDocumentToDownloads) {
    throw new Error('Document downloader requires the latest CampusGuard APK');
  }
  return await NativeBridge.saveDocumentToDownloads(fileName, mimeType, sourceDataOrUrl, apiKey);
}

export async function getOtaInfo(): Promise<{ otaVersionCode: number; binaryVersionCode: number }> {
  try {
    if (Platform.OS === 'android' && NativeBridge?.getOtaInfo) {
      return await NativeBridge.getOtaInfo();
    }
  } catch {}
  return { otaVersionCode: 0, binaryVersionCode: 0 };
}

export function confirmOtaHealthy() {
  try {
    NativeBridge?.confirmOtaHealthy?.();
  } catch {}
}

export async function downloadAndApplyOta(
  bundleUrl: string,
  otaVersionCode: number,
  expectedSha256: string,
  apiKey: string
): Promise<boolean> {
  if (!NativeBridge?.downloadAndApplyOta) {
    throw new Error('Live update module requires the latest app build');
  }
  return await NativeBridge.downloadAndApplyOta(bundleUrl, otaVersionCode, expectedSha256, apiKey);
}

export function restartAppNative() {
  try {
    NativeBridge?.restartApp?.();
  } catch {}
}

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
      () => {
        // Retry with network/Wi-Fi coarse location for reliable indoor lock on phones
        Geolocation.getCurrentPosition(
          (pos2) =>
            resolve({
              lat: Number(pos2.coords.latitude.toFixed(6)),
              lng: Number(pos2.coords.longitude.toFixed(6)),
              live: true,
            }),
          () => resolve({ lat: 17.3457, lng: 78.7214, live: false }),
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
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
  const res = await pickMediaEvidence(source, 'photo');
  return res ? res.uri : null;
}

export async function pickMediaEvidence(
  source: 'camera' | 'gallery',
  kind: 'photo' | 'video' = 'photo'
): Promise<{ uri: string; meta: MediaMeta } | null> {
  const ok = await requestMediaPermissions(source === 'camera');
  if (!ok) {
    Alert.alert('Permission Required', 'Please grant Camera/Photos permission to attach evidence.');
    return null;
  }
  const fn = source === 'camera' ? launchCamera : launchImageLibrary;
  const result = await fn({
    mediaType: kind,
    maxWidth: 720,
    maxHeight: 720,
    quality: 0.7,
    videoQuality: 'medium',
    durationLimit: 30,
    includeBase64: kind === 'photo',
  });
  if (result.didCancel || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const isVideo = kind === 'video' || Boolean(asset.type?.startsWith('video/'));
  const uri =
    !isVideo && asset.base64
      ? `data:${asset.type || 'image/jpeg'};base64,${asset.base64}`
      : asset.uri || '';
  if (!uri) return null;

  return {
    uri,
    meta: {
      fileName: asset.fileName || (isVideo ? 'VID_evidence.mp4' : 'IMG_evidence.jpg'),
      mimeType: asset.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      width: asset.width,
      height: asset.height,
      fileSize: asset.fileSize,
      duration: asset.duration,
      isVideo,
      uri: asset.uri,
    },
  };
}
