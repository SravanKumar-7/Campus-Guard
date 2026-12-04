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
  n: string;
  r: string;
  m: WingKey;
  ph: string;
  cid: string;
  sos: boolean;
}

export type ReportStatus = 'Received' | 'In review' | 'Resolved';
export type PriorityLevel = 'High' | 'Medium' | 'Low';

export interface ReportLogEntry {
  by: string;
  t: string;
  time: number;
  st: ReportStatus | string;
}

export interface ReportChatMessage {
  f: string;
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
  man?: boolean;
  escalated: boolean;
  p: PriorityLevel;
  tag: string;
  lang: string;
  rate?: number | null;
  log: ReportLogEntry[];
  chat: ReportChatMessage[];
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
export type StudentScreen = StudentTab | 'form' | 'walk' | 'call' | 'aid';
export type CoordPane = 'inbox' | 'escalated' | 'done' | 'alerts' | 'me';
export type AdminPane =
  | 'overview'
  | 'campus'
  | 'reports'
  | 'team'
  | 'ops'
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
}
