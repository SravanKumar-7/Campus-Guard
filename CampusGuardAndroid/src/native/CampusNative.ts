import { Alert, Linking, NativeModules, PermissionsAndroid, Platform, Share, Vibration } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { AudioMeta, MediaMeta } from '../types';

const NativeBridge = NativeModules.CampusNative as
  | {
      showNotification: (id: number, channelId: string, title: string, body: string, highPriority: boolean) => void;
      showOngoingNotification: (id: number, channelId: string, title: string, body: string, ongoing: boolean) => void;
      cancelNotification: (id: number) => void;
      startLiveLocationService: (title: string, body: string, sosId: string, apiUrl: string, authToken: string, apiKey: string) => void;
      updateLiveLocationService: (title: string, body: string) => void;
      stopLiveLocationService: () => void;
      startRingtone: () => void;
      stopRingtone: () => void;
      copyToClipboard: (label: string, text: string) => Promise<boolean>;
      openSmsComposer: (phonesCsv: string, message: string) => Promise<boolean>;
      sendSosSmsAll: (phones: string[], message: string) => Promise<{ sentCount: number; total: number; method: string }>;
      getFastLastKnownLocation: () => Promise<{ lat?: number; lng?: number; live: boolean }>;
      getHardwareLocationProof: () => Promise<{ lat?: number; lng?: number; accuracy?: number; live: boolean; isMock: boolean; nearbyBssids: string[]; capturedAt: number }>;
      analyzeCapturedMedia: (sourceUriOrDataUrl: string, isVideo: boolean) => Promise<{ mediaPhash: string; hasCameraExif: boolean; exifMake: string; exifModel: string; exifDate: string; mlLabels: Array<{ label: string; confidence: number }> }>;
      startAudioCapture: () => Promise<boolean>;
      stopAudioCapture: () => Promise<{ dataUrl: string; fileName: string; mimeType: string; durationMs: number; avgRms: number; peakAmplitude: number; silenceRatio: number; ambientNoiseDetected: boolean; motionVariance: number; capturedAt: number }>;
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

export async function requestSosPermissions(): Promise<{ location: boolean; sms: boolean }> {
  if (Platform.OS !== 'android') return { location: true, sms: true };
  try {
    const res = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
      PermissionsAndroid.PERMISSIONS.SEND_SMS,
    ]);
    return {
      location:
        res[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED ||
        res[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED,
      sms: res[PermissionsAndroid.PERMISSIONS.SEND_SMS] === PermissionsAndroid.RESULTS.GRANTED,
    };
  } catch {
    return { location: false, sms: false };
  }
}

export async function getFastCoords(): Promise<{ lat: number; lng: number; live: boolean }> {
  try {
    if (Platform.OS === 'android' && NativeBridge?.getFastLastKnownLocation) {
      const fast = await NativeBridge.getFastLastKnownLocation();
      if (fast?.live && typeof fast.lat === 'number' && typeof fast.lng === 'number') {
        return {
          lat: Number(fast.lat.toFixed(6)),
          lng: Number(fast.lng.toFixed(6)),
          live: true,
        };
      }
    }
  } catch {}
  return { lat: 17.3457, lng: 78.7214, live: false };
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

export const LIVE_LOCATION_NOTIF_ID = 9910;

export function startPersistentLiveLocationNotification(
  title: string,
  body: string,
  sosId = '',
  apiUrl = '',
  authToken = '',
  apiKey = ''
) {
  requestNotificationPermission().then((ok) => {
    if (!ok) return;
    if (Platform.OS === 'android' && NativeBridge?.startLiveLocationService) {
      NativeBridge.startLiveLocationService(title, body, sosId, apiUrl, authToken, apiKey);
    } else if (NativeBridge?.showOngoingNotification) {
      NativeBridge.showOngoingNotification(LIVE_LOCATION_NOTIF_ID, 'campusguard_updates', title, body, true);
    } else {
      NativeBridge?.showNotification(LIVE_LOCATION_NOTIF_ID, 'campusguard_updates', title, body, false);
    }
  });
}

export function updatePersistentLiveLocationNotification(title: string, body: string) {
  if (Platform.OS === 'android' && NativeBridge?.updateLiveLocationService) {
    NativeBridge.updateLiveLocationService(title, body);
  } else if (NativeBridge?.showOngoingNotification) {
    NativeBridge.showOngoingNotification(LIVE_LOCATION_NOTIF_ID, 'campusguard_updates', title, body, true);
  } else {
    NativeBridge?.showNotification(LIVE_LOCATION_NOTIF_ID, 'campusguard_updates', title, body, false);
  }
}

export function stopPersistentLiveLocationNotification() {
  if (Platform.OS === 'android' && NativeBridge?.stopLiveLocationService) {
    NativeBridge.stopLiveLocationService();
  }
  NativeBridge?.cancelNotification?.(LIVE_LOCATION_NOTIF_ID);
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

function encodeUtf8Base64(text: string): string {
  const bytes = unescape(encodeURIComponent(text));
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const c1 = bytes.charCodeAt(i);
    const c2 = i + 1 < bytes.length ? bytes.charCodeAt(i + 1) : NaN;
    const c3 = i + 2 < bytes.length ? bytes.charCodeAt(i + 2) : NaN;
    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | (isNaN(c2) ? 0 : c2 >> 4);
    const e3 = isNaN(c2) ? 64 : ((c2 & 15) << 2) | (isNaN(c3) ? 0 : c3 >> 6);
    const e4 = isNaN(c3) ? 64 : c3 & 63;
    output += chars.charAt(e1) + chars.charAt(e2) + chars.charAt(e3) + chars.charAt(e4);
  }
  return output;
}

export async function saveCsvFileToDownloads(
  fileName: string,
  csvContent: string
): Promise<{ ok: boolean; fileName: string; folder: string }> {
  const safeName = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  const withBom = `\uFEFF${csvContent}`;
  const dataUrl = `data:text/csv;base64,${encodeUtf8Base64(withBom)}`;
  return await saveDocumentToDownloadsNative(safeName, 'text/csv', dataUrl, '');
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

export async function sendSosSmsAll(
  phones: string[],
  message: string
): Promise<{ sentCount: number; total: number; method: string }> {
  const clean = phones.map((p) => p.replace(/[^0-9+]/g, '').trim()).filter(Boolean);
  if (!clean.length) return { sentCount: 0, total: 0, method: 'none' };
  try {
    if (Platform.OS === 'android' && NativeBridge?.sendSosSmsAll) {
      return await NativeBridge.sendSosSmsAll(clean, message);
    }
    const sep = clean.join(';');
    await Linking.openURL(`smsto:${encodeURIComponent(sep)}?body=${encodeURIComponent(message)}`);
    return { sentCount: 0, total: clean.length, method: 'composer' };
  } catch {
    return { sentCount: 0, total: clean.length, method: 'error' };
  }
}

export async function openSosSms(phones: string[], message: string) {
  await sendSosSmsAll(phones, message);
}

export async function pickImageAsDataUrl(source: 'camera' | 'gallery'): Promise<string | null> {
  const res = await pickMediaEvidence(source, 'photo');
  return res ? res.uri : null;
}

export async function getHardwareLocationProofNative(): Promise<{
  lat: number;
  lng: number;
  accuracy?: number;
  live: boolean;
  isMock: boolean;
  nearbyBssids: string[];
  capturedAt: number;
}> {
  try {
    if (Platform.OS === 'android' && NativeBridge?.getHardwareLocationProof) {
      const hw = await NativeBridge.getHardwareLocationProof();
      if (hw) {
        return {
          lat: typeof hw.lat === 'number' ? Number(hw.lat.toFixed(6)) : 17.3457,
          lng: typeof hw.lng === 'number' ? Number(hw.lng.toFixed(6)) : 78.7214,
          accuracy: hw.accuracy,
          live: Boolean(hw.live),
          isMock: Boolean(hw.isMock),
          nearbyBssids: Array.isArray(hw.nearbyBssids) ? hw.nearbyBssids : [],
          capturedAt: hw.capturedAt || Date.now(),
        };
      }
    }
  } catch {}
  const fallback = await getFastCoords();
  return { ...fallback, isMock: false, nearbyBssids: [], capturedAt: Date.now() };
}

export async function startLiveAudioCaptureNative(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const granted = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);
    if (granted[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] !== PermissionsAndroid.RESULTS.GRANTED) {
      Alert.alert('Microphone Needed', 'Please allow Microphone permission to record live audio evidence.');
      return false;
    }
    if (!NativeBridge?.startAudioCapture) {
      Alert.alert('APK Rebuild Needed', 'Live audio recorder & hardware sensors require the new CampusGuard APK build.');
      return false;
    }
    return await NativeBridge.startAudioCapture();
  } catch (e: any) {
    Alert.alert('Audio Error', e?.message || 'Unable to start audio capture');
    return false;
  }
}

export async function stopLiveAudioCaptureNative(): Promise<{ dataUrl: string; meta: AudioMeta } | null> {
  try {
    if (!NativeBridge?.stopAudioCapture) return null;
    const [aud, hw] = await Promise.all([
      NativeBridge.stopAudioCapture(),
      getHardwareLocationProofNative(),
    ]);
    return {
      dataUrl: aud.dataUrl,
      meta: {
        fileName: aud.fileName,
        mimeType: aud.mimeType,
        durationMs: aud.durationMs,
        avgRms: aud.avgRms,
        peakAmplitude: aud.peakAmplitude,
        silenceRatio: aud.silenceRatio,
        ambientNoiseDetected: aud.ambientNoiseDetected,
        motionVariance: aud.motionVariance,
        capturedAt: aud.capturedAt,
        location: { lat: hw.lat, lng: hw.lng, live: hw.live, isMock: hw.isMock },
      },
    };
  } catch {
    return null;
  }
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

  const analyzeTarget = asset.uri || uri;
  const [hw, mlAndExif] = await Promise.all([
    getHardwareLocationProofNative(),
    (async () => {
      try {
        if (Platform.OS === 'android' && NativeBridge?.analyzeCapturedMedia) {
          return await NativeBridge.analyzeCapturedMedia(analyzeTarget, isVideo);
        }
      } catch {}
      return null;
    })(),
  ]);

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
      captureSource: source === 'camera' ? (isVideo ? 'LIVE_VIDEO' : 'LIVE_CAMERA') : 'GALLERY',
      capturedAt: Date.now(),
      mediaPhash: mlAndExif?.mediaPhash || undefined,
      hasCameraExif: mlAndExif?.hasCameraExif || false,
      exifMake: mlAndExif?.exifMake || undefined,
      exifModel: mlAndExif?.exifModel || undefined,
      exifDate: mlAndExif?.exifDate || undefined,
      mlLabels: mlAndExif?.mlLabels || [],
      nearbyBssids: hw.nearbyBssids,
      location: {
        lat: hw.lat,
        lng: hw.lng,
        live: hw.live,
        isMock: hw.isMock,
        accuracy: hw.accuracy,
      },
    },
  };
}
