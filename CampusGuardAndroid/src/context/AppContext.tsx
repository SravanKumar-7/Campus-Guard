import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AdminChatMsg,
  AdminDelegation,
  AdminPane,
  AudioMeta,
  BootstrapPayload,
  CollegeInfo,
  CoordPane,
  EmergencyBroadcast,
  MediaMeta,
  OfflineQueuedReport,
  QuestionPaper,
  Report,
  RidePool,
  SosAlert,
  StaffMember,
  StudentScreen,
  StudentUser,
  TrustedContact,
  UserRole,
} from '../types';
import {
  APP_VERSION_CODE,
  CAMPUSES,
  COLLEGE_NAME,
  DEFAULT_WINGS,
  LOCS,
  campusOf,
  triageIssue,
  verifyEvidenceAuthenticity,
} from '../constants/campusData';
import {
  ADMIN_HASHES,
  OFFLINE_COLLEGES,
  OFFLINE_STAFF,
  OFFLINE_STUDENTS,
  createInitialOfflineBootstrap,
  sha256,
} from '../services/offlineSeed';
import { SUPABASE_PUBLISHABLE_KEY, apiRequest, getApiBaseUrl, getAuthToken, initApiConfig, setAuthToken } from '../services/api';
import { COLORS, DARK_COLORS, ThemePalette } from '../constants/theme';
import { ThemeUIContext } from '../components/UI';
import {
  confirmOtaHealthy,
  downloadAndApplyOta,
  getCurrentCoords,
  getFastCoords,
  getOtaInfo,
  requestSosPermissions,
  restartAppNative,
  sendSosSmsAll,
  showLocalNotification,
  startIncomingRingtone,
  startPersistentLiveLocationNotification,
  stopIncomingRingtone,
  stopPersistentLiveLocationNotification,
  updatePersistentLiveLocationNotification,
  vibratePulse,
} from '../native/CampusNative';

const CACHE_KEY = 'campusguard.cache.v2';
const OFFLINE_OUTBOX_KEY = 'campusguard.offline_report_outbox.v1';
const collegeCacheKey = (code: string) => `campusguard.college.v2.${code.toUpperCase()}`;

