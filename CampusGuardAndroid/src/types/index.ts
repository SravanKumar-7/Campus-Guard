export type UserRole = 'student' | 'coordinator' | 'admin';

export interface CollegeInfo {
  code: string;
  name: string;
  city: string;
  enabled: boolean;
  services: {
    student: boolean;
    coordinator: boolean;
    admin: boolean;
  };
}

export type WingKey = string;

export interface Wing {
  key: WingKey;
  n: string;
  s: string;
  ic: string;
  c: string;
  to: string;
  types: string[];
  act: string;
}

export interface StudentUser {
  sid: string;
  name: string;
  mobile: string;
  college: string;
  collegeCode?: string;
  department: string;
  year: string;
  email: string;
  address: string;
  emergencyContact: string;
  photo: string | null;
  anonDefault?: boolean;
  liveDefault?: boolean;
}

export interface StaffMember {
  id: string;
  collegeCode?: string;
  n: string;
  r: string;
  m: WingKey;
  ph: string;
  cid: string;
  sos: boolean;
  onLeave?: boolean;
  leaveApproved?: boolean;
  leaveUntil?: number | null;
  leaveReason?: string;
}

export interface AdminDelegation {
  active: boolean;
  staffId: string;
  staffName: string;
  allowedFeatures: AdminPane[];
  expiresAt: number;
  createdAt: number;
}

export type ReportStatus = 'Received' | 'In review' | 'Resolved';
export type PriorityLevel = 'High' | 'Medium' | 'Low';

export interface MediaMeta {
  fileName?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  fileSize?: number;
  duration?: number;
  isVideo?: boolean;
  uri?: string;
  captureSource?: 'LIVE_CAMERA' | 'LIVE_VIDEO' | 'LIVE_AUDIO' | 'GALLERY' | string;
  capturedAt?: number;
  mediaPhash?: string;
  hasCameraExif?: boolean;
  exifMake?: string;
  exifModel?: string;
  exifDate?: string;
  motionVariance?: number;
  mlLabels?: Array<{ label: string; confidence: number }>;
  nearbyBssids?: string[];
  location?: { lat: number; lng: number; live: boolean; isMock?: boolean; accuracy?: number };
}

export interface AudioMeta {
  fileName?: string;
  mimeType?: string;
  durationMs?: number;
  avgRms?: number;
  peakAmplitude?: number;
  silenceRatio?: number;
  ambientNoiseDetected?: boolean;
  motionVariance?: number;
  capturedAt?: number;
  uri?: string;
  location?: { lat: number; lng: number; live: boolean; isMock?: boolean };
}

export interface AiVerificationResult {
  status: 'VERIFIED_REAL' | 'SUSPECTED_AI_FAKE' | 'PENDING_EVIDENCE';
  confidence: number;
  isReal: boolean;
  isCriticalEmergency: boolean;
  autoBroadcast: boolean;
  mediaType: string;
  reason: string;
}

export interface ReportLogEntry {
  by: string;
  t: string;
  time: number;
  st: ReportStatus | string;
}

export interface ReportChatMessage {
  f: string;
  senderName?: string;
  senderRole?: 'student' | 'coordinator' | string;
  senderId?: string;
  t: string;
  time?: number;
}

export interface Report {
  id: string;
  mod: WingKey;
  type: string;
  text: string;
  loc: string;
  status: ReportStatus;
  time: number;
  anon: boolean;
  by: string;
  sid: string;
  mobile: string;
  photo: string | null;
  to: string;
  assignedIds?: string[];
  man?: boolean;
  isSpam?: boolean;
  spamReason?: string | null;
  escalated: boolean;
  p: PriorityLevel;
  tag: string;
  lang: string;
  rate?: number | null;
  mediaMeta?: MediaMeta | null;
  mediaPhash?: string;
  audioData?: string | null;
  audioMeta?: AudioMeta | null;
  descriptionAnalysis?: { score: number; authentic: boolean; reason: string } | null;
  forensics?: any;
  clusterCount?: number;
  aiVerification?: AiVerificationResult | null;
  broadcastStatus?: 'NONE' | 'PENDING_ADMIN' | 'AUTO_AI_BROADCAST' | 'ADMIN_APPROVED' | 'DISMISSED';
  pausedOnLeave?: boolean;
  urgentReassignRequested?: boolean;
  offlinePending?: boolean;
  log: ReportLogEntry[];
  chat: ReportChatMessage[];
}

