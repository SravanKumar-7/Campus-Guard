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
  // GFIT Coordinators (temp password: 1234)
  { id: 'GF-H1', collegeCode: 'GFIT', n: 'Capt. Rao', r: 'Chief Security Officer', m: 'green', ph: '9111100001', cid: 'GF-C1', pwh: sha256('k|GF-C1|1234'), sos: true },
  { id: 'GF-D1', collegeCode: 'GFIT', n: 'Dr. Prasad', r: 'Campus Discipline Head', m: 'drug', ph: '9111100002', cid: 'GF-C2', pwh: sha256('k|GF-C2|1234'), sos: false },
  { id: 'GF-W1', collegeCode: 'GFIT', n: 'Prof. Meera', r: 'Women’s Cell Head', m: 'women', ph: '9111100003', cid: 'GF-C3', pwh: sha256('k|GF-C3|1234'), sos: false },
  { id: 'GF-C1', collegeCode: 'GFIT', n: 'Dr. Anil', r: 'Student Counsellor', m: 'well', ph: '9111100004', cid: 'GF-C4', pwh: sha256('k|GF-C4|1234'), sos: false },
  { id: 'GF-M1', collegeCode: 'GFIT', n: 'Dr. Rahul', r: 'Campus Doctor', m: 'medical', ph: '9111100005', cid: 'GF-C5', pwh: sha256('k|GF-C5|1234'), sos: false },

  // HCE Coordinators (temp password: 1234)
  { id: 'HC-H1', collegeCode: 'HCE', n: 'Inspector Kiran', r: 'Campus Security Lead', m: 'green', ph: '8111100001', cid: 'HC-C1', pwh: sha256('k|HC-C1|1234'), sos: true },
  { id: 'HC-D1', collegeCode: 'HCE', n: 'Prof. Arvind', r: 'Chief Proctor', m: 'drug', ph: '8111100002', cid: 'HC-C2', pwh: sha256('k|HC-C2|1234'), sos: false },
  { id: 'HC-W1', collegeCode: 'HCE', n: 'Ms. Kavya', r: 'Women’s Safety Officer', m: 'women', ph: '8111100003', cid: 'HC-C3', pwh: sha256('k|HC-C3|1234'), sos: false },
  { id: 'HC-C1', collegeCode: 'HCE', n: 'Dr. Sneha', r: 'Wellbeing Counsellor', m: 'well', ph: '8111100004', cid: 'HC-C4', pwh: sha256('k|HC-C4|1234'), sos: false },
  { id: 'HC-M1', collegeCode: 'HCE', n: 'Nurse Priya', r: 'Medical Officer', m: 'medical', ph: '8111100005', cid: 'HC-C5', pwh: sha256('k|HC-C5|1234'), sos: false },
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

  const raw: Array<[string, string, string, string, string, 'Received' | 'In review' | 'Resolved', number, boolean, string, string, string]> = isHce
    ? [
        ['R2001', 'green', 'Electricity overuse', 'Lab ACs left running overnight in Block C', 'Block C', 'In review', 2, false, 'Rohan Verma', 'HC101', '8000000001'],
        ['R2002', 'medical', 'Injury or accident', 'Minor sprain at North Campus Ground', 'Ground', 'Resolved', 1, false, 'Meera Kulkarni', 'HC102', '8000000002'],
      ]
    : [
        ['R1001', 'green', 'Water leakage', 'Tap leaking continuously in Block C washroom', 'Block C', 'In review', 1, false, 'Aarav Sharma', 'GF101', '9000000001'],
        ['R1002', 'women', 'Unsafe area', 'Street light out near Main Gate pathway', 'Main gate', 'Received', 0.5, true, 'Anonymous', 'Hidden', '9000000002'],
      ];

  const reports: Report[] = raw.map((d) => {
    const time = now - Math.round(d[6] * 864e5);
    const tr = triageIssue(d[1], d[2], d[3]);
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
      to: '',
      escalated: d[0] === 'R1002',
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
    const ruleTarget = rules[`${r.mod}|${r.type}`];
    if (ruleTarget) {
      r.to = ruleTarget;
    } else {
      const candidates = staff.filter((s) => s.m === r.mod);
      r.to = candidates[0]?.id || 'none';
    }
    if (r.to !== 'none') {
      notes.unshift({
        id: r.id,
        to: r.to,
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
    notifications: [
      isHce
        ? {
            id: 'N201',
            type: 'College Announcement',
            title: 'HCE Safety Portal Ready',
            body: 'Welcome to Horizon College of Engineering CampusGuard.',
            time: now - 18e5,
            unread: true,
          }
        : {
            id: 'N101',
            type: 'College Announcement',
            title: 'GFIT Safety Portal Ready',
            body: 'Welcome to Greenfield Institute of Technology CampusGuard.',
            time: now - 18e5,
            unread: true,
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
            title: 'Operating Systems',
            subjectCode: 'IS402',
            subjectName: 'Operating Systems',
            department: 'CSE',
            semester: 'Sem 4',
            examYear: '2024',
            examType: 'End-Sem',
            uploadedBy: 'Rohan Verma',
            uploaderSid: 'HC101',
            summaryTopics: 'Deadlocks, Banker Algorithm, Paging, Virtual Memory',
            questions: [
              '1. Compare FIFO, LRU, and Optimal page replacement.',
              '2. Solve Banker safety sequence for 5 processes.',
            ],
            downloads: 14,
            createdAt: now - 72000000,
          },
        ]
      : [
          {
            id: 'PYQ101',
            title: 'Data Structures & Algorithms',
            subjectCode: 'CS301',
            subjectName: 'Data Structures & Algorithms',
            department: 'CSE',
            semester: 'Sem 3',
            examYear: '2024',
            examType: 'End-Sem',
            uploadedBy: 'Aarav Sharma',
            uploaderSid: 'GF101',
            summaryTopics: 'Trees, Graphs, AVL, Dijkstra, Hashing',
            questions: [
              '1. Compare BFS and DFS complexity.',
              '2. Trace AVL rotations on 14, 17, 11, 7, 53.',
            ],
            downloads: 18,
            createdAt: now - 86400000,
          },
        ],
    emergencyBroadcasts: [],
  };
}
