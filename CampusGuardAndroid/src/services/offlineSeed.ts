import { BootstrapPayload, CollegeInfo, Report, StaffMember, StudentUser } from '../types';
import { CAMPUSES, DEFAULT_WINGS, LOCS, triageIssue } from '../constants/campusData';

export const sha256 = (() => {
  const K: number[] = [];
  const H0: number[] = [];
  let n = 2;
  let c = 0;
  const pr = (x: number) => {
    for (let i = 2; i * i <= x; i++) if (x % i < 1) return 0;
    return 1;
  };
  const fr = (x: number) => ((x - Math.floor(x)) * 4294967296) | 0;
  for (; c < 64; n++) {
    if (pr(n)) {
      if (c < 8) H0[c] = fr(Math.sqrt(n));
      K[c++] = fr(Math.cbrt(n));
    }
  }
  return (s: string) => {
    const m = unescape(encodeURIComponent(s));
    const l = m.length;
    const w: number[] = [];
    const h = H0.slice();
    for (let i = 0; i < l; i++) w[i >> 2] = (w[i >> 2] || 0) | (m.charCodeAt(i) << (24 - (i % 4) * 8));
    w[l >> 2] = (w[l >> 2] || 0) | (0x80 << (24 - (l % 4) * 8));
    w[((l + 8) >> 6 << 4) + 15] = l * 8;
    for (let j = 0; j < w.length; j += 16) {
      const x = Array.from({ length: 16 }, (_, k) => w[j + k] | 0);
      const a = h.slice();
      for (let i = 0; i < 64; i++) {
        if (i >= 16) {
          const g = x[i - 15];
          const d = x[i - 2];
          x[i] =
            (x[i - 16] +
              (((g >>> 7) | (g << 25)) ^ ((g >>> 18) | (g << 14)) ^ (g >>> 3)) +
              x[i - 7] +
              (((d >>> 17) | (d << 15)) ^ ((d >>> 19) | (d << 13)) ^ (d >>> 10))) |
            0;
        }
        const e = a[4];
        const t1 =
          (a[7] +
            (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) +
            ((e & a[5]) ^ (~e & a[6])) +
            K[i] +
            x[i]) |
          0;
        const q = a[0];
        const t2 =
          ((((q >>> 2) | (q << 30)) ^ ((q >>> 13) | (q << 19)) ^ ((q >>> 22) | (q << 10))) +
            ((q & a[1]) ^ (q & a[2]) ^ (a[1] & a[2]))) |
          0;
        a.pop();
        a.unshift((t1 + t2) | 0);
        a[4] = (a[4] + t1) | 0;
      }
      for (let i = 0; i < 8; i++) h[i] = (h[i] + a[i]) | 0;
    }
    return h.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  };
})();

export const OFFLINE_COLLEGES: CollegeInfo[] = [
  {
    code: 'GFIT',
    name: 'Greenfield Institute of Technology',
    city: 'Hyderabad, Telangana',
    enabled: true,
    services: { student: true, coordinator: true, admin: true },
  },
  {
    code: 'HCE',
    name: 'Horizon College of Engineering',
    city: 'Bengaluru, Karnataka',
    enabled: true,
    services: { student: true, coordinator: true, admin: true },
  },
];

export const ADMIN_HASHES: Record<string, string> = {
  GFIT: sha256('a|GFIT|1234'),
  HCE: sha256('a|HCE|1234'),
};

export const OFFLINE_STUDENTS: Array<StudentUser & { h: string }> = [
  {
    name: 'Aarav Sharma',
    mobile: '9000000001',
    sid: 'GF101',
    college: 'Greenfield Institute of Technology',
    collegeCode: 'GFIT',
    department: 'Computer Science',
    year: '3rd Year',
    email: '',
    address: '',
    emergencyContact: '9000000099',
    photo: null,
    h: sha256('s|9000000001|1234'),
  },
  {
    name: 'Diya Nair',
    mobile: '9000000002',
    sid: 'GF102',
    college: 'Greenfield Institute of Technology',
    collegeCode: 'GFIT',
    department: 'Electronics & Comm',
    year: '2nd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: sha256('s|9000000002|1234'),
  },
  {
    name: 'Rohan Verma',
    mobile: '8000000001',
    sid: 'HC101',
    college: 'Horizon College of Engineering',
    collegeCode: 'HCE',
    department: 'Information Science',
    year: '3rd Year',
    email: '',
    address: '',
    emergencyContact: '8000000099',
    photo: null,
    h: sha256('s|8000000001|1234'),
  },
  {
    name: 'Meera Kulkarni',
    mobile: '8000000002',
    sid: 'HC102',
    college: 'Horizon College of Engineering',
    collegeCode: 'HCE',
    department: 'Mechanical Engg',
    year: '2nd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: sha256('s|8000000002|1234'),
  },
];