interface AppContextValue {
  ready: boolean;
  online: boolean;
  colleges: CollegeInfo[];
  selectedCollege: CollegeInfo;
  selectCollege: (c: CollegeInfo) => void;
  refreshColleges: () => Promise<void>;
  refreshBootstrap: () => Promise<boolean>;
  data: BootstrapPayload;
  role: UserRole | null;
  staffId: string | null;
  studentScreen: StudentScreen;
  setStudentScreen: (s: StudentScreen) => void;
  coordPane: CoordPane;
  setCoordPane: (p: CoordPane) => void;
  adminPane: AdminPane;
  setAdminPane: (p: AdminPane) => void;
  blockFilter: string | null;
  setBlockFilter: (b: string | null) => void;
  selectedMod: string;
  setSelectedMod: (m: string) => void;
  lastCreatedReportId: string | null;
  setLastCreatedReportId: (id: string | null) => void;
  lastSos: SosAlert | null;
  liveLocation: boolean;
  toggleLiveLocation: (val: boolean) => void;
  darkMode: boolean;
  toggleDarkMode: (val?: boolean) => void;
  themeColors: ThemePalette;
  clearLocalCache: () => Promise<void>;
  anonDefault: boolean;
  toggleAnonDefault: (val: boolean) => void;
  // Walk
  walkDuration: number;
  setWalkDuration: (m: number) => void;
  walkContact: string;
  walkEnd: number;
  walkSecondsLeft: number;
  startSafeWalk: (contactName: string) => void;
  extendSafeWalk: () => void;
  finishSafeWalk: () => void;
  // Safe Call
  callDelay: number;
  setCallDelay: (s: number) => void;
  callCaller: string;
  setCallCaller: (name: string) => void;
  callAlertFriends: boolean;
  toggleCallAlertFriends: (v: boolean) => void;
  callState: null | 'wait' | 'ring' | 'talk';
  callTalkSeconds: number;
  callAlertLog: { time: number; to: string[]; msg: string; firstPh: string } | null;
  clearCallAlertLog: () => void;
  startSafeCall: (caller: string, delaySec: number) => void;
  acceptSafeCall: () => void;
  endSafeCall: () => void;
  // Toast & modals
  toastMsg: string | null;
  showToast: (msg: string, ms?: number) => void;
  previewPhoto: string | null;
  setPreviewPhoto: (uri: string | null) => void;
  // Actions
  sendStudentOtp: (collegeCode: string, mobile: string, sid: string) => Promise<{ ok: boolean; debugOtp?: string }>;
  verifyStudentOtp: (collegeCode: string, mobile: string, sid: string, otp: string) => Promise<boolean>;
  loginCoordinator: (collegeCode: string, cid: string, password: string) => Promise<boolean>;
  loginAdmin: (collegeCode: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  updateStudentProfile: (updates: Partial<StudentUser>) => Promise<boolean>;
  submitReport: (payload: {
    mod: string;
    type: string;
    text: string;
    loc: string;
    anon: boolean;
    photo: string | null;
    mediaMeta?: MediaMeta | null;
    audioData?: string | null;
    audioMeta?: AudioMeta | null;
  }) => Promise<Report | null>;
  // Carpool & Bikepool
  createRidePool: (payload: {
    mode: 'Car' | 'Bike';
    fromLoc: string;
    toLoc: string;
    departureTime: string;
    seatsTotal: number;
    vehicleInfo: string;
    notes: string;
  }) => Promise<boolean>;
  joinRidePool: (id: string) => Promise<void>;
  leaveRidePool: (id: string) => Promise<void>;
  completeRidePool: (id: string) => Promise<void>;
  deleteRidePool: (id: string) => Promise<void>;
  // SmartLib Materials (Coordinators & Admins upload; Students view & download)
  uploadQuestionPaper: (payload: {
    subjectCode: string;
    subjectName: string;
    department: string;
    semester: string;
    examYear: string;
    examType?: string;
    docType: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    fileUrl?: string;
    fileData?: string;
    summaryTopics: string;
  }) => Promise<boolean>;
  deleteQuestionPaper: (id: string) => Promise<void>;
  downloadQuestionPaper: (id: string) => Promise<void>;
  // Emergency Broadcasts & Admin Verification
  activeEmergencyPopup: EmergencyBroadcast | null;
  dismissEmergencyPopup: (id: string) => void;
  approveReportBroadcast: (reportId: string) => Promise<void>;
  rejectReportBroadcast: (reportId: string) => Promise<void>;
  resolveEmergencyBroadcast: (broadcastId: string) => Promise<void>;
  triggerSos: (prefix?: string, customName?: string, customTargets?: string[]) => Promise<void>;
  resendSosLocation: () => Promise<void>;
  resolveSos: (id: string) => Promise<void>;
  addContact: (name: string, ph: string, rel: string) => Promise<boolean>;
  deleteContact: (index: number, id?: number | string) => Promise<void>;
  bookCounselling: (slot: string | null) => Promise<void>;
  markNotificationRead: (id?: string) => Promise<void>;
  dismissAnnouncement: () => Promise<void>;
  // Coordinator & Admin report actions
  acknowledgeReport: (id: string) => Promise<void>;
  updateReportProgress: (id: string, text: string, resolve: boolean) => Promise<boolean>;
  escalateReport: (id: string) => Promise<void>;
  sendReportChat: (id: string, text: string) => Promise<void>;
  rateReport: (id: string, stars: number) => Promise<void>;
  adminPatchReport: (id: string, patch: { status?: string; assignedTo?: string; assignedIds?: string[] }) => Promise<void>;
  markReportSpam: (id: string, isSpam: boolean, reason?: string) => Promise<void>;
  flagRideSpam: (id: string) => Promise<void>;
  flagPaperSpam: (id: string) => Promise<void>;
  rebalanceCases: () => Promise<void>;
  addCoordinator: (name: string, roleTitle: string, ph: string, mod: string) => Promise<void>;
  removeCoordinator: (id: string) => Promise<void>;
  addWing: (name: string, icon: string, typesCsv: string) => Promise<void>;
  setRoutingRule: (ruleKey: string, staffId: string) => Promise<void>;
  publishAnnouncement: (text: string) => Promise<boolean>;
  exportCsv: () => Promise<string>;
  askAdminAi: (query: string) => Promise<void>;
  adminChatMsgs: AdminChatMsg[];
  otaVersion: number;
  availableUpdate: {
    kind: 'ota' | 'apk';
    versionCode: number;
    versionName: string;
    otaVersionCode?: number;
    bundleUrl?: string;
    sha256?: string;
    apkUrl?: string;
    notes: string;
    forceUpdate: boolean;
  } | null;
  applyingUpdate: boolean;
  dismissAppUpdate: () => void;
  checkAppUpdate: (manual?: boolean) => Promise<void>;
  applyAvailableUpdate: () => Promise<void>;
  offlineQueueCount: number;
  flushOfflineReportOutbox: () => Promise<number>;
  impersonatingTempAdmin: boolean;
  setImpersonatingTempAdmin: (v: boolean) => void;
  toggleCoordinatorLeave: (onLeave: boolean, days?: number, reason?: string) => Promise<boolean>;
  adminSetCoordinatorLeave: (
    staffId: string,
    leaveApproved: boolean,
    onLeave: boolean,
    days?: number,
    leaveReason?: string
  ) => Promise<boolean>;
  adminSetDelegation: (payload: {
    active: boolean;
    staffId?: string;
    allowedFeatures?: AdminPane[];
    days?: number;
  }) => Promise<boolean>;
  requestUrgentReassign: (reportId: string, reason?: string) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(false);
  const [colleges, setColleges] = useState<CollegeInfo[]>(OFFLINE_COLLEGES);
  const [selectedCollege, setSelectedCollege] = useState<CollegeInfo>(OFFLINE_COLLEGES[0]);
  const [data, setData] = useState<BootstrapPayload>(() => createInitialOfflineBootstrap());
  const [role, setRole] = useState<UserRole | null>(null);
  const [staffId, setStaffId] = useState<string | null>(null);

  const [studentScreen, setStudentScreen] = useState<StudentScreen>('home');
  const [coordPane, setCoordPane] = useState<CoordPane>('inbox');
  const [adminPane, setAdminPane] = useState<AdminPane>('overview');
  const [blockFilter, setBlockFilter] = useState<string | null>(null);
  const [selectedMod, setSelectedMod] = useState<string>('green');
  const [lastCreatedReportId, setLastCreatedReportId] = useState<string | null>(null);

  const [lastSos, setLastSos] = useState<SosAlert | null>(null);
  const [liveLocation, setLiveLocation] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [anonDefault, setAnonDefault] = useState(false);

  // Safe Walk
  const [walkDuration, setWalkDuration] = useState(5);
  const [walkContact, setWalkContact] = useState('');
  const [walkEnd, setWalkEnd] = useState(0);
  const [walkSecondsLeft, setWalkSecondsLeft] = useState(0);

  // Safe Call
  const [callDelay, setCallDelay] = useState(5);
  const [callCaller, setCallCaller] = useState('Mom');
  const [callAlertFriends, setCallAlertFriends] = useState(true);
  const [callState, setCallState] = useState<null | 'wait' | 'ring' | 'talk'>(null);
  const [callTalkSeconds, setCallTalkSeconds] = useState(0);
  const [callAlertLog, setCallAlertLog] = useState<{
    time: number;
    to: string[];
    msg: string;
    firstPh: string;
  } | null>(null);

  // UI Helpers
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [dismissedBroadcastIds, setDismissedBroadcastIds] = useState<string[]>([]);
  const [otaVersion, setOtaVersion] = useState(0);
  const [availableUpdate, setAvailableUpdate] = useState<AppContextValue['availableUpdate']>(null);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [impersonatingTempAdmin, setImpersonatingTempAdmin] = useState(false);
  const flushingOutboxRef = useRef(false);
  const [adminChatMsgs, setAdminChatMsgs] = useState<AdminChatMsg[]>([
    {
      f: 'ai',
      t: 'Hello Admin! Ask me anything about campus reports, high-priority cases, block hotspots, or coordinator workloads.',
    },
  ]);

  const toastTimer = useRef<any>(null);
  const callTimer = useRef<any>(null);
  const callTalkTimer = useRef<any>(null);
  const liveLocTimer = useRef<any>(null);
  const liveNetLostRef = useRef<boolean>(false);
  const lastKnownCoordsRef = useRef<{ lat: number; lng: number; live: boolean }>({
    lat: 17.3457,
    lng: 78.7214,
    live: false,
  });
  const offlineOtpRef = useRef<string | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifBaselineReadyRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string, ms = 2800) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), ms);
  }, []);

  const syncNotificationTray = useCallback((boot: BootstrapPayload, popNewAlerts: boolean) => {
    const list = boot.notifications || [];
    if (!notifBaselineReadyRef.current || !popNewAlerts) {
      seenNotifIdsRef.current = new Set(list.map((n) => n.id));
      notifBaselineReadyRef.current = true;
      return;
    }
    const fresh = list.filter((n) => n.unread && !seenNotifIdsRef.current.has(n.id));
    for (const n of list) seenNotifIdsRef.current.add(n.id);
    if (fresh.length > 0) {
      const top = fresh[0];
      showLocalNotification(top.title, top.body, top.type?.toLowerCase().includes('emergency') || top.type?.toLowerCase().includes('sos'));
      if (fresh.length > 1) {
        showToast(`${fresh.length} new notifications arrived`);
      }
    }
  }, [showToast]);

  const persistState = useCallback(
    async (nextData: BootstrapPayload, nextRole: UserRole | null, nextStaffId: string | null) => {
      try {
        const colCode = nextData?.college?.code || 'GFIT';
        await Promise.all([
          AsyncStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ data: nextData, role: nextRole, staffId: nextStaffId })
          ),
          AsyncStorage.setItem(collegeCacheKey(colCode), JSON.stringify(nextData)),
        ]);
      } catch {}
    },
    []
  );

  const flushOfflineReportOutbox = useCallback(async (): Promise<number> => {
    if (flushingOutboxRef.current || role !== 'student') return 0;
    flushingOutboxRef.current = true;
    try {
      const raw = await AsyncStorage.getItem(OFFLINE_OUTBOX_KEY);
      const queue: OfflineQueuedReport[] = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(queue) || queue.length === 0) {
        setOfflineQueueCount(0);
        return 0;
      }
      const remaining: OfflineQueuedReport[] = [];
      let uploadedCount = 0;
      const uploadedPairs: Array<{ localId: string; serverReport: Report }> = [];
      const droppedLocalIds: string[] = [];

      for (const item of queue) {
        try {
          const res = await apiRequest<{ report: Report; assignedCoordinator: StaffMember | null }>('/reports', {
            method: 'POST',
            body: {
              mod: item.mod,
              type: item.type,
              text: item.text,
              loc: item.loc,
              anon: item.anon,
              photo: item.photo,
              mediaMeta: item.mediaMeta || null,
              audioData: item.audioData || null,
              audioMeta: item.audioMeta || null,
            },
            timeoutMs: 8000,
          });
          uploadedCount += 1;
          uploadedPairs.push({ localId: item.localId, serverReport: res.report });
        } catch (err: any) {
          if (err?.offline) {
            remaining.push(item);
          } else {
            // Rejected by server (e.g., duplicate/spam): remove stale local draft too
            droppedLocalIds.push(item.localId);
          }
        }
      }

      if (remaining.length > 0) {
        await AsyncStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(remaining));
      } else {
        await AsyncStorage.removeItem(OFFLINE_OUTBOX_KEY);
      }
      setOfflineQueueCount(remaining.length);

      if (uploadedPairs.length > 0 || droppedLocalIds.length > 0) {
        const removeSet = new Set([...uploadedPairs.map((p) => p.localId), ...droppedLocalIds]);
        setData((prev) => {
          const cleaned = prev.reports.filter((r) => !removeSet.has(r.id));
          const merged = [...uploadedPairs.map((p) => p.serverReport), ...cleaned];
          const nextBoot = { ...prev, reports: merged };
          persistState(nextBoot, role, staffId);
          return nextBoot;
        });
      }

      if (uploadedCount > 0) {
        showLocalNotification(
          '📤 Queued Report Uploaded',
          `${uploadedCount} offline report${uploadedCount > 1 ? 's' : ''} sent to server & removed from local offline storage.`,
          false
        );
        showToast(`${uploadedCount} offline report${uploadedCount > 1 ? 's' : ''} synced & cleared from device`);
      }
      return uploadedCount;
    } catch {
      return 0;
    } finally {
      flushingOutboxRef.current = false;
    }
  }, [persistState, role, showToast, staffId]);

  const loadOfflineCollegeData = useCallback(async (collegeCode: string): Promise<BootstrapPayload> => {
    const code = collegeCode.toUpperCase();
    const fresh = createInitialOfflineBootstrap(code);
    try {
      const raw = await AsyncStorage.getItem(collegeCacheKey(code));
      if (raw) {
        const parsed = JSON.parse(raw) as BootstrapPayload;
        if (parsed?.college?.code?.toUpperCase() === code) {
          const existingIds = new Set((parsed.staff || []).map((s) => s.id));
          const mergedStaff = [...(parsed.staff || []), ...fresh.staff.filter((s) => !existingIds.has(s.id))];
          const normalizedReports = (parsed.reports || []).map((r) => ({
            ...r,
            assignedIds: r.assignedIds && r.assignedIds.length ? r.assignedIds : r.to && r.to !== 'none' ? [r.to] : [],
          }));
          return { ...parsed, staff: mergedStaff, reports: normalizedReports };
        }
      }
    } catch {}
    return fresh;
  }, []);

  const refreshColleges = useCallback(async () => {
    try {
      const res = await apiRequest<{ colleges: CollegeInfo[] }>('/auth/colleges', { timeoutMs: 3000 });
      if (Array.isArray(res.colleges) && res.colleges.length) {
        setColleges(res.colleges);
        setOnline(true);
        setSelectedCollege((prev) => res.colleges.find((c) => c.code === prev.code) || res.colleges[0]);
      }
    } catch {}
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const { token } = await initApiConfig();
        const savedTheme = await AsyncStorage.getItem('campusguard.dark_mode');
        if (savedTheme === '1') setDarkMode(true);
        try {
          const outboxRaw = await AsyncStorage.getItem(OFFLINE_OUTBOX_KEY);
          const parsedOutbox = outboxRaw ? JSON.parse(outboxRaw) : [];
          if (Array.isArray(parsedOutbox)) setOfflineQueueCount(parsedOutbox.length);
        } catch {}
        const cachedRaw = await AsyncStorage.getItem(CACHE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed?.data) setData(parsed.data);
          if (parsed?.role) setRole(parsed.role);
          if (parsed?.staffId) setStaffId(parsed.staffId);
        }
        refreshColleges();
        if (token) {
          try {
            const boot = await apiRequest<BootstrapPayload>('/auth/me');
            setOnline(true);
            setData(boot);
            syncNotificationTray(boot, false);
            if (boot.colleges?.length) setColleges(boot.colleges);
            setRole(boot.role);
            setStaffId(boot.staffId || null);
            await persistState(boot, boot.role, boot.staffId || null);
          } catch {
            setOnline(false);
          }
        }
      } finally {
        setReady(true);
      }
    })();
  }, [persistState, refreshColleges]);

  const applyUpdate = useCallback(
    (updater: (prev: BootstrapPayload) => BootstrapPayload) => {
      setData((prev) => {
        const next = updater(prev);
        persistState(next, role, staffId);
        return next;
      });
    },
    [persistState, role, staffId]
  );

  const checkAppUpdate = useCallback(
    async (manual = false) => {
      try {
        const info = await getOtaInfo();
        setOtaVersion(info.otaVersionCode || 0);
        const binaryVer = info.binaryVersionCode || APP_VERSION_CODE;
        const res = await apiRequest<{
          versionCode: number;
          versionName: string;
          apkUrl: string;
          notes: string;
          forceUpdate: boolean;
          otaVersionCode?: number;
          otaMinBinary?: number;
          otaVersionName?: string;
          otaSha256?: string;
          otaNotes?: string;
          otaForceUpdate?: boolean;
          otaBundleUrl?: string | null;
        }>(`/app/version?binary=${binaryVer}&ota=${info.otaVersionCode || 0}`, { timeoutMs: 7000 });

        if (
          res?.otaVersionCode &&
          res.otaVersionCode > (info.otaVersionCode || 0) &&
          res.otaBundleUrl &&
          binaryVer >= (res.otaMinBinary || 0)
        ) {
          setAvailableUpdate({
            kind: 'ota',
            versionCode: res.otaVersionCode,
            versionName: res.otaVersionName || res.versionName || 'Live Update',
            otaVersionCode: res.otaVersionCode,
            bundleUrl: res.otaBundleUrl,
            sha256: res.otaSha256 || '',
            notes: res.otaNotes || res.notes || 'New improvements and fixes ready to apply.',
            forceUpdate: Boolean(res.otaForceUpdate),
          });
          return;
        }
        if (res?.versionCode && res.versionCode > binaryVer && res.apkUrl) {
          setAvailableUpdate({
            kind: 'apk',
            versionCode: res.versionCode,
            versionName: res.versionName,
            apkUrl: res.apkUrl,
            notes: res.notes || '',
            forceUpdate: Boolean(res.forceUpdate),
          });
          return;
        }
        if (manual) {
          showToast(
            info.otaVersionCode > 0
              ? `App is up to date (OTA #${info.otaVersionCode})`
              : `App is up to date (Build ${binaryVer})`
          );
        }
      } catch {
        if (manual) showToast('Could not reach update server right now');
      }
    },
    [showToast]
  );

  const applyAvailableUpdate = useCallback(async () => {
    if (!availableUpdate || applyingUpdate) return;
    if (availableUpdate.kind === 'apk') {
      if (availableUpdate.apkUrl) await Linking.openURL(availableUpdate.apkUrl);
      return;
    }
    if (!availableUpdate.bundleUrl || !availableUpdate.otaVersionCode) return;
    setApplyingUpdate(true);
    try {
      await downloadAndApplyOta(
        availableUpdate.bundleUrl,
        availableUpdate.otaVersionCode,
        availableUpdate.sha256 || '',
        SUPABASE_PUBLISHABLE_KEY
      );
      showToast('Live update installed! Restarting app...', 1800);
      setTimeout(() => restartAppNative(), 450);
    } catch (err: any) {
      showToast(err?.message || 'Could not apply live update');
      setApplyingUpdate(false);
    }
  }, [applyingUpdate, availableUpdate, showToast]);

  const silentSyncRef = useRef(false);

  const syncBootstrapQuietly = useCallback(async () => {
    if (!role || silentSyncRef.current) return;
    silentSyncRef.current = true;
    try {
      await flushOfflineReportOutbox();
      const boot = await apiRequest<BootstrapPayload>('/bootstrap', { timeoutMs: 8000 });
      setOnline(true);
      let mergedReports = boot.reports;
      try {
        const outboxRaw = await AsyncStorage.getItem(OFFLINE_OUTBOX_KEY);
        const queued: OfflineQueuedReport[] = outboxRaw ? JSON.parse(outboxRaw) : [];
        if (queued.length) {
          const stu = boot.user as StudentUser | null;
          const offlinePlaceholders: Report[] = queued.map((q) => ({
            id: q.localId,
            mod: q.mod,
            type: q.type,
            text: q.text,
            loc: q.loc,
            status: 'Received',
            time: q.createdAt,
            anon: q.anon,
            by: stu?.name || 'You',
            sid: stu?.sid || 'OFFLINE',
            mobile: stu?.mobile || '',
            photo: q.photo,
            to: 'none',
            escalated: false,
            p: 'Medium',
            tag: 'Queued Offline',
            lang: 'English',
            offlinePending: true,
            log: [{ by: 'system', t: 'Saved locally offline — waiting for internet reconnect.', time: q.createdAt, st: 'Queued' }],
            chat: [],
          }));
          mergedReports = [...offlinePlaceholders, ...boot.reports.filter((r) => !r.id.startsWith('OFFLINE_'))];
        }
      } catch {}
      const nextBoot = { ...boot, reports: mergedReports };
      setData(nextBoot);
      syncNotificationTray(nextBoot, true);
      await persistState(nextBoot, role, staffId);
    } catch {
    } finally {
      silentSyncRef.current = false;
    }
  }, [flushOfflineReportOutbox, persistState, role, staffId, syncNotificationTray]);

  useEffect(() => {
    if (!ready) return;
    confirmOtaHealthy();
    checkAppUpdate(false);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkAppUpdate(false);
        if (role) syncBootstrapQuietly();
      }
    });
    return () => sub.remove();
  }, [checkAppUpdate, ready, role, syncBootstrapQuietly]);

  useEffect(() => {
    if (!ready || !role) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        syncBootstrapQuietly();
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [ready, role, syncBootstrapQuietly]);

  const refreshBootstrap = useCallback(async (): Promise<boolean> => {
    try {
      await flushOfflineReportOutbox();
      const boot = await apiRequest<BootstrapPayload>('/bootstrap');
      setOnline(true);
      setData(boot);
      syncNotificationTray(boot, true);
      await persistState(boot, role, staffId);
      checkAppUpdate(false);
      return true;
    } catch {
      setOnline(false);
      return false;
    }
  }, [checkAppUpdate, persistState, role, staffId, syncNotificationTray]);

  // Persistent Live Location Notification + Background GPS & Internet Health Ticker
  useEffect(() => {
    if (liveLocTimer.current) clearInterval(liveLocTimer.current);
    const activeSharing = liveLocation || lastSos?.status === 'Active';
    if (!activeSharing) {
      liveNetLostRef.current = false;
      stopPersistentLiveLocationNotification();
      return;
    }

    startPersistentLiveLocationNotification(
      '📍 Sharing Live Location',
      'CampusGuard is actively sharing your live location with safety contacts. Stop anytime in the app.',
      lastSos?.status === 'Active' ? lastSos.id : '',
      getApiBaseUrl(),
      getAuthToken() || '',
      SUPABASE_PUBLISHABLE_KEY
    );

    liveLocTimer.current = setInterval(async () => {
      const coords = await getCurrentCoords();
      try {
        if (lastSos && lastSos.status === 'Active') {
          const res = await apiRequest<{ sos: SosAlert }>(`/sos/${lastSos.id}/location`, {
            method: 'PATCH',
            body: { lat: coords.lat, lng: coords.lng },
          });
          setLastSos(res.sos);
        } else {
          await apiRequest('/health', { timeoutMs: 4500 });
        }
        setOnline(true);
        if (liveNetLostRef.current) {
          liveNetLostRef.current = false;
          updatePersistentLiveLocationNotification(
            '📍 Sharing Live Location',
            'Back online · Sharing your live location with CampusGuard safety contacts.'
          );
          showLocalNotification(
            '📍 Live Location Resumed',
            'Internet connection restored. Live location updates are active again.',
            false
          );
        }
      } catch (err: any) {
        if (err?.offline || !online) {
          setOnline(false);
          if (!liveNetLostRef.current) {
            liveNetLostRef.current = true;
            updatePersistentLiveLocationNotification(
              '⚠️ Live Location Paused — No Internet',
              'Internet connection lost. Live location stopped updating and will resume once internet returns.'
            );
            showLocalNotification(
              '⚠️ Live Location Paused',
              'Your live location stopped updating because internet connection was lost.',
              true
            );
          }
        }
        if (lastSos && lastSos.status === 'Active') {
          setLastSos((prev) => (prev ? { ...prev, lat: coords.lat, lng: coords.lng, upd: Date.now() } : null));
        }
      }
    }, 5000);
    return () => {
      if (liveLocTimer.current) clearInterval(liveLocTimer.current);
    };
  }, [liveLocation, lastSos?.id, lastSos?.status]);

  const triggerSos = useCallback(
    async (prefix = 'S', customName?: string, customTargets?: string[]) => {
      const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
      const targets =
        customTargets || (data.contacts.length ? data.contacts.map((c) => c.name) : ['Campus Security']);
      if (!customTargets && !data.contacts.length) {
        showToast('Add at least one trusted contact first');
        return;
      }

      vibratePulse(240);

      // Grab instant cached GPS/network coords (< 5ms) without blocking on slow satellite lock
      let coords = lastKnownCoordsRef.current;
      const fast = await getFastCoords();
      if (fast.live) {
        coords = fast;
        lastKnownCoordsRef.current = fast;
      } else if (!coords.live) {
        // Fallback for older APK builds without getFastLastKnownLocation: brief 1.5s race
        try {
          const quick = await Promise.race([
            getCurrentCoords(),
            new Promise<{ lat: number; lng: number; live: boolean }>((r) =>
              setTimeout(() => r(coords), 1500)
            ),
          ]);
          if (quick.live) {
            coords = quick;
            lastKnownCoordsRef.current = quick;
          }
        } catch {}
      }

      const name = customName || stu.name || 'Student';
      const phones = data.contacts.map((c) => c.ph).filter(Boolean);
      const mapLink = `https://maps.google.com/?q=${coords.lat},${coords.lng}`;
      const smsMsg =
        prefix === 'W'
          ? `🚨 SAFE WALK ALERT: ${stu.name} (${data.college.name || COLLEGE_NAME}) did not check in on time! Live location: ${mapLink}`
          : prefix === 'SC'
            ? `🚨 SAFE CALL ALERT: ${stu.name} (${data.college.name || COLLEGE_NAME}) may need help! Live location: ${mapLink}`
            : `🚨 SOS from ${stu.name} at ${data.college.name || COLLEGE_NAME}! Live location: ${mapLink}`;

      // Dispatch SMS immediately to ALL trusted contacts in parallel with backend SOS save
      const smsPromise = phones.length
        ? sendSosSmsAll(phones, smsMsg)
        : Promise.resolve({ sentCount: 0, total: 0, method: 'none' });

      const apiPromise = apiRequest<{ sos: SosAlert }>('/sos', {
        method: 'POST',
        body: { lat: coords.lat, lng: coords.lng, targets, name, prefix },
      })
        .then((res) => {
          setOnline(true);
          return res.sos;
        })
        .catch(() => ({
          id: `${prefix}${Date.now() % 100000}`,
          time: Date.now(),
          upd: Date.now(),
          name,
          sid: stu.sid || 'VITS-USER',
          mobile: stu.mobile || '',
          lat: coords.lat,
          lng: coords.lng,
          to: targets,
          status: 'Active' as const,
        }));

      const [smsRes, created] = await Promise.all([smsPromise, apiPromise]);

      setLastSos(created);
      applyUpdate((prev) => ({
        ...prev,
        sos: [created, ...prev.sos],
        notifications: [
          {
            id: `N${Date.now()}`,
            type: 'Safety Alert',
            title: '🚨 Emergency SOS Sent',
            body: 'Your live location has been shared with Campus Security and your trusted contacts.',
            time: Date.now(),
            unread: true,
          },
          ...prev.notifications,
        ],
      }));

      if (smsRes.method === 'direct_sms' && smsRes.sentCount > 0) {
        showToast(`SOS sent instantly to ${smsRes.sentCount}/${smsRes.total} trusted contacts!`);
      } else if (phones.length) {
        showToast(`SOS active! Sharing location with ${phones.length} contact(s).`);
      } else {
        showToast('SOS Alert active with live location! Tap 112 if immediate danger.');
      }

      showLocalNotification(
        '🚨 SOS Alert Sent',
        smsRes.sentCount > 0
          ? `Shared live location with Campus Security and ${smsRes.sentCount} trusted contact(s).`
          : 'Shared your emergency alert with Campus Security and trusted contacts.',
        true
      );

      // Silently refine live GPS in background after SOS already fired (zero delay to user)
      getCurrentCoords()
        .then(async (fresh) => {
          if (!fresh.live) return;
          lastKnownCoordsRef.current = fresh;
          const moved =
            Math.abs(fresh.lat - coords.lat) > 0.0002 || Math.abs(fresh.lng - coords.lng) > 0.0002 || !coords.live;
          if (!moved) return;
          try {
            const upd = await apiRequest<{ sos: SosAlert }>(`/sos/${created.id}/location`, {
              method: 'PATCH',
              body: { lat: fresh.lat, lng: fresh.lng },
            });
            setLastSos(upd.sos);
          } catch {
            setLastSos((prev) => (prev && prev.id === created.id ? { ...prev, lat: fresh.lat, lng: fresh.lng } : prev));
          }
        })
        .catch(() => {});
    },
    [applyUpdate, data.college.name, data.contacts, data.user, showToast]
  );

  const resendSosLocation = useCallback(async () => {
    const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
    const phones = data.contacts.map((c) => c.ph).filter(Boolean);
    if (!phones.length) {
      showToast('Add trusted contacts first');
      return;
    }
    await requestSosPermissions();
    const fast = await getFastCoords();
    const coords = fast.live
      ? fast
      : lastSos
        ? { lat: lastSos.lat, lng: lastSos.lng, live: true }
        : lastKnownCoordsRef.current;
    const msg = `🚨 Live SOS Update from ${stu.name} (${data.college.name || COLLEGE_NAME}): https://maps.google.com/?q=${coords.lat},${coords.lng}`;
    const res = await sendSosSmsAll(phones, msg);
    if (res.method === 'direct_sms' && res.sentCount > 0) {
      showToast(`Updated live location sent to all ${res.sentCount} contacts!`);
    } else {
      showToast(`Location message prepared for ${phones.length} contact(s).`);
    }
  }, [data.college.name, data.contacts, data.user, lastSos, showToast]);

  // Safe Walk Countdown
  useEffect(() => {
    if (!walkEnd) {
      setWalkSecondsLeft(0);
      return;
    }
    const update = () => {
      const left = Math.round((walkEnd - Date.now()) / 1000);
      setWalkSecondsLeft(Math.max(0, left));
      if (left <= 0) {
        setWalkEnd(0);
        const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
        triggerSos('W', `${stu.name} (Safe Walk Timer Expired)`, [walkContact || 'Campus Security']);
        showToast(`Safe Walk timer expired! Alert sent to ${walkContact || 'security'}`);
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [walkEnd, walkContact, data.user, triggerSos, showToast]);

  const startSafeWalk = useCallback(
    (contactName: string) => {
      setWalkContact(contactName);
      setWalkEnd(Date.now() + (walkDuration || 5) * 60000);
      showToast(`${contactName} is now following your walk`);
    },
    [walkDuration, showToast]
  );

  const extendSafeWalk = useCallback(() => {
    setWalkEnd((prev) => (prev ? prev + 300000 : prev));
    showToast('Added 5 minutes');
  }, [showToast]);

  const finishSafeWalk = useCallback(() => {
    setWalkEnd(0);
    showToast('Arrival confirmed');
  }, [showToast]);

  // Safe Call
  const startSafeCall = useCallback(
    (caller: string, delaySec: number) => {
      const cleanCaller = caller.trim() || 'Mom';
      setCallCaller(cleanCaller);
      setCallDelay(delaySec);
      setCallState('wait');

      if (callAlertFriends) {
        const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
        const fallbackSecurityPh = data.staff[0]?.ph || '9111100001';
        const targets = data.contacts.length
          ? data.contacts
          : [{ name: 'Campus Security', ph: fallbackSecurityPh, rel: 'Security' }];
        const msg = `⚠️ Safe Call Alert: ${stu.name} (+91 ${stu.mobile}) triggered a Safe Call (${cleanCaller}) at ${data.college.name || COLLEGE_NAME} and may need help.`;
        setCallAlertLog({
          time: Date.now(),
          to: targets.map((c) => c.name),
          msg,
          firstPh: targets[0]?.ph || '',
        });
        triggerSos('SC', `${stu.name} (Safe Call Alert)`, targets.map((c) => c.name));
        showToast(`Safe Call scheduled (${delaySec}s) & friend alert sent`);
      } else {
        showToast(`Safe Call will ring in ${delaySec} seconds`);
      }

      if (callTimer.current) clearTimeout(callTimer.current);
      callTimer.current = setTimeout(() => {
        setCallState('ring');
        startIncomingRingtone();
        showLocalNotification('📞 Incoming Call', `${cleanCaller} is calling you`, true);
      }, delaySec * 1000);
    },
    [callAlertFriends, data.contacts, data.user, showToast, triggerSos]
  );

  const acceptSafeCall = useCallback(() => {
    stopIncomingRingtone();
    setCallState('talk');
    setCallTalkSeconds(0);
    if (callTalkTimer.current) clearInterval(callTalkTimer.current);
    const t0 = Date.now();
    callTalkTimer.current = setInterval(() => {
      setCallTalkSeconds(Math.round((Date.now() - t0) / 1000));
    }, 1000);
  }, []);

  const endSafeCall = useCallback(() => {
    if (callTimer.current) clearTimeout(callTimer.current);
    if (callTalkTimer.current) clearInterval(callTalkTimer.current);
    stopIncomingRingtone();
    setCallState(null);
    setCallTalkSeconds(0);
  }, []);

  // Auth Actions
  const sendStudentOtp = useCallback(
    async (collegeCode: string, mobile: string, sid: string) => {
      const code = collegeCode.trim().toUpperCase();
      const mb = mobile.trim();
      const id = sid.trim().toUpperCase();
      try {
        const res = await apiRequest<{ ok: boolean; debugOtp?: string }>('/auth/student/send-otp', {
          method: 'POST',
          body: { collegeCode: code, mobile: mb, sid: id },
        });
        setOnline(true);
        if (res.debugOtp) {
          showLocalNotification('CampusGuard OTP', `Your verification code is ${res.debugOtp}`, false);
        }
        showToast(
          res.debugOtp
            ? `OTP sent to your mobile (Verification Code: ${res.debugOtp})`
            : 'OTP sent to your registered mobile number',
          6000
        );
        return { ok: true, debugOtp: res.debugOtp };
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return { ok: false };
        }
        // Offline verification
        const col = colleges.find((c) => c.code.toUpperCase() === code);
        if (!col) {
          showToast('College code not found');
          return { ok: false };
        }
        if (!col.enabled || !col.services.student) {
          showToast(`Student login service is not enabled yet for ${col.name}`);
          return { ok: false };
        }
        if (!/^\d{10}$/.test(mb)) {
          showToast('Enter your 10-digit mobile number');
          return { ok: false };
        }
        if (!OFFLINE_STUDENTS.some((s) => s.collegeCode?.toUpperCase() === code && s.mobile === mb && s.sid.toUpperCase() === id)) {
          showToast(`No student found for ${col.name} with these details`);
          return { ok: false };
        }
        const genOtp = String(Math.floor(1000 + Math.random() * 9000));
        offlineOtpRef.current = genOtp;
        setOnline(false);
        showLocalNotification('CampusGuard OTP', `Your verification code is ${genOtp}`, false);
        showToast(`OTP sent to your mobile (Verification Code: ${genOtp})`, 6000);
        return { ok: true, debugOtp: genOtp };
      }
    },
    [colleges, showToast]
  );

  const verifyStudentOtp = useCallback(
    async (collegeCode: string, mobile: string, sid: string, otp: string) => {
      const colCode = collegeCode.trim().toUpperCase();
      const mb = mobile.trim();
      const id = sid.trim().toUpperCase();
      const code = otp.trim();
      try {
        const res = await apiRequest<{ token: string; bootstrap: BootstrapPayload }>('/auth/student/verify-otp', {
          method: 'POST',
          body: { collegeCode: colCode, mobile: mb, sid: id, otp: code },
        });
        await setAuthToken(res.token);
        setOnline(true);
        setData(res.bootstrap);
        syncNotificationTray(res.bootstrap, false);
        setRole('student');
        setStaffId(null);
        setStudentScreen('home');
        await persistState(res.bootstrap, 'student', null);
        return true;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const activeCol = colleges.find((c) => c.code.toUpperCase() === colCode);
        if (!activeCol) {
          showToast('College code not found');
          return false;
        }
        const stu = OFFLINE_STUDENTS.find(
          (s) => s.collegeCode?.toUpperCase() === colCode && s.mobile === mb && s.sid.toUpperCase() === id
        );
        const matchesOfflineOtp =
          (offlineOtpRef.current && code === offlineOtpRef.current) ||
          code === '1234' ||
          (stu ? sha256(`s|${stu.mobile}|${code}`) === stu.h : false);
        if (!stu || !matchesOfflineOtp) {
          showToast('Incorrect OTP or student details for this college');
          return false;
        }
        offlineOtpRef.current = null;
        const { h: _h, ...cleanStu } = stu;
        const collegeBoot = await loadOfflineCollegeData(activeCol.code);
        const nextBoot: BootstrapPayload = {
          ...collegeBoot,
          college: activeCol,
          user: { ...cleanStu, college: activeCol.name, collegeCode: activeCol.code },
          role: 'student' as UserRole,
        };
        setData(nextBoot);
        setRole('student');
        setStaffId(null);
        setStudentScreen('home');
        await persistState(nextBoot, 'student', null);
        return true;
      }
    },
    [colleges, loadOfflineCollegeData, persistState, showToast]
  );

  const loginCoordinator = useCallback(
    async (collegeCode: string, cid: string, password: string) => {
      const code = collegeCode.trim().toUpperCase();
      const cleanCid = cid.trim().toUpperCase();
      try {
        const res = await apiRequest<{ token: string; bootstrap: BootstrapPayload }>('/auth/coordinator/login', {
          method: 'POST',
          body: { collegeCode: code, cid: cleanCid, password },
        });
        await setAuthToken(res.token);
        setOnline(true);
        setData(res.bootstrap);
        syncNotificationTray(res.bootstrap, false);
        setRole('coordinator');
        setStaffId(res.bootstrap.staffId || null);
        setCoordPane('inbox');
        await persistState(res.bootstrap, 'coordinator', res.bootstrap.staffId || null);
        return true;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const col = colleges.find((c) => c.code.toUpperCase() === code);
        if (!col) {
          showToast('College code not found');
          return false;
        }
        if (!col.enabled || !col.services.coordinator) {
          showToast(`Coordinator login service is not enabled yet for ${col.name}`);
          return false;
        }
        const st = OFFLINE_STAFF.find((x) => x.collegeCode?.toUpperCase() === code && x.cid === cleanCid);
        if (!st || sha256(`k|${st.cid}|${password}`) !== st.pwh) {
          showToast('Invalid Coordinator ID or password for this college');
          return false;
        }
        const { pwh: _pwh, ...pub } = st;
        const collegeBoot = await loadOfflineCollegeData(col.code);
        const nextBoot = { ...collegeBoot, college: col, user: pub, role: 'coordinator' as UserRole, staffId: st.id };
        setData(nextBoot);
        setRole('coordinator');
        setStaffId(st.id);
        setCoordPane('inbox');
        await persistState(nextBoot, 'coordinator', st.id);
        return true;
      }
    },
    [colleges, loadOfflineCollegeData, persistState, showToast]
  );

  const loginAdmin = useCallback(
    async (collegeCode: string, password: string) => {
      const code = collegeCode.trim().toUpperCase();
      try {
        const res = await apiRequest<{ token: string; bootstrap: BootstrapPayload }>('/auth/admin/login', {
          method: 'POST',
          body: { collegeCode: code, password },
        });
        await setAuthToken(res.token);
        setOnline(true);
        setData(res.bootstrap);
        syncNotificationTray(res.bootstrap, false);
        setRole('admin');
        setStaffId(null);
        setAdminPane('overview');
        await persistState(res.bootstrap, 'admin', null);
        return true;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const col = colleges.find((c) => c.code.toUpperCase() === code);
        if (!col) {
          showToast('College code not found');
          return false;
        }
        if (!col.enabled || !col.services.admin) {
          showToast(`Admin login service is not enabled yet for ${col.name}`);
          return false;
        }
        const expectedHash = ADMIN_HASHES[code];
        const validPass = expectedHash ? sha256(`a|${code}|${password}`) === expectedHash : password === '1234';
        if (!validPass) {
          showToast('Invalid college code or password');
          return false;
        }
        const collegeBoot = await loadOfflineCollegeData(col.code);
        const nextBoot = {
          ...collegeBoot,
          college: col,
          user: { role: 'admin' as const, collegeCode: col.code, collegeName: col.name },
          role: 'admin' as UserRole,
        };
        setData(nextBoot);
        setRole('admin');
        setStaffId(null);
        setAdminPane('overview');
        await persistState(nextBoot, 'admin', null);
        return true;
      }
    },
    [colleges, loadOfflineCollegeData, persistState, showToast]
  );

  const logout = useCallback(async () => {
    endSafeCall();
    setWalkEnd(0);
    setLiveLocation(false);
    setLastSos(null);
    setImpersonatingTempAdmin(false);
    stopPersistentLiveLocationNotification();
    await setAuthToken(null);
    notifBaselineReadyRef.current = false;
    seenNotifIdsRef.current.clear();
    setRole(null);
    setStaffId(null);
    setStudentScreen('home');
    await persistState(data, null, null);
  }, [data, endSafeCall, persistState]);

  const updateStudentProfile = useCallback(
    async (updates: Partial<StudentUser>) => {
      try {
        const res = await apiRequest<{ user: StudentUser }>('/student/profile', {
          method: 'PUT',
          body: updates,
        });
        applyUpdate((prev) => ({ ...prev, user: res.user }));
        showToast('Profile details saved');
        return true;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        applyUpdate((prev) => ({ ...prev, user: { ...(prev.user as StudentUser), ...updates } }));
        showToast('Profile details saved');
        return true;
      }
    },
    [applyUpdate, showToast]
  );

  const submitReport = useCallback(
    async (payload: {
      mod: string;
      type: string;
      text: string;
      loc: string;
      anon: boolean;
      photo: string | null;
      mediaMeta?: MediaMeta | null;
      audioData?: string | null;
      audioMeta?: AudioMeta | null;
    }) => {
      const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
      try {
        const res = await apiRequest<{
          report: Report;
          assignedCoordinator: any;
          emergencyBroadcast?: EmergencyBroadcast | null;
        }>('/reports', {
          method: 'POST',
          body: { ...payload, anon: payload.mod === 'women' ? payload.anon : false },
        });
        applyUpdate((prev) => {
          const prevBroadcasts = prev.emergencyBroadcasts || [];
          const nextBroadcasts = res.emergencyBroadcast
            ? [
                res.emergencyBroadcast,
                ...prevBroadcasts.filter((b) => b.id !== res.emergencyBroadcast!.id),
              ]
            : prevBroadcasts;
          const nextNotifs = res.emergencyBroadcast
            ? [
                {
                  id: `N${Date.now()}`,
                  type: 'Emergency Broadcast',
                  title: `🚨 ${res.emergencyBroadcast.title}`,
                  body: `AI Evidence Verified (${res.emergencyBroadcast.aiConfidence}% real). Alert sent to all students.`,
                  time: Date.now(),
                  unread: true,
                },
                ...prev.notifications,
              ]
            : prev.notifications;

          return {
            ...prev,
            reports: [res.report, ...prev.reports],
            emergencyBroadcasts: nextBroadcasts,
            notifications: nextNotifs,
            stats: {
              ...prev.stats,
              totalReports: prev.stats.totalReports + 1,
            },
          };
        });
        if (res.emergencyBroadcast) {
          showLocalNotification(
            `🚨 Campus Alert: ${res.emergencyBroadcast.title}`,
            `AI Verified (${res.emergencyBroadcast.aiConfidence}% real). Alerting all campus members.`,
            true
          );
          setDismissedBroadcastIds((ids) => ids.filter((id) => id !== res.emergencyBroadcast!.id));
        }
        setLastCreatedReportId(res.report.id);
        setStudentScreen('mine');
        if (res.assignedCoordinator) {
          showToast(`AI assigned ${res.report.id} to ${res.assignedCoordinator.n}`);
        }
        syncBootstrapQuietly();
        return res.report;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return null;
        }
        const cleanText = payload.text.trim();
        const alphaLen = cleanText.replace(/[^a-zA-Z0-9]/g, '').length;
        const spamCheckReason =
          /(.)\1{5,}/.test(cleanText) || alphaLen < 6
            ? 'Looks like gibberish or test text. Please describe the real issue clearly.'
            : data.reports.filter((r) => r.sid === stu.sid && r.time >= Date.now() - 5 * 60 * 1000).length >= 3
              ? 'Too many reports in 5 minutes. Please wait before submitting another.'
              : data.reports.some(
                    (r) => r.sid === stu.sid && r.time >= Date.now() - 10 * 60 * 1000 && r.text.toLowerCase() === cleanText.toLowerCase()
                  )
                ? 'Duplicate report already submitted recently.'
                : null;
        if (spamCheckReason) {
          showToast(spamCheckReason);
          return null;
        }

        const tr = triageIssue(payload.mod, payload.type, payload.text);
        const location = payload.loc || LOCS[0];
        const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
        const matching = data.reports.filter(
          (r) =>
            r.loc === location &&
            r.status !== 'Resolved' &&
            r.time >= twoHoursAgo &&
            (r.mod === payload.mod ||
              r.type === payload.type ||
              (/fire|smoke|accident|spark|blast/i.test(`${r.type} ${r.text}`) &&
                /fire|smoke|accident|spark|blast/i.test(`${payload.type} ${payload.text}`)))
        );
        const clusterCount = matching.length + 1;
        const aiVerify = verifyEvidenceAuthenticity({
          type: payload.type,
          text: payload.text,
          photo: payload.photo,
          mediaMeta: payload.mediaMeta,
          clusterCount,
        });
        const finalPriority =
          clusterCount >= 2 || aiVerify.isCriticalEmergency || aiVerify.autoBroadcast ? 'High' : tr.p;
        const escalated = clusterCount >= 2 || aiVerify.autoBroadcast;
        const broadcastStatus: Report['broadcastStatus'] = aiVerify.autoBroadcast
          ? 'AUTO_AI_BROADCAST'
          : aiVerify.isCriticalEmergency || finalPriority === 'High' || clusterCount >= 2 || aiVerify.status === 'SUSPECTED_AI_FAKE'
            ? 'PENDING_ADMIN'
            : 'NONE';

        const now = Date.now();
        const rawTeam = data.staff.filter((s) => s.m === payload.mod);
        const activeTeam = rawTeam.filter((s) => !(s.onLeave && (!s.leaveUntil || s.leaveUntil > now)));
        const candidates = [...(activeTeam.length ? activeTeam : rawTeam)];
        const ruleTarget = data.rules[`${payload.mod}|${payload.type}`];
        candidates.sort((a, b) => {
          const oa = data.reports.filter((x) => (x.assignedIds?.includes(a.id) || x.to === a.id) && x.status !== 'Resolved').length;
          const ob = data.reports.filter((x) => (x.assignedIds?.includes(b.id) || x.to === b.id) && x.status !== 'Resolved').length;
          return oa - ob;
        });
        const assignedIds: string[] = [];
        const ruleStaff = ruleTarget ? data.staff.find((s) => s.id === ruleTarget) : null;
        if (ruleTarget && ruleTarget !== 'none' && ruleStaff && !(ruleStaff.onLeave && (!ruleStaff.leaveUntil || ruleStaff.leaveUntil > now))) {
          assignedIds.push(ruleTarget);
        }
        const desiredCount = finalPriority === 'High' || escalated ? 2 : 1;
        for (const c of candidates) {
          if (assignedIds.length >= desiredCount) break;
          if (!assignedIds.includes(c.id)) assignedIds.push(c.id);
        }
        const to = assignedIds[0] || 'none';
        const localId = `OFFLINE_${now}`;
        const queuedEntry: OfflineQueuedReport = {
          localId,
          collegeCode: data.college?.code || 'GFIT',
          mod: payload.mod,
          type: payload.type,
          text: cleanText,
          loc: location,
          anon: payload.mod === 'women' ? payload.anon : false,
          photo: payload.photo,
          mediaMeta: payload.mediaMeta || null,
          audioData: payload.audioData || null,
          audioMeta: payload.audioMeta || null,
          createdAt: now,
        };
        try {
          const prevRaw = await AsyncStorage.getItem(OFFLINE_OUTBOX_KEY);
          const prevQ: OfflineQueuedReport[] = prevRaw ? JSON.parse(prevRaw) : [];
          const nextQ = [queuedEntry, ...(Array.isArray(prevQ) ? prevQ : [])];
          await AsyncStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(nextQ));
          setOfflineQueueCount(nextQ.length);
        } catch {}

        const nr: Report = {
          id: localId,
          mod: payload.mod,
          type: payload.type,
          text: cleanText,
          loc: location,
          status: 'Received',
          time: now,
          anon: payload.mod === 'women' ? payload.anon : false,
          by: stu.name,
          sid: stu.sid,
          mobile: stu.mobile,
          photo: payload.photo,
          mediaMeta: payload.mediaMeta || null,
          mediaPhash: payload.mediaMeta?.mediaPhash || '',
          audioData: payload.audioData || null,
          audioMeta: payload.audioMeta || null,
          clusterCount,
          aiVerification: aiVerify,
          broadcastStatus,
          offlinePending: true,
          to,
          assignedIds,
          isSpam: false,
          spamReason: null,
          escalated,
          ...tr,
          p: finalPriority,
          log: [
            {
              by: 'system',
              t: 'Saved locally (offline). Will upload automatically and clear local copy when reconnected.',
              time: now,
              st: 'Queued Offline',
            },
          ],
          chat: [],
        };

        let newBroadcast: EmergencyBroadcast | null = null;
        if (broadcastStatus === 'AUTO_AI_BROADCAST') {
          newBroadcast = {
            id: `EB${now % 100000}`,
            reportId: nr.id,
            title: `${nr.type} at ${nr.loc}`,
            description: nr.text,
            loc: nr.loc,
            campus: campusOf(nr.loc),
            wing: nr.mod,
            severity: 'High',
            reportCount: clusterCount,
            aiVerified: true,
            aiConfidence: aiVerify.confidence,
            aiReason: aiVerify.reason,
            verifiedBy: 'AI_EVIDENCE_ENGINE',
            mediaUrl: nr.photo,
            status: 'ACTIVE',
            createdAt: now,
          };
          showLocalNotification(
            `🚨 Campus Alert: ${newBroadcast.title}`,
            `AI Evidence Verified (${aiVerify.confidence}% real). Alerting all students & security.`,
            true
          );
        }

        const offlineNotifs = [
          {
            id: `NS_${now}`,
            type: 'Report Submitted',
            title: `Report ${nr.id} Received`,
            body: `${nr.type} at ${nr.loc} was assigned to ${assignedIds.length} coordinator(s).`,
            time: now,
            unread: true,
            targetRole: 'student',
            targetId: stu.sid,
          },
          ...assignedIds.map((cid, idx) => ({
            id: `NC_${now}_${idx}`,
            type: 'New Assigned Report',
            title: `New ${nr.p} Case: ${nr.id}`,
            body: `${nr.type} at ${nr.loc}: ${nr.text.slice(0, 70)}`,
            time: now,
            unread: true,
            targetRole: 'coordinator',
            targetId: cid,
          })),
          {
            id: `NA_${now}`,
            type: 'New Campus Report',
            title: `${nr.p} Report ${nr.id}`,
            body: `${nr.type} at ${nr.loc} assigned to ${assignedIds.join(', ') || 'wing queue'}.`,
            time: now,
            unread: true,
            targetRole: 'admin',
            targetId: 'admin',
          },
        ];
        if (newBroadcast) {
          offlineNotifs.unshift({
            id: `NEB_${now}`,
            type: 'Emergency Broadcast',
            title: `🚨 ${newBroadcast.title}`,
            body: `AI verified real evidence (${aiVerify.confidence}%). Broadcasted to all students.`,
            time: now,
            unread: true,
            targetRole: 'all',
            targetId: '',
          });
        }

        applyUpdate((prev) => ({
          ...prev,
          reports: [nr, ...prev.reports.map((r) => (matching.some((m) => m.id === r.id) ? { ...r, clusterCount, p: 'High' as const, escalated: true } : r))],
          emergencyBroadcasts: newBroadcast
            ? [newBroadcast, ...(prev.emergencyBroadcasts || [])]
            : prev.emergencyBroadcasts || [],
          notifications: [...offlineNotifs, ...prev.notifications],
          notes: assignedIds.length
            ? [
                ...assignedIds.map((cid) => ({
                  id: nr.id,
                  to: cid,
                  time: now,
                  txt: `${nr.type} at ${nr.loc}: ${nr.text.slice(0, 80)} · Priority: ${nr.p}`,
                })),
                ...prev.notes,
              ]
            : prev.notes,
        }));
        setLastCreatedReportId(nr.id);
        setStudentScreen('mine');
        showLocalNotification(
          '📥 Saved Offline (Will Auto-Upload)',
          `Report saved on phone. As soon as internet reconnects, it will upload and delete from local storage.`,
          false
        );
        showToast('Offline: saved locally — auto-sends on reconnect');
        return nr;
      }
    },
    [applyUpdate, data.reports, data.rules, data.staff, data.user, showToast]
  );

  // Carpooling & Bikepooling
  const createRidePool = useCallback(
    async (payload: {
      mode: 'Car' | 'Bike';
      fromLoc: string;
      toLoc: string;
      departureTime: string;
      seatsTotal: number;
      vehicleInfo: string;
      notes: string;
    }) => {
      if (!payload.fromLoc.trim() || !payload.toLoc.trim() || !payload.departureTime.trim()) {
        showToast('Enter pickup, destination, and departure time');
        return false;
      }
      const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
      try {
        const res = await apiRequest<{ ride: RidePool }>('/rides', { method: 'POST', body: payload });
        applyUpdate((prev) => ({ ...prev, ridePools: [res.ride, ...(prev.ridePools || [])] }));
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const now = Date.now();
        const ride: RidePool = {
          id: `RP${now % 100000}`,
          studentSid: stu.sid,
          driverName: stu.name,
          driverMobile: stu.mobile,
          mode: payload.mode,
          fromLoc: payload.fromLoc.trim(),
          toLoc: payload.toLoc.trim(),
          departureTime: payload.departureTime.trim(),
          seatsTotal: payload.seatsTotal,
          seatsLeft: payload.seatsTotal,
          vehicleInfo: payload.vehicleInfo.trim(),
          notes: payload.notes.trim(),
          status: 'Open',
          passengers: [],
          createdAt: now,
        };
        applyUpdate((prev) => ({ ...prev, ridePools: [ride, ...(prev.ridePools || [])] }));
      }
      showToast(`${payload.mode} pool ride posted!`);
      return true;
    },
    [applyUpdate, data.user, showToast]
  );

  const joinRidePool = useCallback(
    async (id: string) => {
      const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
      try {
        const res = await apiRequest<{ ride: RidePool }>(`/rides/${id}/join`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) => (r.id === id ? res.ride : r)),
        }));
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return;
        }
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) => {
            if (r.id !== id || r.seatsLeft <= 0 || r.passengers.some((p) => p.sid === stu.sid)) return r;
            const nextLeft = r.seatsLeft - 1;
            return {
              ...r,
              seatsLeft: nextLeft,
              status: nextLeft <= 0 ? 'Full' : 'Open',
              passengers: [...r.passengers, { sid: stu.sid, name: stu.name, mobile: stu.mobile }],
            };
          }),
        }));
      }
      showToast('Seat reserved! Connect with the rider via Call or WhatsApp.');
    },
    [applyUpdate, data.user, showToast]
  );

  const leaveRidePool = useCallback(
    async (id: string) => {
      const stu = (data.user as StudentUser) || OFFLINE_STUDENTS[0];
      try {
        const res = await apiRequest<{ ride: RidePool }>(`/rides/${id}/leave`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) => (r.id === id ? res.ride : r)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) => {
            if (r.id !== id) return r;
            const nextPassengers = r.passengers.filter((p) => p.sid !== stu.sid);
            return {
              ...r,
              seatsLeft: Math.min(r.seatsTotal, r.seatsLeft + 1),
              status: 'Open',
              passengers: nextPassengers,
            };
          }),
        }));
      }
      showToast('Left ride pool');
    },
    [applyUpdate, data.user, showToast]
  );

  const completeRidePool = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ ride: RidePool }>(`/rides/${id}/complete`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) => (r.id === id ? res.ride : r)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) => (r.id === id ? { ...r, status: 'Completed' } : r)),
        }));
      }
      showToast('Ride marked as completed');
    },
    [applyUpdate, showToast]
  );

  const deleteRidePool = useCallback(
    async (id: string) => {
      try {
        await apiRequest(`/rides/${id}`, { method: 'DELETE' });
      } catch {}
      applyUpdate((prev) => ({
        ...prev,
        ridePools: (prev.ridePools || []).filter((r) => r.id !== id),
      }));
      showToast('Ride pool cancelled');
    },
    [applyUpdate, showToast]
  );

  // SmartLib Materials (Coordinator & Admin upload; Student view & download)
  const uploadQuestionPaper = useCallback(
    async (payload: {
      subjectCode: string;
      subjectName: string;
      department: string;
      semester: string;
      examYear: string;
      examType?: string;
      docType: string;
      fileName: string;
      mimeType: string;
      fileSize: number;
      fileUrl?: string;
      fileData?: string;
      summaryTopics: string;
    }) => {
      if (!payload.subjectCode.trim() || !payload.subjectName.trim()) {
        showToast('Enter subject code and subject name');
        return false;
      }
      if (!payload.fileData && !payload.fileUrl) {
        showToast('Please pick a document file or enter a file link');
        return false;
      }
      if (role === 'student') {
        showToast('Only Coordinators and Administration can upload materials');
        return false;
      }
      const actorName = role === 'admin' ? 'Administration' : (data.user as any)?.n || 'Coordinator';
      try {
        const res = await apiRequest<{ paper: QuestionPaper }>('/papers', { method: 'POST', body: payload });
        applyUpdate((prev) => ({
          ...prev,
          questionPapers: [res.paper, ...(prev.questionPapers || [])],
        }));
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const now = Date.now();
        const paper: QuestionPaper = {
          id: `SM${now % 100000}`,
          title: payload.subjectName.trim(),
          subjectCode: payload.subjectCode.trim().toUpperCase(),
          subjectName: payload.subjectName.trim(),
          department: payload.department.trim().toUpperCase(),
          semester: payload.semester.trim(),
          examYear: payload.examYear.trim() || '2025',
          examType: payload.examType?.trim() || payload.docType,
          docType: payload.docType,
          fileName: payload.fileName,
          mimeType: payload.mimeType || 'application/pdf',
          fileSize: payload.fileSize || 0,
          fileUrl: payload.fileUrl || null,
          fileData: payload.fileData || null,
          uploadedBy: actorName,
          uploaderSid: staffId || 'ADMIN',
          summaryTopics: payload.summaryTopics.trim(),
          questions: [],
          downloads: 0,
          createdAt: now,
        };
        applyUpdate((prev) => ({
          ...prev,
          questionPapers: [paper, ...(prev.questionPapers || [])],
        }));
      }
      showToast('Document published to SmartLib!');
      return true;
    },
    [applyUpdate, data.user, role, showToast, staffId]
  );

  const deleteQuestionPaper = useCallback(
    async (id: string) => {
      try {
        await apiRequest(`/papers/${id}`, { method: 'DELETE' });
      } catch {}
      applyUpdate((prev) => ({
        ...prev,
        questionPapers: (prev.questionPapers || []).filter((p) => p.id !== id),
      }));
      showToast('Material removed from SmartLib');
    },
    [applyUpdate, showToast]
  );

  const downloadQuestionPaper = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ paper: QuestionPaper }>(`/papers/${id}/download`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          questionPapers: (prev.questionPapers || []).map((p) => (p.id === id ? res.paper : p)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          questionPapers: (prev.questionPapers || []).map((p) =>
            p.id === id ? { ...p, downloads: (p.downloads || 0) + 1 } : p
          ),
        }));
      }
    },
    [applyUpdate]
  );

  // Admin Emergency Broadcast Approval / Reject / Resolve
  const approveReportBroadcast = useCallback(
    async (reportId: string) => {
      try {
        const res = await apiRequest<{ report: Report; emergencyBroadcast: EmergencyBroadcast }>(
          `/reports/${reportId}/approve-broadcast`,
          { method: 'POST' }
        );
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === reportId ? res.report : r)),
          emergencyBroadcasts: [res.emergencyBroadcast, ...(prev.emergencyBroadcasts || [])],
        }));
      } catch {
        const r = data.reports.find((x) => x.id === reportId);
        if (!r) return;
        const now = Date.now();
        const eb: EmergencyBroadcast = {
          id: `EB${now % 100000}`,
          reportId: r.id,
          title: `${r.type} at ${r.loc}`,
          description: r.text,
          loc: r.loc,
          campus: campusOf(r.loc),
          wing: r.mod,
          severity: 'High',
          reportCount: r.clusterCount || 1,
          aiVerified: Boolean(r.aiVerification?.isReal),
          aiConfidence: r.aiVerification?.confidence || 90,
          aiReason: r.aiVerification?.reason || 'Verified and approved by Administration.',
          verifiedBy: 'ADMIN_APPROVED',
          mediaUrl: r.photo,
          status: 'ACTIVE',
          createdAt: now,
        };
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((x) =>
            x.id === reportId ? { ...x, broadcastStatus: 'ADMIN_APPROVED', p: 'High', escalated: true } : x
          ),
          emergencyBroadcasts: [eb, ...(prev.emergencyBroadcasts || [])],
          notifications: [
            {
              id: `N${now}`,
              type: 'Emergency Broadcast',
              title: `🚨 Admin Alert: ${eb.title}`,
              body: `Verified by Administration. Alert broadcasted to all students.`,
              time: now,
              unread: true,
            },
            ...prev.notifications,
          ],
        }));
      }
      showToast('Incident approved and broadcasted to all students!');
    },
    [applyUpdate, data.reports, showToast]
  );

  const rejectReportBroadcast = useCallback(
    async (reportId: string) => {
      try {
        const res = await apiRequest<{ report: Report }>(`/reports/${reportId}/reject-broadcast`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === reportId ? res.report : r)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === reportId ? { ...r, broadcastStatus: 'DISMISSED' } : r)),
        }));
      }
      showToast('Broadcast request dismissed');
    },
    [applyUpdate, showToast]
  );

  const resolveEmergencyBroadcast = useCallback(
    async (broadcastId: string) => {
      try {
        await apiRequest(`/reports/broadcasts/${broadcastId}/resolve`, { method: 'POST' });
      } catch {}
      applyUpdate((prev) => ({
        ...prev,
        emergencyBroadcasts: (prev.emergencyBroadcasts || []).map((b) =>
          b.id === broadcastId ? { ...b, status: 'RESOLVED' } : b
        ),
      }));
      showToast('Emergency broadcast resolved');
    },
    [applyUpdate, showToast]
  );

  const activeEmergencyPopup =
    role === 'student'
      ? (data.emergencyBroadcasts || []).find(
          (b) => b.status === 'ACTIVE' && !dismissedBroadcastIds.includes(b.id)
        ) || null
      : null;

  const resolveSos = useCallback(
    async (id: string) => {
      try {
        await apiRequest(`/sos/${id}/resolve`, { method: 'POST', body: {} });
      } catch {}
      applyUpdate((prev) => ({
        ...prev,
        sos: prev.sos.map((s) => (s.id === id ? { ...s, status: 'Handled' } : s)),
      }));
      if (lastSos?.id === id) {
        setLastSos(null);
        setLiveLocation(false);
        stopPersistentLiveLocationNotification();
      }
      showToast('SOS alert marked handled');
    },
    [applyUpdate, lastSos, showToast]
  );

  const addContact = useCallback(
    async (name: string, ph: string, rel: string) => {
      if (!name.trim() || !/^\d{10}$/.test(ph.trim())) {
        showToast('Enter a valid name and 10-digit mobile number');
        return false;
      }
      if (data.contacts.length >= 6) {
        showToast('Maximum 6 contacts allowed');
        return false;
      }
      try {
        const res = await apiRequest<{ contacts: TrustedContact[] }>('/contacts', {
          method: 'POST',
          body: { name: name.trim(), ph: ph.trim(), rel },
        });
        applyUpdate((prev) => ({ ...prev, contacts: res.contacts }));
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        applyUpdate((prev) => ({
          ...prev,
          contacts: [...prev.contacts, { id: Date.now(), name: name.trim(), ph: ph.trim(), rel }],
        }));
      }
      showToast('Trusted contact added');
      requestSosPermissions().catch(() => {});
      return true;
    },
    [applyUpdate, data.contacts.length, showToast]
  );

  const deleteContact = useCallback(
    async (index: number, id?: number | string) => {
      if (id !== undefined) {
        try {
          const res = await apiRequest<{ contacts: TrustedContact[] }>(`/contacts/${id}`, { method: 'DELETE' });
          applyUpdate((prev) => ({ ...prev, contacts: res.contacts }));
          return;
        } catch {}
      }
      applyUpdate((prev) => {
        const next = [...prev.contacts];
        next.splice(index, 1);
        return { ...prev, contacts: next };
      });
    },
    [applyUpdate]
  );

  const bookCounselling = useCallback(
    async (slot: string | null) => {
      try {
        if (slot) {
          await apiRequest('/counselling/book', { method: 'POST', body: { slot } });
        } else {
          await apiRequest('/counselling/book', { method: 'DELETE' });
        }
      } catch {}
      applyUpdate((prev) => ({ ...prev, booking: slot }));
      if (slot) showToast('Counselling slot booked');
    },
    [applyUpdate, showToast]
  );

  const markNotificationRead = useCallback(
    async (id?: string) => {
      try {
        await apiRequest(id ? `/notifications/${id}/read` : '/notifications/read-all', { method: 'POST' });
      } catch {}
      applyUpdate((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (!id || n.id === id ? { ...n, unread: false } : n)),
      }));
      showToast(id ? 'Okay — Notification acknowledged' : 'All notifications marked as read');
    },
    [applyUpdate, showToast]
  );

  const dismissAnnouncement = useCallback(async () => {
    try {
      await apiRequest('/announcements/dismiss', { method: 'POST' });
    } catch {}
    applyUpdate((prev) => ({ ...prev, annDismissed: true }));
    showToast('Okay — Announcement acknowledged');
  }, [applyUpdate, showToast]);

  const acknowledgeReport = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ report: Report }>(`/reports/${id}/ack`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === id ? res.report : r)),
        }));
      } catch {
        const now = Date.now();
        applyUpdate((prev) => {
          const rep = prev.reports.find((x) => x.id === id);
          return {
            ...prev,
            reports: prev.reports.map((r) =>
              r.id === id
                ? {
                    ...r,
                    status: 'In review',
                    log: [
                      ...(r.log || []),
                      {
                        by: staffId || 'admin',
                        t: 'Okay — Coordinator acknowledged the report and started reviewing the issue.',
                        time: now,
                        st: 'In review',
                      },
                    ],
                  }
                : r
            ),
            notifications: rep
              ? [
                  {
                    id: `NACK_${now}`,
                    type: 'Report Acknowledged',
                    title: `Report ${id} In Review`,
                    body: 'A coordinator acknowledged your report and began reviewing it.',
                    time: now,
                    unread: true,
                    targetRole: 'student',
                    targetId: rep.sid,
                  },
                  ...prev.notifications,
                ]
              : prev.notifications,
          };
        });
      }
      showToast('Okay — Report acknowledged & moved to In review');
    },
    [applyUpdate, showToast, staffId]
  );

  const updateReportProgress = useCallback(
    async (id: string, text: string, resolve: boolean) => {
      if (text.trim().length < 4) {
        showToast('Please enter a brief update or resolution note first');
        return false;
      }
      const nextStatus = resolve ? 'Resolved' : 'In review';
      try {
        const res = await apiRequest<{ report: Report }>(`/reports/${id}/update`, {
          method: 'POST',
          body: { text: text.trim(), resolve },
        });
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === id ? res.report : r)),
        }));
      } catch {
        const now = Date.now();
        applyUpdate((prev) => {
          const rep = prev.reports.find((x) => x.id === id);
          return {
            ...prev,
            reports: prev.reports.map((r) =>
              r.id === id
                ? {
                    ...r,
                    status: nextStatus,
                    log: [...(r.log || []), { by: staffId || 'admin', t: text.trim(), time: now, st: nextStatus }],
                  }
                : r
            ),
            notifications: rep
              ? [
                  {
                    id: `NUPD_${now}`,
                    type: resolve ? 'Report Resolved' : 'Progress Update',
                    title: `${resolve ? 'Resolved' : 'Update'}: ${id}`,
                    body: text.trim().slice(0, 90),
                    time: now,
                    unread: true,
                    targetRole: 'student',
                    targetId: rep.sid,
                  },
                  ...prev.notifications,
                ]
              : prev.notifications,
          };
        });
      }
      showToast(resolve ? 'Issue marked as Resolved' : 'Progress update sent to student');
      return true;
    },
    [applyUpdate, showToast, staffId]
  );

  const escalateReport = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ report: Report }>(`/reports/${id}/escalate`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === id ? res.report : r)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) =>
            r.id === id
              ? {
                  ...r,
                  escalated: true,
                  p: 'High',
                  log: [
                    ...(r.log || []),
                    {
                      by: staffId || 'admin',
                      t: 'Escalated to Administration & Chief Security Officer for immediate intervention.',
                      time: Date.now(),
                      st: r.status,
                    },
                  ],
                }
              : r
          ),
        }));
      }
      showToast('Incident escalated to Administration & Chief Security');
    },
    [applyUpdate, showToast, staffId]
  );

  const sendReportChat = useCallback(
    async (id: string, text: string) => {
      if (!text.trim()) return;
      const target = data.reports.find((r) => r.id === id);
      if (target && !target.anon) {
        showToast('Chat is enabled only for anonymous reports');
        return;
      }
      if (target?.status === 'Resolved') {
        showToast('Report is solved — chat is disabled');
        return;
      }
      try {
        const res = await apiRequest<{ report: Report }>(`/reports/${id}/chat`, {
          method: 'POST',
          body: { text: text.trim() },
        });
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === id ? res.report : r)),
        }));
      } catch (err: any) {
        if (err && !err.offline) {
          showToast(err.message);
          return;
        }
        const meCoord = staffId ? data.staff.find((s) => s.id === staffId) : null;
        const senderName = role === 'student' ? 'Anonymous' : meCoord?.n || 'Coordinator';
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) =>
            r.id === id
              ? {
                  ...r,
                  chat: [
                    ...(r.chat || []),
                    {
                      f: senderName,
                      senderName,
                      senderRole: role === 'coordinator' ? 'coordinator' : 'student',
                      senderId: role === 'student' ? 'anonymous' : staffId || 'coordinator',
                      t: text.trim(),
                      time: Date.now(),
                    },
                  ],
                }
              : r
          ),
        }));
      }
      if (role !== 'student') showToast('Message sent to anonymous group');
    },
    [applyUpdate, data.reports, data.staff, role, showToast, staffId]
  );

  const rateReport = useCallback(
    async (id: string, stars: number) => {
      try {
        await apiRequest(`/reports/${id}/rate`, { method: 'POST', body: { rate: stars } });
      } catch {}
      applyUpdate((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === id ? { ...r, rate: stars } : r)),
      }));
      showToast('Thank you for your feedback');
    },
    [applyUpdate, showToast]
  );

  const adminPatchReport = useCallback(
    async (id: string, patch: { status?: string; assignedTo?: string; assignedIds?: string[] }) => {
      try {
        const res = await apiRequest<{ report: Report }>(`/reports/${id}`, { method: 'PATCH', body: patch });
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === id ? res.report : r)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => {
            if (r.id !== id) return r;
            const next = { ...r };
            if (patch.status) next.status = patch.status as any;
            if (Array.isArray(patch.assignedIds)) {
              const cleaned = Array.from(new Set(patch.assignedIds.filter((x) => x && x !== 'none')));
              next.assignedIds = cleaned;
              next.to = cleaned[0] || 'none';
              next.man = true;
            } else if (patch.assignedTo !== undefined) {
              const target = patch.assignedTo || 'none';
              next.to = target;
              next.assignedIds = target !== 'none' ? [target] : [];
              next.man = true;
            }
            return next;
          }),
        }));
      }
      showToast(
        patch.status
          ? 'Status updated'
          : Array.isArray(patch.assignedIds)
            ? patch.assignedIds.length
              ? `Assigned ${patch.assignedIds.length} coordinator(s)`
              : 'Unassigned'
            : patch.assignedTo
              ? 'Coordinator updated'
              : 'Unassigned'
      );
    },
    [applyUpdate, showToast]
  );

  const markReportSpam = useCallback(
    async (id: string, isSpam: boolean, reason?: string) => {
      try {
        const res = await apiRequest<{ report: Report }>(`/reports/${id}/mark-spam`, {
          method: 'POST',
          body: { isSpam, reason },
        });
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === id ? res.report : r)),
        }));
      } catch {
        const now = Date.now();
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) =>
            r.id === id
              ? {
                  ...r,
                  isSpam,
                  spamReason: isSpam ? reason || 'Marked as spam by reviewer' : null,
                  log: [
                    ...(r.log || []),
                    {
                      by: staffId || 'admin',
                      t: isSpam ? 'Marked as spam report.' : 'Restored from spam filter.',
                      time: now,
                      st: r.status,
                    },
                  ],
                }
              : r
          ),
        }));
      }
      showToast(isSpam ? 'Report marked as spam' : 'Report restored from spam');
    },
    [applyUpdate, showToast, staffId]
  );

  const flagRideSpam = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ ride: RidePool }>(`/rides/${id}/flag-spam`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) => (r.id === id ? res.ride : r)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          ridePools: (prev.ridePools || []).map((r) =>
            r.id === id ? { ...r, spamReports: (r.spamReports || 0) + 1 } : r
          ),
        }));
      }
      showToast('Ride flagged as spam for admin review');
    },
    [applyUpdate, showToast]
  );

  const flagPaperSpam = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ paper: QuestionPaper }>(`/papers/${id}/flag-spam`, { method: 'POST' });
        applyUpdate((prev) => ({
          ...prev,
          questionPapers: (prev.questionPapers || []).map((p) => (p.id === id ? res.paper : p)),
        }));
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          questionPapers: (prev.questionPapers || []).map((p) =>
            p.id === id ? { ...p, spamReports: (p.spamReports || 0) + 1 } : p
          ),
        }));
      }
      showToast('Question paper flagged as spam for admin review');
    },
    [applyUpdate, showToast]
  );

  const rebalanceCases = useCallback(async () => {
    try {
      await apiRequest('/admin/rebalance', { method: 'POST' });
      await refreshBootstrap();
      showToast('Open cases balanced across coordinators');
      return;
    } catch {}
    applyUpdate((prev) => {
      const nextReports = prev.reports.map((r) => ({ ...r }));
      let count = 0;
      for (const r of nextReports) {
        if (r.status !== 'Resolved' && !r.man) {
          const rule = prev.rules[`${r.mod}|${r.type}`];
          if (rule) {
            r.to = rule;
          } else {
            const team = prev.staff.filter((s) => s.m === r.mod);
            if (team.length) {
              team.sort(
                (a, b) =>
                  nextReports.filter((x) => x.to === a.id && x.status !== 'Resolved').length -
                  nextReports.filter((x) => x.to === b.id && x.status !== 'Resolved').length
              );
              r.to = team[0].id;
            }
          }
          count++;
        }
      }
      showToast(`${count} open cases balanced across coordinators`);
      return { ...prev, reports: nextReports };
    });
  }, [applyUpdate, refreshBootstrap, showToast]);

  const addCoordinator = useCallback(
    async (name: string, roleTitle: string, ph: string, mod: string) => {
      if (!name.trim() || !roleTitle.trim() || !/^\d{10}$/.test(ph.trim())) {
        showToast('Enter full name, role, and 10-digit mobile number');
        return;
      }
      try {
        const res = await apiRequest<{ cid: string; tempPassword: string; staff: any[] }>('/admin/staff', {
          method: 'POST',
          body: { name: name.trim(), role: roleTitle.trim(), ph: ph.trim(), mod },
        });
        applyUpdate((prev) => ({ ...prev, staff: res.staff }));
        showToast(`${name} added · ID ${res.cid} · Temp password ${res.tempPassword}`, 8000);
        return;
      } catch {}
      const cid = `CRD${Math.floor(100 + Math.random() * 900)}`;
      const tp = Math.random().toString(36).slice(2, 10);
      applyUpdate((prev) => ({
        ...prev,
        staff: [
          ...prev.staff,
          { id: `X${Date.now() % 100000}`, n: name.trim(), r: roleTitle.trim(), m: mod, ph: ph.trim(), cid, sos: false },
        ],
      }));
      showToast(`${name} added · Login ID ${cid} · Temporary password ${tp}`, 8000);
    },
    [applyUpdate, showToast]
  );

  const removeCoordinator = useCallback(
    async (id: string) => {
      try {
        const res = await apiRequest<{ staff: any[] }>(`/admin/staff/${id}`, { method: 'DELETE' });
        applyUpdate((prev) => ({ ...prev, staff: res.staff }));
        await refreshBootstrap();
      } catch {
        applyUpdate((prev) => ({
          ...prev,
          staff: prev.staff.filter((s) => s.id !== id),
          reports: prev.reports.map((r) => (r.to === id && r.status !== 'Resolved' ? { ...r, to: 'none' } : r)),
        }));
      }
      showToast('Coordinator removed and open cases reassigned');
    },
    [applyUpdate, refreshBootstrap, showToast]
  );

  const addWing = useCallback(
    async (name: string, icon: string, typesCsv: string) => {
      const types = typesCsv
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      if (!name.trim() || !types.length) {
        showToast('Enter wing name and at least one issue type');
        return;
      }
      try {
        const res = await apiRequest<{ wings: any }>('/admin/wings', {
          method: 'POST',
          body: { name: name.trim(), icon: icon.trim() || '📌', types },
        });
        applyUpdate((prev) => ({ ...prev, wings: res.wings }));
      } catch {
        const key = `x${Date.now() % 10000}`;
        const palette = ['#0d9488', '#ca8a04', '#9333ea', '#ea580c'];
        const c = palette[Object.keys(data.wings).length % 4];
        applyUpdate((prev) => ({
          ...prev,
          wings: {
            ...prev.wings,
            [key]: {
              key,
              n: name.trim(),
              s: `Reported to ${name.trim()}`,
              ic: icon.trim() || '📌',
              c,
              to: `${name.trim()} team`,
              types: [...types, 'Other'],
              act: 'Wing coordinator to inspect and respond promptly',
            },
          },
        }));
      }
      showToast(`${name.trim()} wing created`);
    },
    [applyUpdate, data.wings, showToast]
  );

  const setRoutingRule = useCallback(
    async (ruleKey: string, targetStaffId: string) => {
      try {
        const res = await apiRequest<{ rules: Record<string, string> }>('/admin/rules', {
          method: 'PUT',
          body: { ruleKey, staffId: targetStaffId },
        });
        applyUpdate((prev) => ({ ...prev, rules: res.rules }));
        await refreshBootstrap();
      } catch {
        applyUpdate((prev) => {
          const nextRules = { ...prev.rules };
          if (targetStaffId) nextRules[ruleKey] = targetStaffId;
          else delete nextRules[ruleKey];
          return { ...prev, rules: nextRules };
        });
      }
      showToast('Routing rule saved');
    },
    [applyUpdate, refreshBootstrap, showToast]
  );

  const publishAnnouncement = useCallback(
    async (text: string) => {
      if (!text.trim()) {
        showToast('Write the announcement text first');
        return false;
      }
      try {
        const res = await apiRequest<{ ann: { text: string; time: number } }>('/admin/announcements', {
          method: 'POST',
          body: { text: text.trim() },
        });
        applyUpdate((prev) => ({ ...prev, ann: res.ann, annDismissed: false }));
      } catch {
        const now = Date.now();
        applyUpdate((prev) => ({
          ...prev,
          ann: { text: text.trim(), time: now },
          annDismissed: false,
          notifications: [
            { id: `N${now}`, type: 'College Announcement', title: data.college.name || COLLEGE_NAME, body: text.trim(), time: now, unread: true },
            ...prev.notifications,
          ],
        }));
      }
      showToast('Announcement published to all students');
      return true;
    },
    [applyUpdate, showToast]
  );

  const exportCsv = useCallback(async () => {
    try {
      const res = await apiRequest<{ csv: string }>('/admin/export-csv');
      return res.csv;
    } catch {
      const wings = data.wings || DEFAULT_WINGS;
      const nm = (id: string) => data.staff.find((s) => s.id === id)?.n || 'Unassigned';
      const header = 'id,wing,issue,campus,block,priority,status,coordinator,reporter,time';
      const lines = data.reports.map((r) =>
        [
          r.id,
          wings[r.mod]?.n || r.mod,
          r.type,
          campusOf(r.loc),
          r.loc,
          r.p,
          r.status,
          nm(r.to),
          r.anon ? 'Anonymous' : r.by,
          new Date(r.time).toISOString(),
        ]
          .map((x) => `"${String(x).replace(/"/g, '')}"`)
          .join(',')
      );
      return [header, ...lines].join('\n');
    }
  }, [data.reports, data.staff, data.wings]);

  const askAdminAi = useCallback(
    async (query: string) => {
      const q = query.trim();
      if (!q) return;
      setAdminChatMsgs((prev) => [...prev, { f: 'usr', t: q }]);
      try {
        const res = await apiRequest<{ answer: string }>('/admin/ai-chat', { method: 'POST', body: { query: q } });
        setAdminChatMsgs((prev) => [...prev, { f: 'ai', t: res.answer }]);
        return;
      } catch {}

      const s = q.toLowerCase();
      const GUIDE = [
        { k: ['chat', 'whatsapp', 'anonymous', 'subhadra', 'group'], a: '💬 Anonymous Group Chat:\n• Enabled strictly on anonymous Subhadra Shakti reports.\n• Connects the Student ("Anonymous") and assigned Coordinator(s).\n• Disabled when Resolved, and saved read-only in Full History.' },
        { k: ['fake', 'ai detection', 'camera', 'video', 'audio', 'exif', 'phash', 'ml kit', 'bssid', 'geofence', 'layer'], a: '🛡️ 5-Layer Evidence & Campus Verification:\n• Layer 1 (On-Device): Live Camera/Video/Audio, EXIF tags, 64-bit pHash, ML Kit labels, Mock-GPS rejection, Geofence + Wi-Fi BSSID scan.\n• Layer 2: Self-hosted Python FastAPI (CLIP, Moire FFT, AASIST/Wav2Vec2, pgvector).\n• Layer 3: Borderline critical tie-breaker only.' },
        { k: ['leave', 'absent', 'reassign', 'urgent', 'letter'], a: '🏖️ Coordinator Leave Verification:\n• Admin verifies leave letters under Teams & Rules (auto-expires after days end). Absent coordinators are skipped and students get Urgent Reassignment.' },
        { k: ['proxy', 'impersonate', 'temporary', 'temp admin', 'delegation'], a: '🎭 1-Day Temporary Admin Proxy:\n• Admin picks a 1-day Proxy & enabled views in Testing & Proxy. Read-only + CSV Download only.' },
        { k: ['offline', 'outbox', 'sync'], a: '📥 Offline Outbox:\n• Queues offline reports locally, auto-uploads on reconnect, and deletes the local draft immediately.' },
      ];
      const matchGuide = GUIDE.find((g) => g.k.some((w) => s.includes(w)));
      const R = data.reports;
      const open = R.filter((r) => r.status !== 'Resolved');
      const hi = open.filter((r) => r.p === 'High');
      const resCount = R.filter((r) => r.status === 'Resolved').length;
      const locCnt: Record<string, number> = {};
      R.forEach((r) => {
        locCnt[r.loc] = (locCnt[r.loc] || 0) + 1;
      });
      const topBlock = Object.entries(locCnt).sort((a, b) => b[1] - a[1])[0] || ['None', 0];
      const nm = (id: string) => data.staff.find((x) => x.id === id)?.n || 'Unassigned';

      let answer = '';
      if (/high|urgent|priority|critical/.test(s)) {
        answer =
          `There are currently ${hi.length} open High-Priority reports:\n` +
          (hi.map((r) => `• ${r.id}: ${r.type} at ${r.loc} (${campusOf(r.loc)}) — assigned to ${nm(r.to)}`).join('\n') ||
            '• None open right now.');
      } else if (/block|hotspot|campus|where|most/.test(s)) {
        answer =
          `Top reporting block is ${topBlock[0]} (${campusOf(topBlock[0])}) with ${topBlock[1]} reports.\nCampus breakdown:\n` +
          Object.entries(CAMPUSES)
            .map(([c, bs]) => `• ${c}: ${R.filter((r) => bs.includes(r.loc)).length} reports`)
            .join('\n');
      } else if (/sos|escalat/.test(s)) {
        const act = data.sos.filter((x) => x.status === 'Active').length;
        const escN = open.filter((r) => r.escalated).length;
        answer = `Active SOS Alerts: ${act}.\nEscalated Open Reports: ${escN}.\nTotal Pending Reports: ${open.length}.`;
      } else if (/resolv|rate|stat|summary|overview/.test(s)) {
        const rate = R.length ? Math.round((resCount / R.length) * 100) : 0;
        answer = `${data.college.name || COLLEGE_NAME} Summary:\n• Total Reports: ${R.length}\n• Resolved: ${resCount} (${rate}%)\n• Pending: ${open.length}\n• High Priority Open: ${hi.length}`;
      } else {
        answer = `Here is the live status for ${data.college.name || COLLEGE_NAME}: ${R.length} total reports (${resCount} resolved, ${open.length} pending). ${topBlock[0]} has the highest activity (${topBlock[1]} reports). Ask about any feature or "high priority", "hotspots", "SOS".`;
      }
      if (matchGuide && /\b(how|what|explain|guide|work|works|does|feature)\b/.test(s)) {
        answer = `${matchGuide.a}\n\n${answer}`;
      }
      setAdminChatMsgs((prev) => [...prev, { f: 'ai', t: answer }]);
    },
    [data.college.name, data.reports, data.sos, data.staff]
  );

  const toggleCoordinatorLeave = useCallback(
    async (onLeave: boolean, days = 1, reason = '') => {
      try {
        const res = await apiRequest<{ staffMember: StaffMember }>('/coordinator/leave', {
          method: 'POST',
          body: { onLeave, days, reason },
        });
        applyUpdate((prev) => ({
          ...prev,
          user: res.staffMember,
          staff: prev.staff.map((s) => (s.id === res.staffMember.id ? res.staffMember : s)),
        }));
        showToast(onLeave ? `Absent mode enabled for ${days} day(s)` : 'Marked Present / Active again');
        syncBootstrapQuietly();
        return true;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const me = data.staff.find((s) => s.id === staffId);
        if (!me) return false;
        if (onLeave && !me.leaveApproved) {
          showToast('Admin must verify your leave letter before enabling Absent mode.');
          return false;
        }
        const until = onLeave ? Date.now() + Math.max(1, days) * 86400000 : null;
        const updatedMe: StaffMember = { ...me, onLeave, leaveUntil: until, leaveReason: onLeave ? reason || 'Approved leave' : '' };
        applyUpdate((prev) => ({
          ...prev,
          user: updatedMe,
          staff: prev.staff.map((s) => (s.id === updatedMe.id ? updatedMe : s)),
        }));
        showToast(onLeave ? 'Absent mode enabled (offline)' : 'Back active');
        return true;
      }
    },
    [applyUpdate, data.staff, showToast, staffId, syncBootstrapQuietly]
  );

  const adminSetCoordinatorLeave = useCallback(
    async (targetStaffId: string, leaveApproved: boolean, onLeave: boolean, days = 1, leaveReason = '') => {
      try {
        const res = await apiRequest<{ staff: StaffMember[] }>(`/admin/staff/${targetStaffId}/leave`, {
          method: 'POST',
          body: { leaveApproved, onLeave, days, leaveReason },
        });
        applyUpdate((prev) => ({ ...prev, staff: res.staff }));
        showToast(leaveApproved ? `Verified leave recorded (${days}d)` : 'Coordinator leave cleared');
        syncBootstrapQuietly();
        return true;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const until = leaveApproved ? Date.now() + Math.max(1, days) * 86400000 : null;
        applyUpdate((prev) => ({
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === targetStaffId
              ? { ...s, leaveApproved, onLeave: leaveApproved && onLeave, leaveUntil: until, leaveReason }
              : s
          ),
        }));
        showToast(leaveApproved ? 'Leave verified (offline)' : 'Leave cleared');
        return true;
      }
    },
    [applyUpdate, showToast, syncBootstrapQuietly]
  );

  const adminSetDelegation = useCallback(
    async (payload: { active: boolean; staffId?: string; allowedFeatures?: AdminPane[]; days?: number }) => {
      try {
        const res = await apiRequest<{ adminDelegation: AdminDelegation | null }>('/admin/delegation', {
          method: 'POST',
          body: {
            active: payload.active,
            staffId: payload.staffId || '',
            allowedFeatures: payload.allowedFeatures || ['overview', 'campus', 'reports', 'history', 'ops', 'smartlib'],
            days: payload.days || 1,
          },
        });
        applyUpdate((prev) => ({ ...prev, adminDelegation: res.adminDelegation }));
        if (!payload.active) setImpersonatingTempAdmin(false);
        showToast(payload.active ? `Assigned 1-day Temp Admin to ${res.adminDelegation?.staffName || 'coordinator'}` : 'Temp Admin delegation turned off');
        return true;
      } catch (err: any) {
        if (!err.offline) {
          showToast(err.message);
          return false;
        }
        const target = data.staff.find((s) => s.id === payload.staffId);
        const now = Date.now();
        const del: AdminDelegation | null = payload.active && target
          ? {
              active: true,
              staffId: target.id,
              staffName: target.n,
              allowedFeatures: payload.allowedFeatures || ['overview', 'campus', 'reports', 'history'],
              expiresAt: now + (payload.days || 1) * 86400000,
              createdAt: now,
            }
          : null;
        applyUpdate((prev) => ({ ...prev, adminDelegation: del }));
        if (!payload.active) setImpersonatingTempAdmin(false);
        showToast(del ? 'Temp Admin delegation updated (offline)' : 'Delegation disabled');
        return true;
      }
    },
    [applyUpdate, data.staff, showToast]
  );

  const requestUrgentReassign = useCallback(
    async (reportId: string, reason = '') => {
      try {
        const res = await apiRequest<{ report: Report; reassignedTo: StaffMember | null }>(
          `/reports/${reportId}/request-reassign`,
          { method: 'POST', body: { reason } }
        );
        applyUpdate((prev) => ({
          ...prev,
          reports: prev.reports.map((r) => (r.id === reportId ? res.report : r)),
        }));
        showToast(
          res.reassignedTo
            ? `Urgently reassigned to ${res.reassignedTo.n}`
            : 'Urgent backup request sent to Campus Administration'
        );
        syncBootstrapQuietly();
        return true;
      } catch (err: any) {
        showToast(err?.message || 'Unable to send urgent reassignment while offline');
        return false;
      }
    },
    [applyUpdate, showToast, syncBootstrapQuietly]
  );

  return (
    <AppContext.Provider
      value={{
        ready,
        online,
        colleges,
        selectedCollege,
        selectCollege: (c: CollegeInfo) => {
          setSelectedCollege(c);
          setData((prev) => ({ ...prev, college: c }));
        },
        refreshColleges,
        data,
        role,
        staffId,
        studentScreen,
        setStudentScreen,
        coordPane,
        setCoordPane,
        adminPane,
        setAdminPane,
        blockFilter,
        setBlockFilter,
        selectedMod,
        setSelectedMod,
        lastCreatedReportId,
        setLastCreatedReportId,
        lastSos,
        liveLocation,
        toggleLiveLocation: (val) => {
          setLiveLocation(val);
          if (val) {
            requestSosPermissions()
              .then(() => getFastCoords())
              .then((c) => {
                if (c.live) lastKnownCoordsRef.current = c;
              })
              .catch(() => {});
          } else {
            stopPersistentLiveLocationNotification();
          }
          showToast(val ? 'Live location sharing enabled' : 'Live location sharing stopped');
        },
        darkMode,
        toggleDarkMode: (val) => {
          setDarkMode((prev) => {
            const next = val !== undefined ? val : !prev;
            AsyncStorage.setItem('campusguard.dark_mode', next ? '1' : '0').catch(() => {});
            showToast(next ? 'Dark mode enabled' : 'Light mode enabled');
            return next;
          });
        },
        themeColors: darkMode ? DARK_COLORS : COLORS,
        clearLocalCache: async () => {
          await AsyncStorage.removeItem(CACHE_KEY);
          showToast('Local offline cache cleared');
        },
        anonDefault,
        toggleAnonDefault: (val) => {
          setAnonDefault(val);
          showToast(val ? 'Anonymous reporting set as default' : 'Default reporting shows your name');
        },
        walkDuration,
        setWalkDuration,
        walkContact,
        walkEnd,
        walkSecondsLeft,
        startSafeWalk,
        extendSafeWalk,
        finishSafeWalk,
        callDelay,
        setCallDelay,
        callCaller,
        setCallCaller,
        callAlertFriends,
        toggleCallAlertFriends: (v) => {
          setCallAlertFriends(v);
          showToast(v ? 'Friends will be alerted when Safe Call starts' : 'Friend alerts turned off for Safe Call');
        },
        callState,
        callTalkSeconds,
        callAlertLog,
        clearCallAlertLog: () => {
          setCallAlertLog(null);
          showToast('Okay — Alert acknowledged');
        },
        startSafeCall,
        acceptSafeCall,
        endSafeCall,
        toastMsg,
        showToast,
        previewPhoto,
        setPreviewPhoto,
        sendStudentOtp,
        verifyStudentOtp,
        loginCoordinator,
        loginAdmin,
        logout,
        refreshBootstrap,
        updateStudentProfile,
        submitReport,
        triggerSos,
        resendSosLocation,
        resolveSos,
        addContact,
        deleteContact,
        bookCounselling,
        markNotificationRead,
        dismissAnnouncement,
        acknowledgeReport,
        updateReportProgress,
        escalateReport,
        sendReportChat,
        rateReport,
        adminPatchReport,
        markReportSpam,
        flagRideSpam,
        flagPaperSpam,
        rebalanceCases,
        addCoordinator,
        removeCoordinator,
        addWing,
        setRoutingRule,
        publishAnnouncement,
        exportCsv,
        askAdminAi,
        adminChatMsgs,
        createRidePool,
        joinRidePool,
        leaveRidePool,
        completeRidePool,
        deleteRidePool,
        uploadQuestionPaper,
        deleteQuestionPaper,
        downloadQuestionPaper,
        activeEmergencyPopup,
        dismissEmergencyPopup: (id: string) => setDismissedBroadcastIds((prev) => [...prev, id]),
        approveReportBroadcast,
        rejectReportBroadcast,
        resolveEmergencyBroadcast,
        otaVersion,
        availableUpdate,
        applyingUpdate,
        dismissAppUpdate: () => setAvailableUpdate(null),
        checkAppUpdate,
        applyAvailableUpdate,
        offlineQueueCount,
        flushOfflineReportOutbox,
        impersonatingTempAdmin,
        setImpersonatingTempAdmin,
        toggleCoordinatorLeave,
        adminSetCoordinatorLeave,
        adminSetDelegation,
        requestUrgentReassign,
      }}
    >
      <ThemeUIContext.Provider value={{ darkMode, colors: darkMode ? DARK_COLORS : COLORS }}>
        {children}
      </ThemeUIContext.Provider>
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
