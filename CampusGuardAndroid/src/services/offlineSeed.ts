import { BootstrapPayload, CollegeInfo, Report, StaffMember, StudentUser } from '../types';
import { CAMPUSES, COLLEGE_NAME, DEFAULT_WINGS, LOCS, triageIssue } from '../constants/campusData';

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
    code: 'CAMPUS01',
    name: 'Vignan Institute of Technology and Science',
    city: 'Hyderabad, Telangana',
    enabled: true,
    services: { student: true, coordinator: true, admin: true },
  },
  {
    code: 'CAMPUS02',
    name: "Vignan's Foundation for Science, Technology & Research",
    city: 'Guntur, Andhra Pradesh',
    enabled: true,
    services: { student: true, coordinator: true, admin: true },
  },
  {
    code: 'CAMPUS03',
    name: 'JNTU Hyderabad College of Engineering',
    city: 'Kukatpally, Hyderabad',
    enabled: true,
    services: { student: true, coordinator: true, admin: true },
  },
  {
    code: 'CAMPUS04',
    name: 'Osmania University College of Engineering',
    city: 'Hyderabad, Telangana',
    enabled: true,
    services: { student: true, coordinator: true, admin: true },
  },
  {
    code: 'CAMPUS05',
    name: 'CBIT — Chaitanya Bharathi Institute of Technology',
    city: 'Gandipet, Hyderabad',
    enabled: true,
    services: { student: true, coordinator: true, admin: true },
  },
  {
    code: 'CAMPUS06',
    name: 'NIT Warangal (Onboarding Preview)',
    city: 'Warangal, Telangana',
    enabled: false,
    services: { student: false, coordinator: false, admin: false },
  },
];

export const OFFLINE_STUDENTS: Array<StudentUser & { h: string }> = [
  {
    name: 'Sravan Kumar',
    mobile: '9063405925',
    sid: 'VITS-2201',
    college: COLLEGE_NAME,
    collegeCode: 'CAMPUS01',
    department: 'Computer Science and Engineering',
    year: '3rd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: 'c99c8ffb7d1c4b32a828435da7f34dfe00228d5a0f1d0b39b4baf3d893246f65',
  },
  {
    name: 'Ananya Reddy',
    mobile: '9849011223',
    sid: 'VITS-2204',
    college: COLLEGE_NAME,
    collegeCode: 'CAMPUS01',
    department: 'Computer Science and Engineering',
    year: '2nd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: '172afe9eb2c56af88ef95bcbd3dbf70f28da9e2fe2cedc41b8a7c72b4da3b99b',
  },
  {
    name: 'Karthik Varma',
    mobile: '9849022334',
    sid: 'VITS-2219',
    college: COLLEGE_NAME,
    collegeCode: 'CAMPUS01',
    department: 'Computer Science and Engineering',
    year: '4th Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: '7f3b53312fcd46b80644cc9be5eed65101a23af81b2553ddb29e8d024b72a1a8',
  },
  {
    name: 'Sravan Kumar',
    mobile: '9063405925',
    sid: 'VFSTR-2201',
    college: "Vignan's Foundation for Science, Technology & Research",
    collegeCode: 'CAMPUS02',
    department: 'Computer Science and Engineering',
    year: '3rd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: 'c99c8ffb7d1c4b32a828435da7f34dfe00228d5a0f1d0b39b4baf3d893246f65',
  },
  {
    name: 'Sravan Kumar',
    mobile: '9063405925',
    sid: 'JNTUH-2201',
    college: 'JNTU Hyderabad College of Engineering',
    collegeCode: 'CAMPUS03',
    department: 'Computer Science and Engineering',
    year: '3rd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: 'c99c8ffb7d1c4b32a828435da7f34dfe00228d5a0f1d0b39b4baf3d893246f65',
  },
  {
    name: 'Sravan Kumar',
    mobile: '9063405925',
    sid: 'OUCE-2201',
    college: 'Osmania University College of Engineering',
    collegeCode: 'CAMPUS04',
    department: 'Computer Science and Engineering',
    year: '3rd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: 'c99c8ffb7d1c4b32a828435da7f34dfe00228d5a0f1d0b39b4baf3d893246f65',
  },
  {
    name: 'Sravan Kumar',
    mobile: '9063405925',
    sid: 'CBIT-2201',
    college: 'CBIT — Chaitanya Bharathi Institute of Technology',
    collegeCode: 'CAMPUS05',
    department: 'Computer Science and Engineering',
    year: '3rd Year',
    email: '',
    address: '',
    emergencyContact: '',
    photo: null,
    h: 'c99c8ffb7d1c4b32a828435da7f34dfe00228d5a0f1d0b39b4baf3d893246f65',
  },
];

export const ADMIN_HASH = '85f2124bf94e9df27e016bb78dd70343d4e55b28ab879cecc62ad37c65fa28d3';