export const OFFLINE_STAFF: Array<StaffMember & { pwh: string }> = [
  // GFIT Coordinators (temp password: 1234) — 2 per wing
  { id: 'GF-H1', collegeCode: 'GFIT', n: 'Capt. Rao', r: 'Chief Security Officer', m: 'green', ph: '9111100001', cid: 'GF-C1', pwh: sha256('k|GF-C1|1234'), sos: true },
  { id: 'GF-H2', collegeCode: 'GFIT', n: 'Ms. Priya Devi', r: 'Green Campus Coordinator', m: 'green', ph: '9111100011', cid: 'GF-C1B', pwh: sha256('k|GF-C1B|1234'), sos: true },
  { id: 'GF-D1', collegeCode: 'GFIT', n: 'Dr. Prasad', r: 'Campus Discipline Head', m: 'drug', ph: '9111100002', cid: 'GF-C2', pwh: sha256('k|GF-C2|1234'), sos: false },
  { id: 'GF-D2', collegeCode: 'GFIT', n: 'Mr. Venkat Rao', r: 'Anti-Drug Cell Officer', m: 'drug', ph: '9111100012', cid: 'GF-C2B', pwh: sha256('k|GF-C2B|1234'), sos: false },
  { id: 'GF-W1', collegeCode: 'GFIT', n: 'Prof. Meera', r: 'Women’s Cell Head', m: 'women', ph: '9111100003', cid: 'GF-C3', pwh: sha256('k|GF-C3|1234'), sos: false },
  { id: 'GF-W2', collegeCode: 'GFIT', n: 'Dr. Lakshmi Nair', r: 'Subhadra Shakti Coordinator', m: 'women', ph: '9111100013', cid: 'GF-C3B', pwh: sha256('k|GF-C3B|1234'), sos: false },
  { id: 'GF-C1', collegeCode: 'GFIT', n: 'Dr. Anil', r: 'Student Counsellor', m: 'well', ph: '9111100004', cid: 'GF-C4', pwh: sha256('k|GF-C4|1234'), sos: false },
  { id: 'GF-C2', collegeCode: 'GFIT', n: 'Ms. Sneha Iyer', r: 'Wellbeing Coordinator', m: 'well', ph: '9111100014', cid: 'GF-C4B', pwh: sha256('k|GF-C4B|1234'), sos: false },
  { id: 'GF-M1', collegeCode: 'GFIT', n: 'Dr. Rahul', r: 'Campus Doctor', m: 'medical', ph: '9111100005', cid: 'GF-C5', pwh: sha256('k|GF-C5|1234'), sos: false },
  { id: 'GF-M2', collegeCode: 'GFIT', n: 'Nurse Kavita', r: 'Medical Emergency Nurse', m: 'medical', ph: '9111100015', cid: 'GF-C5B', pwh: sha256('k|GF-C5B|1234'), sos: false },

  // HCE Coordinators (temp password: 1234) — 2 per wing
  { id: 'HC-H1', collegeCode: 'HCE', n: 'Inspector Kiran', r: 'Campus Security Lead', m: 'green', ph: '8111100001', cid: 'HC-C1', pwh: sha256('k|HC-C1|1234'), sos: true },
  { id: 'HC-H2', collegeCode: 'HCE', n: 'Mr. Ramesh Babu', r: 'Green Campus Officer', m: 'green', ph: '8111100011', cid: 'HC-C1B', pwh: sha256('k|HC-C1B|1234'), sos: true },
  { id: 'HC-D1', collegeCode: 'HCE', n: 'Prof. Arvind', r: 'Chief Proctor', m: 'drug', ph: '8111100002', cid: 'HC-C2', pwh: sha256('k|HC-C2|1234'), sos: false },
  { id: 'HC-D2', collegeCode: 'HCE', n: 'Ms. Shalini Rao', r: 'Vigilance Coordinator', m: 'drug', ph: '8111100012', cid: 'HC-C2B', pwh: sha256('k|HC-C2B|1234'), sos: false },
  { id: 'HC-W1', collegeCode: 'HCE', n: 'Ms. Kavya', r: 'Women’s Safety Officer', m: 'women', ph: '8111100003', cid: 'HC-C3', pwh: sha256('k|HC-C3|1234'), sos: false },
  { id: 'HC-W2', collegeCode: 'HCE', n: 'Prof. Anitha', r: 'Subhadra Shakti Officer', m: 'women', ph: '8111100013', cid: 'HC-C3B', pwh: sha256('k|HC-C3B|1234'), sos: false },
  { id: 'HC-C1', collegeCode: 'HCE', n: 'Dr. Sneha', r: 'Wellbeing Counsellor', m: 'well', ph: '8111100004', cid: 'HC-C4', pwh: sha256('k|HC-C4|1234'), sos: false },
  { id: 'HC-C2', collegeCode: 'HCE', n: 'Mr. Vivek Joshi', r: 'Peer Support Lead', m: 'well', ph: '8111100014', cid: 'HC-C4B', pwh: sha256('k|HC-C4B|1234'), sos: false },
  { id: 'HC-M1', collegeCode: 'HCE', n: 'Nurse Priya', r: 'Medical Officer', m: 'medical', ph: '8111100005', cid: 'HC-C5', pwh: sha256('k|HC-C5|1234'), sos: false },
  { id: 'HC-M2', collegeCode: 'HCE', n: 'Dr. Karthik', r: 'Emergency Physician', m: 'medical', ph: '8111100015', cid: 'HC-C5B', pwh: sha256('k|HC-C5B|1234'), sos: false },
];