export interface OfflineQueuedReport {
  localId: string;
  collegeCode: string;
  mod: string;
  type: string;
  text: string;
  loc: string;
  anon: boolean;
  photo: string | null;
  mediaMeta?: MediaMeta | null;
  audioData?: string | null;
  audioMeta?: AudioMeta | null;
  createdAt: number;
}

export interface RidePassenger {
  sid: string;
  name: string;
  mobile: string;
}

export interface RidePool {
  id: string;
  studentSid: string;
  driverName: string;
  driverMobile: string;
  mode: 'Car' | 'Bike';
  fromLoc: string;
  toLoc: string;
  departureTime: string;
  seatsTotal: number;
  seatsLeft: number;
  vehicleInfo: string;
  notes: string;
  status: 'Open' | 'Full' | 'Completed';
  passengers: RidePassenger[];
  spamReports?: number;
  createdAt: number;
}

export interface QuestionPaper {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  department: string;
  semester: string;
  examYear: string;
  examType: string;
  docType?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  fileUrl?: string | null;
  fileData?: string | null;
  uploadedBy: string;
  uploaderSid: string;
  summaryTopics: string;
  questions: string[];
  downloads: number;
  spamReports?: number;
  createdAt: number;
}

export interface EmergencyBroadcast {
  id: string;
  reportId: string;
  title: string;
  description: string;
  loc: string;
  campus: string;
  wing: string;
  severity: string;
  reportCount: number;
  aiVerified: boolean;
  aiConfidence: number;
  aiReason: string;
  verifiedBy: 'AI_EVIDENCE_ENGINE' | 'ADMIN_APPROVED' | string;
  mediaUrl: string | null;
  status: 'ACTIVE' | 'RESOLVED';
  createdAt: number;
}

export interface SosAlert {
  id: string;
  time: number;
  upd: number;
  name: string;
  sid: string;
  mobile: string;
  lat: number;
  lng: number;
  to: string[];
  status: 'Active' | 'Handled';
}

export interface TrustedContact {
  id?: number | string;
  name: string;
  ph: string;
  rel: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  time: number;
  unread: boolean;
  targetRole?: 'student' | 'coordinator' | 'admin' | 'all' | string;
  targetId?: string | null;
}

export interface DispatchNote {
  id: string;
  to: string;
  time: number;
  txt: string;
}

export interface Announcement {
  text: string;
  time: number;
}

export interface AdminChatMsg {
  f: 'ai' | 'usr';
  t: string;
}

export type StudentTab = 'home' | 'mine' | 'sos' | 'profile' | 'care';
export type StudentScreen = StudentTab | 'form' | 'walk' | 'call' | 'aid' | 'rides' | 'papers' | 'history' | 'settings';
export type CoordPane = 'inbox' | 'escalated' | 'done' | 'alerts' | 'smartlib' | 'history' | 'settings' | 'me';
export type AdminPane =
  | 'overview'
  | 'campus'
  | 'reports'
  | 'team'
  | 'smartlib'
  | 'ops'
  | 'history'
  | 'testing'
  | 'settings'
  | 'insights'
  | 'alerts'
  | 'comms';

export interface BootstrapPayload {
  college: CollegeInfo | { code: string; name: string };
  colleges?: CollegeInfo[];
  campuses: Record<string, string[]>;
  locs: string[];
  wings: Record<string, Wing>;
  staff: StaffMember[];
  user: StudentUser | StaffMember | { role: 'admin'; collegeCode: string; collegeName: string } | null;
  role: UserRole | null;
  staffId?: string | null;
  stats: { totalReports: number; resolvedReports: number };
  reports: Report[];
  sos: SosAlert[];
  contacts: TrustedContact[];
  notifications: NotificationItem[];
  ann: Announcement | null;
  annDismissed: boolean;
  notes: DispatchNote[];
  rules: Record<string, string>;
  booking: string | null;
  ridePools?: RidePool[];
  questionPapers?: QuestionPaper[];
  emergencyBroadcasts?: EmergencyBroadcast[];
  adminDelegation?: AdminDelegation | null;
}