export const OFFLINE_STAFF: Array<StaffMember & { pwh: string }> = [
  { id: 'H1', n: 'Capt. Rao', r: 'Chief Security Officer', m: 'green', ph: '9848011111', cid: 'SEC01', pwh: '9234ebf40bfed92c58c2c2f8a8f352cd20d787fa0930ce4a8354adca9128e09c', sos: true },
  { id: 'H2', n: 'Mr. Suresh Babu', r: 'Security Supervisor', m: 'green', ph: '9848022222', cid: 'SEC02', pwh: '345037e2630f83cb9fa3b6f11547b9ded1b5ed309e780298cf10ffeb18241810', sos: true },
  { id: 'P1', n: 'Miss Priya Devi', r: 'Green & Facilities Coordinator', m: 'green', ph: '9848012345', cid: 'SEC03', pwh: 'adbb594f37dbc7968976afd997a8426a338f82d1b5727376946de0ee5a8f6c45', sos: false },
  { id: 'D1', n: 'Dr. Prasad Reddy', r: 'Campus Head', m: 'drug', ph: '9848044444', cid: 'CHD01', pwh: '73aa7216e790db9a3d2a001259b24da305eb5859c576c80644228a94797c97d1', sos: false },
  { id: 'D2', n: 'Mr. Venkat Rao', r: 'Chief Proctor', m: 'drug', ph: '9848055555', cid: 'CHD02', pwh: 'a59a7fc4716f569103438e87c07b8bd2ddf7b1b664e6910c1d8ecafa0feab223', sos: false },
  { id: 'W1', n: 'Prof. Meera Devi', r: 'Women’s Cell Head', m: 'women', ph: '9848066666', cid: 'WOM01', pwh: '9f46323b789d526d71c5f58eadd83761e87c5858eb450c72df32091c2eb77dd9', sos: false },
  { id: 'W2', n: 'Dr. Lakshmi Nair', r: 'Women’s Cell Counsel', m: 'women', ph: '9848077777', cid: 'WOM02', pwh: '619892b2080311278ada6815852923ceceee0b09c7116e7a4c8b3700e46a452e', sos: false },
  { id: 'C1', n: 'Dr. Anil Sharma', r: 'Counsellor', m: 'well', ph: '9848088888', cid: 'WEL01', pwh: 'cb31d696f0df4eee42676a28eacfdd6643974b6d546f9fdb2d57f1727c03af52', sos: false },
  { id: 'C2', n: 'Ms. Sneha Iyer', r: 'Student Counsellor', m: 'well', ph: '9848099999', cid: 'WEL02', pwh: '1d47f3acf95a02308cc67eb3e426a0847989ba53825bbfd5d2fe82a70bbecfcd', sos: false },
  { id: 'M1', n: 'Nurse Kavita', r: 'Campus Nurse', m: 'medical', ph: '9848010101', cid: 'MED01', pwh: 'b9dec99402386f16005c7301587d75b2b18a310cbdf3751e6daac06bf96676c6', sos: false },
  { id: 'M2', n: 'Dr. Rahul Verma', r: 'Campus Doctor', m: 'medical', ph: '9848020202', cid: 'MED02', pwh: '1ea1718528d9dcb9236bdab32aef0c61b34a2510d1609b40493329d26f23be94', sos: false },
];