export function createInitialOfflineBootstrap(collegeCode = 'GFIT'): BootstrapPayload {
  const code = collegeCode.toUpperCase() === 'HCE' ? 'HCE' : 'GFIT';
  const col = OFFLINE_COLLEGES.find((c) => c.code === code) || OFFLINE_COLLEGES[0];
  const now = Date.now();
  const isHce = code === 'HCE';

  const staff = OFFLINE_STAFF.filter((s) => s.collegeCode === code).map(({ pwh, ...rest }) => rest);
  const rules: Record<string, string> = {
    'women|Unsafe area': isHce ? 'HC-H1' : 'GF-H1',
  };

  const raw: Array<[string, string, string, string, string, 'Received' | 'In review' | 'Resolved', number, boolean, string, string, string, string[]]> = isHce
    ? [
        ['R2001', 'green', 'Electricity overuse', 'Lab ACs left running overnight in Block C', 'Block C', 'In review', 2, false, 'Rohan Verma', 'HC101', '8000000001', ['HC-H1', 'HC-H2']],
        ['R2002', 'medical', 'Injury or accident', 'Minor sprain at North Campus Ground', 'Ground', 'Resolved', 1, false, 'Meera Kulkarni', 'HC102', '8000000002', ['HC-M1', 'HC-M2']],
        ['R2003', 'women', 'Unsafe area', 'Dark walkway behind Girls Hostel Block B', 'Hostel', 'Received', 0.4, false, 'Meera Kulkarni', 'HC102', '8000000002', ['HC-W1', 'HC-W2']],
        ['R2004', 'drug', 'Suspicious activity', 'Unknown group loitering near back gate', 'Back gate', 'In review', 0.2, true, 'Anonymous', 'Hidden', '8000000001', ['HC-D1', 'HC-D2']],
      ]
    : [
        ['R1001', 'green', 'Water leakage', 'Tap leaking continuously in Block C washroom', 'Block C', 'In review', 1, false, 'Aarav Sharma', 'GF101', '9000000001', ['GF-H1', 'GF-H2']],
        ['R1002', 'women', 'Unsafe area', 'Street light out near Main Gate pathway', 'Main gate', 'Received', 0.5, true, 'Anonymous', 'Hidden', '9000000002', ['GF-W1', 'GF-W2']],
        ['R1003', 'drug', 'Bullying / Ragging', 'Seniors intimidating first-year students near Canteen', 'Canteen', 'In review', 0.3, false, 'Aarav Sharma', 'GF101', '9000000001', ['GF-D1', 'GF-D2']],
        ['R1004', 'medical', 'Injury or accident', 'Student fainted near Sports Ground', 'Ground', 'Received', 0.1, false, 'Diya Nair', 'GF102', '9000000002', ['GF-M1', 'GF-M2']],
      ];

  const reports: Report[] = raw.map((d) => {
    const time = now - Math.round(d[6] * 864e5);
    const tr = triageIssue(d[1], d[2], d[3]);
    const assigned = d[11] || [];
    return {
      id: d[0],
      mod: d[1],
      type: d[2],
      text: d[3],
      loc: d[4],
      status: d[5],
      time,
      anon: d[7],
      by: d[8],
      sid: d[9],
      mobile: d[10],
      photo: null,
      to: assigned[0] || '',
      assignedIds: assigned,
      isSpam: false,
      spamReason: null,
      escalated: d[0] === 'R1002' || d[0] === 'R2003',
      ...tr,
      log:
        d[5] === 'Resolved'
          ? [{ by: isHce ? 'HC-M1' : 'GF-H1', t: 'Checked on site and resolved.', time: time + 36e5, st: 'Resolved' }]
          : [],
      chat: [],
    };
  });

  const notes: BootstrapPayload['notes'] = [];
  for (const r of reports) {
    if (!r.assignedIds || r.assignedIds.length === 0) {
      const ruleTarget = rules[`${r.mod}|${r.type}`];
      const candidates = staff.filter((s) => s.m === r.mod);
      r.to = ruleTarget || candidates[0]?.id || 'none';
      r.assignedIds = r.to !== 'none' ? [r.to] : [];
    }
    for (const cid of r.assignedIds) {
      notes.unshift({
        id: r.id,
        to: cid,
        time: now,
        txt: `${r.type} at ${r.loc}: ${r.text.slice(0, 80)} · Priority: ${r.p}`,
      });
    }
  }

  return {
    college: col,
    colleges: OFFLINE_COLLEGES,
    campuses: CAMPUSES,
    locs: LOCS,
    wings: { ...DEFAULT_WINGS },
    staff,
    user: null,
    role: null,
    stats: {
      totalReports: reports.length,
      resolvedReports: reports.filter((r) => r.status === 'Resolved').length,
    },
    reports,
    sos: [],
    contacts: [
      isHce
        ? { id: 1, name: 'Parent (HCE)', ph: '8000000099', rel: 'Parent' }
        : { id: 1, name: 'Parent (GFIT)', ph: '9000000099', rel: 'Parent' },
    ],
    notifications: isHce
      ? [
          {
            id: 'N201',
            type: 'College Announcement',
            title: 'HCE Safety Portal Ready',
            body: 'Welcome to Horizon College of Engineering CampusGuard.',
            time: now - 18e5,
            unread: true,
            targetRole: 'all',
          },
          {
            id: 'NC_HC1',
            type: 'Assigned Report',
            title: 'Case R2001 · Green Campus',
            body: 'Assigned to Inspector Kiran & Mr. Ramesh Babu (Block C).',
            time: now - 9e5,
            unread: true,
            targetRole: 'coordinator',
            targetId: 'HC-H1',
          },
          {
            id: 'NA_HC1',
            type: 'Admin Alert',
            title: 'High Priority · R2003 Unsafe area',
            body: 'Women Cell team assigned at Hostel.',
            time: now - 6e5,
            unread: true,
            targetRole: 'admin',
            targetId: 'admin',
          },
        ]
      : [
          {
            id: 'N101',
            type: 'College Announcement',
            title: 'GFIT Safety Portal Ready',
            body: 'Welcome to Greenfield Institute of Technology CampusGuard.',
            time: now - 18e5,
            unread: true,
            targetRole: 'all',
          },
          {
            id: 'NC_GF1',
            type: 'Assigned Report',
            title: 'Case R1001 · Green Campus',
            body: 'Assigned to Capt. Rao & Ms. Priya Devi (Block C).',
            time: now - 9e5,
            unread: true,
            targetRole: 'coordinator',
            targetId: 'GF-H1',
          },
          {
            id: 'NC_GF2',
            type: 'Assigned Report',
            title: 'Case R1001 · Green Campus',
            body: 'Assigned to Capt. Rao & Ms. Priya Devi (Block C).',
            time: now - 9e5,
            unread: true,
            targetRole: 'coordinator',
            targetId: 'GF-H2',
          },
          {
            id: 'NA_GF1',
            type: 'Admin Alert',
            title: 'High Priority · R1002 Unsafe area',
            body: 'Women Cell team assigned at Main gate.',
            time: now - 6e5,
            unread: true,
            targetRole: 'admin',
            targetId: 'admin',
          },
        ],
    ann: {
      text: isHce
        ? 'Welcome to Horizon College of Engineering. Report campus incidents or join student carpools safely.'
        : 'Welcome to Greenfield Institute of Technology. Report any campus, safety, or medical concern in 30 seconds.',
      time: now - 36e5,
    },
    annDismissed: false,
    notes,
    rules,
    booking: null,
    ridePools: isHce
      ? [
          {
            id: 'RP201',
            studentSid: 'HC101',
            driverName: 'Rohan Verma',
            driverMobile: '8000000001',
            mode: 'Car',
            fromLoc: 'Indiranagar',
            toLoc: 'HCE Campus Gate',
            departureTime: '08:15 AM',
            seatsTotal: 3,
            seatsLeft: 3,
            vehicleInfo: 'Swift',
            notes: 'Morning campus carpool',
            status: 'Open',
            passengers: [],
            createdAt: now - 2400000,
          },
        ]
      : [
          {
            id: 'RP101',
            studentSid: 'GF101',
            driverName: 'Aarav Sharma',
            driverMobile: '9000000001',
            mode: 'Bike',
            fromLoc: 'Madhapur Metro',
            toLoc: 'GFIT Main Gate',
            departureTime: '08:20 AM',
            seatsTotal: 1,
            seatsLeft: 1,
            vehicleInfo: 'Activa 6G',
            notes: 'Spare helmet available',
            status: 'Open',
            passengers: [],
            createdAt: now - 3600000,
          },
          {
            id: 'RP102',
            studentSid: 'GF102',
            driverName: 'Diya Nair',
            driverMobile: '9000000002',
            mode: 'Car',
            fromLoc: 'Gachibowli',
            toLoc: 'GFIT Campus',
            departureTime: '08:05 AM',
            seatsTotal: 3,
            seatsLeft: 2,
            vehicleInfo: 'Baleno',
            notes: 'Split fuel equally',
            status: 'Open',
            passengers: [],
            createdAt: now - 1800000,
          },
        ],
    questionPapers: isHce
      ? [
          {
            id: 'PYQ201',
            title: 'Operating Systems (PQP)',
            subjectCode: 'IS402',
            subjectName: 'Operating Systems',
            department: 'CSE',
            semester: 'Sem 4',
            examYear: '2024',
            examType: 'PQP',
            docType: 'PQP',
            fileName: 'IS402_OS_Sem4_PQP_2024.pdf',
            mimeType: 'application/pdf',
            fileSize: 642,
            uploadedBy: 'Ms. Kavitha Rao (Coordinator)',
            uploaderSid: 'HC-H2',
            summaryTopics: 'Deadlocks, Banker Algorithm, Paging, Virtual Memory',
            questions: [],
            downloads: 14,
            createdAt: now - 72000000,
          },
        ]
      : [
          {
            id: 'PYQ101',
            title: 'Computer Networks (PQP)',
            subjectCode: 'CS501',
            subjectName: 'Computer Networks',
            department: 'CSE',
            semester: 'Sem 5',
            examYear: '2024',
            examType: 'PQP',
            docType: 'PQP',
            fileName: 'CS501_CN_Sem5_PQP_2024.pdf',
            mimeType: 'application/pdf',
            fileSize: 684,
            uploadedBy: 'Dr. Meera Iyer (Coordinator)',
            uploaderSid: 'GF-C1',
            summaryTopics: 'TCP/UDP, Subnetting, Routing Protocols, DNS & HTTP',
            questions: [],
            downloads: 18,
            createdAt: now - 86400000,
          },
        ],
    emergencyBroadcasts: [],
  };
}