export function createInitialOfflineBootstrap(): BootstrapPayload {
  const now = Date.now();
  const resNotes: Record<string, string> = {
    'Water leakage': 'Plumber fixed the leaking valve and verified water pressure. Thank you for reporting.',
    'Electricity overuse': 'Switched off unused lab/hall appliances and notified floor attendant.',
    'Garbage & waste': 'Housekeeping cleared the bins and sanitized the area.',
    'Fainting or unconscious': 'Campus nurse attended promptly; student rested and recovered safely.',
  };

  const raw: Array<[string, string, string, string, 'Received' | 'In review' | 'Resolved', number, boolean, string, string, string]> = [
    ['green', 'Water leakage', 'Tap running continuously in 2nd floor washroom', 'Block C', 'Resolved', 1, false, 'Sravan Kumar', 'VITS-2201', '9063405925'],
    ['green', 'Garbage & waste', 'Overflowing waste bins behind main canteen', 'Canteen', 'In review', 2, false, 'Sravan Kumar', 'VITS-2201', '9063405925'],
    ['green', 'Electricity overuse', 'Lights and fans left on in empty computer lab', 'Block C', 'Resolved', 3, false, 'Ananya Reddy', 'VITS-2204', '9849011223'],
    ['drug', 'Alcohol on campus', 'Group spotted near ground boundary after 9 pm', 'Ground', 'Received', 0.5, true, 'Anonymous', 'Hidden', '9849022334'],
    ['women', 'Harassment', 'Verbal harassment reported near main entrance road', 'Main gate', 'In review', 1.5, false, 'Karthik Varma', 'VITS-2219', '9849033445'],
    ['well', 'Bullying or ragging', 'First-year students pressured by seniors in corridor', 'Hostel A', 'Received', 0.8, true, 'Anonymous', 'Hidden', '9849044556'],
    ['green', 'Garbage & waste', 'Plastic litter accumulated outside reading hall', 'Library', 'Resolved', 4, false, 'Student Reporter', 'VITS-2231', '9849055667'],
    ['green', 'Water leakage', 'Pipe joint leaking in Hostel B ground corridor', 'Hostel B', 'In review', 2.2, false, 'Student Reporter', 'VITS-2245', '9849066778'],
    ['drug', 'Substance use', 'Smoke smell reported in Hostel B stairwell', 'Hostel B', 'Received', 1.1, true, 'Anonymous', 'Hidden', '9849077889'],
    ['women', 'Abusive calls or messages', 'Repeated unknown harassing calls to student', 'Hostel A', 'In review', 2.5, false, 'Student Reporter', 'VITS-2252', '9849088990'],
    ['green', 'Electricity overuse', 'Air conditioners running in vacant seminar hall', 'Block C', 'Resolved', 5, false, 'Student Reporter', 'VITS-2260', '9849099001'],
    ['green', 'Water leakage', 'Overhead water tank overflowing on terrace', 'Hostel B', 'Received', 0.4, false, 'Student Reporter', 'VITS-2274', '9849010203'],
    ['women', 'Unsafe area', 'Street light not working on pathway toward ground', 'Ground', 'Received', 0.6, false, 'Sravan Kumar', 'VITS-2201', '9063405925'],
    ['medical', 'Fainting or unconscious', 'Student felt dizzy and fainted in reading hall', 'Library', 'Resolved', 3.2, false, 'Student Reporter', 'VITS-2288', '9849020304'],
    ['medical', 'Injury or accident', 'Minor ankle sprain during evening sports practice', 'Ground', 'In review', 0.3, false, 'Student Reporter', 'VITS-2291', '9849030405'],
    ['drug', 'Selling or supply', 'Suspicious outsider near canteen side gate', 'Canteen', 'Received', 0.2, true, 'Anonymous', 'Hidden', '9849040506'],
  ];

  const rules: Record<string, string> = { 'women|Unsafe area': 'H2' };
  const staff = OFFLINE_STAFF.map(({ pwh, ...rest }) => rest);
  const reports: Report[] = raw.map((d, i) => {
    const time = now - Math.round(d[5] * 864e5);
    const tr = triageIssue(d[0], d[1], d[2]);
    return {
      id: `R${1001 + i}`,
      mod: d[0],
      type: d[1],
      text: d[2],
      loc: d[3],
      status: d[4],
      time,
      anon: d[6],
      by: d[7],
      sid: d[8],
      mobile: d[9],
      photo: null,
      to: '',
      escalated: i === 3 || i === 5,
      ...tr,
      log: d[4] === 'Resolved' ? [{ by: 'P1', t: resNotes[d[1]] || 'Issue inspected on site and resolved.', time: time + 36e5, st: 'Resolved' }] : [],
      chat: [],
    };
  });

  // Auto-assign balanced
  const notes: BootstrapPayload['notes'] = [];
  for (const r of reports) {
    const ruleTarget = rules[`${r.mod}|${r.type}`];
    if (ruleTarget) {
      r.to = ruleTarget;
    } else {
      const candidates = staff.filter((s) => s.m === r.mod);
      if (candidates.length) {
        candidates.sort((a, b) => {
          const oa = reports.filter((x) => x.to === a.id && x.status !== 'Resolved').length;
          const ob = reports.filter((x) => x.to === b.id && x.status !== 'Resolved').length;
          return oa - ob;
        });
        r.to = candidates[0].id;
      } else {
        r.to = 'none';
      }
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
    college: OFFLINE_COLLEGES[0],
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
    contacts: [{ id: 1, name: 'Parent (Home)', ph: '9063405925', rel: 'Parent' }],
    notifications: [
      {
        id: 'N1',
        type: 'Safety Update',
        title: 'Ground Pathway Lighting Inspection',
        body: 'Maintenance & Security team scheduled street light replacement near North Campus Ground tonight at 7:00 PM.',
        time: now - 18e5,
        unread: true,
      },
      {
        id: 'N2',
        type: 'College Announcement',
        title: 'Vignan Institute of Technology and Science — Safety Drive',
        body: 'All students are encouraged to save emergency contacts in Safe Walk and report water/power leaks promptly.',
        time: now - 72e5,
        unread: true,
      },
      {
        id: 'N3',
        type: 'Administration Message',
        title: '24/7 Subhadra Shakti & Medical Desk Active',
        body: 'Direct coordinator call & WhatsApp routing is active across Main Campus, North Campus, and Hostel Zone.',
        time: now - 216e5,
        unread: false,
      },
      {
        id: 'N4',
        type: 'Report Update',
        title: 'Report R1001 Resolved',
        body: 'Water leakage at Block C 2nd floor washroom has been fixed by facilities team.',
        time: now - 432e5,
        unread: false,
      },
    ],
    ann: {
      text: 'Welcome to CampusGuard at Vignan Institute of Technology and Science. Report any campus, safety, or medical concern in 30 seconds.',
      time: now - 36e5,
    },
    annDismissed: false,
    notes,
    rules,
    booking: null,
  };
}
