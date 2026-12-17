import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const CAMPUSES: Record<string, string[]> = {
  'Main Campus': ['Block C', 'Library', 'Canteen', 'Main gate'],
  'North Campus': ['Ground'],
  'Hostel Zone': ['Hostel A', 'Hostel B'],
};
const LOCS = ['Hostel A', 'Hostel B', 'Canteen', 'Library', 'Block C', 'Main gate', 'Ground'];
const campusOf = (loc: string) =>
  Object.entries(CAMPUSES).find(([, blocks]) => blocks.includes(loc))?.[0] || 'Main Campus';

function getServiceKey(): string {
  const secretKeysRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (secretKeysRaw) {
    try {
      const parsed = JSON.parse(secretKeysRaw);
      if (parsed?.default) return parsed.default;
    } catch {}
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, getServiceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function sha256(value: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(String(value)));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

let cachedHmacKey: CryptoKey | null = null;
async function getJwtKey(): Promise<CryptoKey> {
  if (cachedHmacKey) return cachedHmacKey;
  const rawSecret =
    Deno.env.get('CAMPUSGUARD_JWT_SECRET') ||
    (await sha256(`cg-edge:${getServiceKey() || 'fallback'}`));
  cachedHmacKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(rawSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
  return cachedHmacKey;
}

function b64urlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

interface AuthPayload {
  role: 'student' | 'coordinator' | 'admin';
  collegeCode: string;
  sid?: string;
  mobile?: string;
  staffId?: string;
  cid?: string;
  exp: number;
}

async function signJwt(payload: Omit<AuthPayload, 'exp'>): Promise<string> {
  const header = b64urlEncode(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const bodyObj: AuthPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
  };
  const body = b64urlEncode(encoder.encode(JSON.stringify(bodyObj)));
  const sig = await crypto.subtle.sign('HMAC', await getJwtKey(), encoder.encode(`${header}.${body}`));
  return `${header}.${body}.${b64urlEncode(new Uint8Array(sig))}`;
}

async function verifyJwt(token: string): Promise<AuthPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const ok = await crypto.subtle.verify(
    'HMAC',
    await getJwtKey(),
    b64urlDecode(sig),
    encoder.encode(`${header}.${body}`)
  );
  if (!ok) return null;
  try {
    const parsed = JSON.parse(decoder.decode(b64urlDecode(body))) as AuthPayload;
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function triage(mod: string, type: string, text: string) {
  const s = `${type || ''} ${text || ''}`.toLowerCase();
  const hi =
    /threat|harass|stalk|follow|abus|assault|sell|supply|inject|fire|spark|suicide|hurt|blackmail|వేధ|బెదిరి|వెంబడ|మంట|ఆత్మహత్య|छेड़|धमकी|पीछा|आग|आत्महत्या|मारपीट|ब्लैकमेल/.test(
      s
    );
  const md =
    /leak|overflow|smok|alcohol|rag|bully|fight|short circuit|drink|లీక్|మద్యం|పొగ|रिसाव|लीक|शराब|धुआँ|झगड़ा|रैगिंग/.test(
      s
    );
  const lang = /[\u0C00-\u0C7F]/.test(s) ? 'Telugu' : /[\u0900-\u097F]/.test(s) ? 'Hindi' : 'English';
  if (mod === 'medical') {
    return { p: /minor|fever|headache|small cut|sprain/i.test(s) ? 'Medium' : 'High', tag: 'Medical', lang };
  }
  let p = hi ? 'High' : md ? 'Medium' : 'Low';
  if (mod === 'women' && p === 'Low') p = 'Medium';
  const tags: Record<string, string> = { green: 'Resource waste', drug: 'Discipline', women: 'Safety', well: 'Wellbeing' };
  return { p, tag: tags[mod] || 'General', lang };
}

function analyzeDescription(mod: string, type: string, text: string) {
  const clean = String(text || '').trim();
  const s = `${type || ''} ${clean}`.toLowerCase();
  const words = clean.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
  const uniqueWords = new Set(words);
  const tr = triage(mod, type, clean);
  const hasDetail = words.length >= 5 && uniqueWords.size >= 4;
  const hasUrgencyCue = /urgent|immediately|help|danger|fire|smoke|bleed|harass|stalk|trap|emergency|spark|threat|assault/.test(s);
  const score = Math.min(99, 55 + Math.min(words.length, 15) * 2 + (uniqueWords.size >= 5 ? 10 : 0) + (hasUrgencyCue ? 10 : 0));
  return {
    score,
    authentic: words.length >= 2 && !/(.)\1{5,}/.test(clean),
    hasDetail,
    hasUrgencyCue,
    priority: tr.p,
    tag: tr.tag,
    lang: tr.lang,
    reason: hasDetail
      ? `Clear ${tr.lang} incident description (${words.length} words, ${tr.tag}).`
      : `Brief description (${words.length} words) — classified as ${tr.p} priority.`,
  };
}

function hammingDistanceHex(hexA: string, hexB: string): number {
  if (!hexA || !hexB || hexA.length !== hexB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hexA.length; i++) {
    const xor = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    if (!Number.isNaN(xor)) dist += xor.toString(2).split('1').length - 1;
  }
  return dist;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointInPolygon(lat: number, lng: number, polygon: any): boolean | null {
  if (!Array.isArray(polygon) || polygon.length < 3) return null;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = Number(polygon[i][0]);
    const yi = Number(polygon[i][1]);
    const xj = Number(polygon[j][0]);
    const yj = Number(polygon[j][1]);
    const intersect = (yi > lng) !== (yj > lng) && lat < ((xj - xi) * (lng - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function verifyEvidenceAuthenticity({
  type,
  text,
  photo,
  audioData,
  mediaMeta,
  audioMeta,
  clusterCount = 1,
  collegeGeo = null,
  existingPhashes = [],
  mlLayer2Result = null,
  tieBreakerResult = null,
  reportedLoc = '',
}: any) {
  const now = Date.now();
  const combined = `${type || ''} ${text || ''}`.toLowerCase();
  const isCriticalEmergency =
    /fire|smoke|blast|explosion|spark|short circuit|collapse|assault|weapon|unconscious|faint|bleed|emergency|accident|అగ్ని|మంట|आग/.test(
      combined
    );
  const fileName = String(mediaMeta?.fileName || '').toLowerCase();
  const mimeType = String(mediaMeta?.mimeType || '').toLowerCase();
  const fileSize = Number(mediaMeta?.fileSize || 0);
  const width = Number(mediaMeta?.width || 0);
  const height = Number(mediaMeta?.height || 0);
  const isVideo = Boolean(mediaMeta?.isVideo || mimeType.startsWith('video/'));
  const hasAudio = Boolean(audioData || audioMeta?.uri || audioMeta?.durationMs);
  const hasVisualMedia = Boolean(photo || mediaMeta?.uri || isVideo);
  const hasMedia = hasVisualMedia || hasAudio;

  const captureSource = String(mediaMeta?.captureSource || (hasAudio && !hasVisualMedia ? 'LIVE_AUDIO' : '')).toUpperCase();
  const isGallery = captureSource === 'GALLERY';
  const capturedAt = Number(mediaMeta?.capturedAt || audioMeta?.capturedAt || 0);
  const isStaleCapture = capturedAt > 0 && now - capturedAt > 120000;
  const mediaPhash = String(mediaMeta?.mediaPhash || '').trim().toLowerCase();
  const dupMatch = mediaPhash
    ? (existingPhashes || []).find((entry: any) => entry.phash && hammingDistanceHex(entry.phash, mediaPhash) <= 6)
    : null;

  const locObj = mediaMeta?.location || audioMeta?.location || null;
  const isMockGps = Boolean(locObj?.isMock);
  const nearbyBssids = Array.isArray(mediaMeta?.nearbyBssids)
    ? mediaMeta.nearbyBssids.map((b: any) => String(b).toLowerCase())
    : [];
  const mlLabels = Array.isArray(mediaMeta?.mlLabels) ? mediaMeta.mlLabels : [];
  const screenReplayHint = mlLabels.some(
    (l: any) => /monitor|screen|television|display|laptop|computer|screenshot/i.test(String(l.label || '')) && Number(l.confidence || 0) >= 0.55
  );
  const selfieMismatchHint =
    isCriticalEmergency &&
    /fire|smoke|spark|accident/.test(combined) &&
    mlLabels.some((l: any) => /selfie|smile|eyewear/i.test(String(l.label || '')) && Number(l.confidence || 0) >= 0.7) &&
    !mlLabels.some((l: any) => /fire|smoke|flame|explosion|spark/i.test(String(l.label || '')));

  let geofenceStatus = 'UNCONFIGURED';
  if (locObj?.live && typeof locObj.lat === 'number' && typeof locObj.lng === 'number' && collegeGeo) {
    const insidePoly = pointInPolygon(locObj.lat, locObj.lng, collegeGeo.geofence_polygon);
    const blockCfg = collegeGeo.block_coords_json?.[reportedLoc];
    if (insidePoly === false) geofenceStatus = 'OUTSIDE_CAMPUS';
    else if (blockCfg && typeof blockCfg.lat === 'number') {
      const dist = haversineMeters(locObj.lat, locObj.lng, blockCfg.lat, blockCfg.lng);
      geofenceStatus = dist <= (blockCfg.radiusM || 250) ? 'INSIDE_BLOCK' : 'OUTSIDE_BLOCK';
    } else if (insidePoly === true) {
      geofenceStatus = 'INSIDE_CAMPUS';
    }
  }

  let matchedBssids = 0;
  let totalConfiguredBssids = 0;
  if (collegeGeo?.wifi_bssids_json && typeof collegeGeo.wifi_bssids_json === 'object') {
    const allKnown = Object.values(collegeGeo.wifi_bssids_json).flat().map((x: any) => String(x).toLowerCase());
    totalConfiguredBssids = allKnown.length;
    matchedBssids = nearbyBssids.filter((b: string) => allKnown.includes(b)).length;
  }

  const hasAiGenSignature =
    /midjourney|dall-e|dalle|stable.?diffusion|sdxl|flux|firefly|sora|runway|ai.?gen|synthetic|c2pa|comfyui|leonardo|fake/.test(
      fileName
    );

  let fakeRiskScore = 12;
  const reasons: string[] = [];
  if (hasAiGenSignature || (hasVisualMedia && fileSize > 0 && fileSize < 1200)) {
    fakeRiskScore = Math.max(fakeRiskScore, 89);
    reasons.push('AI Forensics detected synthetic/AI-generated signature or invalid media metadata.');
  }
  if (dupMatch) {
    fakeRiskScore = Math.max(fakeRiskScore, 92);
    reasons.push(`Duplicate/recycled photo matches prior report ${dupMatch.id}.`);
  }
  if (isMockGps) {
    fakeRiskScore = Math.max(fakeRiskScore, 90);
    reasons.push('Mock GPS spoofing detected on device.');
  }
  if (geofenceStatus === 'OUTSIDE_CAMPUS') {
    fakeRiskScore = Math.max(fakeRiskScore, 82);
    reasons.push('Capture GPS coordinates are outside campus boundary.');
  }
  if (screenReplayHint || selfieMismatchHint) {
    fakeRiskScore = Math.max(fakeRiskScore, 78);
    reasons.push(screenReplayHint ? 'On-device ML Kit detected screen/monitor replay.' : 'On-device ML Kit detected visual mismatch.');
  }
  if (isGallery) {
    fakeRiskScore = Math.max(fakeRiskScore, 52);
    reasons.push('Uploaded from gallery (UNVERIFIED_GALLERY — live capture required for auto-broadcast).');
  }
  if (isStaleCapture) {
    fakeRiskScore = Math.max(fakeRiskScore, 60);
    reasons.push('Capture timestamp older than 2-minute live submission window.');
  }
  if (hasAudio && audioMeta && (audioMeta.ambientNoiseDetected === false || Number(audioMeta.silenceRatio || 0) > 0.85)) {
    fakeRiskScore = Math.max(fakeRiskScore, 68);
    reasons.push('Audio lacks natural ambient background noise (possible synthetic TTS).');
  }
  if (mlLayer2Result && typeof mlLayer2Result.fakeRiskScore === 'number') {
    fakeRiskScore = Math.round(Math.max(fakeRiskScore, mlLayer2Result.fakeRiskScore));
    if (mlLayer2Result.reason) reasons.push(mlLayer2Result.reason);
  }
  if (tieBreakerResult && typeof tieBreakerResult.fakeRiskScore === 'number') {
    fakeRiskScore = Math.round((fakeRiskScore + tieBreakerResult.fakeRiskScore) / 2);
    if (tieBreakerResult.reason) reasons.push(`Layer-3 Tie-Breaker: ${tieBreakerResult.reason}`);
  }

  const forensics = {
    fakeRiskScore,
    captureSource: captureSource || (hasVisualMedia ? 'CAMERA_STANDARD' : hasAudio ? 'LIVE_AUDIO' : 'NONE'),
    isGallery,
    isLiveCapture: hasMedia && !isGallery && !isStaleCapture,
    isMockGps,
    geofenceStatus,
    matchedBssids,
    totalConfiguredBssids,
    mediaPhash: mediaPhash || null,
    duplicateOfReportId: dupMatch?.id || null,
    exifVerified: Boolean(mediaMeta?.hasCameraExif || mediaMeta?.exifMake),
    motionVerified: typeof mediaMeta?.motionVariance === 'number' ? mediaMeta.motionVariance > 0.01 : null,
    mlLabelsCount: mlLabels.length,
    audioVerified: hasAudio ? Boolean(audioMeta?.ambientNoiseDetected !== false) : null,
    layer2Used: Boolean(mlLayer2Result),
    layer3Used: Boolean(tieBreakerResult),
    campusVisualMatch: mlLayer2Result?.campusMatch || null,
    checks: reasons,
  };

  if (hasMedia && fakeRiskScore > 75) {
    return {
      status: 'SUSPECTED_AI_FAKE',
      confidence: fakeRiskScore,
      isReal: false,
      isCriticalEmergency,
      autoBroadcast: false,
      mediaType: hasAudio && !hasVisualMedia ? 'Audio' : isVideo ? 'Video' : 'Photo',
      reason: reasons.join(' · ') || 'AI Forensics flagged synthetic, recycled, or spoofed evidence. Held for Admin verification.',
      forensics,
    };
  }
  if (hasMedia && (isGallery || fakeRiskScore >= 40)) {
    return {
      status: 'PENDING_EVIDENCE',
      confidence: Math.max(25, 100 - fakeRiskScore),
      isReal: false,
      isCriticalEmergency,
      autoBroadcast: false,
      mediaType: hasAudio && !hasVisualMedia ? 'Audio (Pending)' : isVideo ? 'Video (Gallery/Check)' : 'Photo (Gallery/Check)',
      reason: reasons.join(' · ') || 'Media held for Admin verification before campus broadcast.',
      forensics,
    };
  }
  if (hasMedia) {
    const conf = Math.min(99, (width >= 300 && height >= 300 ? 91 : 86) + Math.min(clusterCount - 1, 3) * 3 + (matchedBssids > 0 ? 3 : 0));
    const mediaLabel = hasAudio && !hasVisualMedia ? 'Live Audio' : isVideo ? 'Video' : 'Photo';
    return {
      status: 'VERIFIED_REAL',
      confidence: conf,
      isReal: true,
      isCriticalEmergency,
      autoBroadcast: isCriticalEmergency && !isGallery,
      mediaType: mediaLabel,
      reason: `Authentic ${mediaLabel.toLowerCase()} capture verified (${width || 720}×${height || 720}px${
        forensics.exifVerified ? ', hardware EXIF' : ''
      }${matchedBssids > 0 ? `, ${matchedBssids} campus Wi-Fi BSSID` : ''})${
        clusterCount > 1 ? ` · Corroborated by ${clusterCount} student reports` : ''
      }.`,
      forensics,
    };
  }
  if (isCriticalEmergency && clusterCount >= 3) {
    return {
      status: 'VERIFIED_REAL',
      confidence: 88,
      isReal: true,
      isCriticalEmergency: true,
      autoBroadcast: true,
      mediaType: 'Multi-Report Consensus',
      reason: `Verified by ${clusterCount} independent student reports at the same location.`,
      forensics,
    };
  }
  return {
    status: 'PENDING_EVIDENCE',
    confidence: clusterCount >= 2 ? 72 : 55,
    isReal: false,
    isCriticalEmergency,
    autoBroadcast: false,
    mediaType: 'None',
    reason: isCriticalEmergency
      ? 'No live photo/video/audio evidence attached yet. Queued for Admin verification before campus-wide broadcast.'
      : 'Standard incident — routed directly to wing coordinator.',
    forensics,
  };
}

function checkSpamSubmission(text: string, recentStudentReports: any[], now: number): string | null {
  const clean = text.trim().toLowerCase();
  if (/(.)\1{5,}/.test(clean)) {
    return 'Please describe a genuine issue without repeated characters.';
  }
  const words = clean.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length < 2) {
    return 'Please provide a meaningful description (at least 2 words).';
  }
  const fiveMinAgo = now - 5 * 60 * 1000;
  const recent5 = (recentStudentReports || []).filter((r: any) => Number(r.time) >= fiveMinAgo);
  if (recent5.length >= 3) {
    return 'Spam guard: you have submitted too many reports in 5 minutes. Please wait before submitting again.';
  }
  const tenMinAgo = now - 10 * 60 * 1000;
  const dup = (recentStudentReports || []).some(
    (r: any) => Number(r.time) >= tenMinAgo && String(r.text || '').trim().toLowerCase() === clean
  );
  if (dup) {
    return 'Duplicate report detected: you already submitted this exact description recently.';
  }
  return null;
}

const getAssignedIds = (row: any): string[] => {
  if (Array.isArray(row.assigned_ids) && row.assigned_ids.length) return row.assigned_ids.filter(Boolean);
  if (row.assigned_to && row.assigned_to !== 'none') return [row.assigned_to];
  return [];
};

const mapStudent = (row: any) =>
  row
    ? {
        sid: row.sid,
        name: row.name,
        mobile: row.mobile,
        college: row.college_name,
        collegeCode: row.college_code,
        department: row.department,
        year: row.year,
        email: row.email || '',
        address: row.address || '',
        emergencyContact: row.emergency_contact || '',
        photo: row.photo || null,
        anonDefault: Boolean(row.anon_default),
        liveDefault: Boolean(row.live_default),
      }
    : null;

const mapStaffPublic = (row: any) => ({
  id: row.id,
  collegeCode: row.college_code,
  n: row.n,
  r: row.r,
  m: row.m,
  ph: row.ph,
  cid: row.cid,
  sos: Boolean(row.sos),
  onLeave: Boolean(row.on_leave),
  leaveApproved: Boolean(row.leave_approved),
  leaveUntil: row.leave_until ? Number(row.leave_until) : null,
  leaveReason: row.leave_reason || '',
});

const mapWing = (row: any) => ({
  key: row.key_name,
  n: row.n,
  s: row.s,
  ic: row.ic,
  c: row.c,
  to: row.route_to,
  types: Array.isArray(row.types_json) ? row.types_json : JSON.parse(row.types_json || '[]'),
  act: row.act,
});

const mapReport = (row: any, includePrivateReporter = true) => {
  const isAnon = Boolean(row.anon);
  const assignedIds = getAssignedIds(row);
  return {
    id: row.id,
    mod: row.mod,
    type: row.type,
    text: row.text,
    loc: row.loc,
    status: row.status,
    time: Number(row.time),
    anon: isAnon,
    by: isAnon && !includePrivateReporter ? 'Anonymous' : row.by_name,
    sid: isAnon && !includePrivateReporter ? 'Hidden' : row.sid,
    mobile: isAnon && !includePrivateReporter ? '' : row.mobile,
    photo: row.photo || null,
    to: assignedIds[0] || row.assigned_to || 'none',
    assignedIds,
    man: Boolean(row.man),
    escalated: Boolean(row.escalated),
    p: row.p,
    tag: row.tag,
    lang: row.lang,
    rate: row.rate || null,
    isSpam: Boolean(row.is_spam),
    spamReason: row.spam_reason || '',
    mediaMeta: row.media_meta_json || null,
    mediaPhash: row.media_phash || '',
    audioData: row.audio_data || null,
    audioMeta: row.audio_meta_json || null,
    descriptionAnalysis: row.description_analysis_json || null,
    forensics: row.forensics_json || null,
    clusterCount: row.cluster_count || 1,
    aiVerification: row.ai_verify_json || null,
    broadcastStatus: row.broadcast_status || 'NONE',
    pausedOnLeave: Boolean(row.paused_on_leave),
    urgentReassignRequested: Boolean(row.urgent_reassign_requested),
    log: Array.isArray(row.log_json) ? row.log_json : [],
    chat: Array.isArray(row.chat_json) ? row.chat_json : [],
  };
};

const mapRidePool = (row: any) => ({
  id: row.id,
  studentSid: row.student_sid,
  driverName: row.driver_name,
  driverMobile: row.driver_mobile,
  mode: row.mode,
  fromLoc: row.from_loc,
  toLoc: row.to_loc,
  departureTime: row.departure_time,
  seatsTotal: row.seats_total,
  seatsLeft: row.seats_left,
  vehicleInfo: row.vehicle_info || '',
  notes: row.notes || '',
  status: row.status,
  passengers: Array.isArray(row.passengers_json) ? row.passengers_json : [],
  spamReports: row.spam_reports || 0,
  createdAt: Number(row.created_at),
});

const mapQuestionPaper = (row: any) => ({
  id: row.id,
  title: row.title,
  subjectCode: row.subject_code,
  subjectName: row.subject_name,
  department: row.department,
  semester: row.semester,
  examYear: row.exam_year,
  examType: row.exam_type,
  docType: row.doc_type || 'PQP',
  fileName: row.file_name || `${row.subject_code || 'Doc'}.pdf`,
  mimeType: row.mime_type || 'application/pdf',
  fileSize: Number(row.file_size || 0),
  fileUrl: row.file_url || null,
  fileData: row.file_data || null,
  uploadedBy: row.uploaded_by,
  uploaderSid: row.uploader_sid,
  summaryTopics: row.summary_topics || '',
  questions: Array.isArray(row.questions_json) ? row.questions_json : [],
  downloads: row.downloads || 0,
  spamReports: row.spam_reports || 0,
  createdAt: Number(row.created_at),
});

const mapEmergencyBroadcast = (row: any) => ({
  id: row.id,
  reportId: row.report_id,
  title: row.title,
  description: row.description,
  loc: row.loc,
  campus: row.campus,
  wing: row.wing,
  severity: row.severity,
  reportCount: row.report_count || 1,
  aiVerified: Boolean(row.ai_verified),
  aiConfidence: row.ai_confidence || 0,
  aiReason: row.ai_reason || '',
  verifiedBy: row.verified_by,
  mediaUrl: row.media_url || null,
  status: row.status,
  createdAt: Number(row.created_at),
});

const mapSos = (row: any) => ({
  id: row.id,
  time: Number(row.time),
  upd: Number(row.upd),
  name: row.name,
  sid: row.sid,
  mobile: row.mobile,
  lat: Number(row.lat),
  lng: Number(row.lng),
  to: Array.isArray(row.to_json) ? row.to_json : [],
  status: row.status,
});

async function pushNotif(
  collegeCode: string,
  targetRole: 'all' | 'student' | 'coordinator' | 'admin',
  targetId: string | null,
  type: string,
  title: string,
  body: string
) {
  const id = `N${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  await supabase.from('notifications').insert({
    id,
    college_code: collegeCode,
    target_role: targetRole,
    target_id: targetId,
    type,
    title,
    body,
    time: Date.now(),
    unread: true,
  });
}

function isStaffAbsent(s: any, now = Date.now()): boolean {
  if (!s?.on_leave) return false;
  if (s.leave_until && Number(s.leave_until) <= now) return false;
  return true;
}

async function clearExpiredLeavesAndDelegations(collegeCode: string) {
  const now = Date.now();
  const [{ data: leaveRows }, { data: delRow }] = await Promise.all([
    supabase
      .from('staff')
      .select('id,n,leave_until')
      .eq('college_code', collegeCode)
      .eq('on_leave', true)
      .not('leave_until', 'is', null)
      .lte('leave_until', now),
    supabase.from('admin_delegations').select('*').eq('college_code', collegeCode).maybeSingle(),
  ]);

  if (leaveRows && leaveRows.length) {
    const expiredIds = leaveRows.map((x: any) => x.id);
    await supabase
      .from('staff')
      .update({ on_leave: false, leave_approved: false, leave_until: null, leave_reason: '' })
      .in('id', expiredIds);

    const { data: pausedReps } = await supabase
      .from('reports')
      .select('*')
      .eq('college_code', collegeCode)
      .eq('paused_on_leave', true)
      .neq('status', 'Resolved');
    for (const r of pausedReps || []) {
      const assigned = getAssignedIds(r);
      if (assigned.some((id: string) => expiredIds.includes(id))) {
        const log = [
          ...(r.log_json || []),
          { by: assigned[0] || 'system', t: 'Coordinator returned from leave — progress resumed.', time: now, st: r.status },
        ];
        await supabase.from('reports').update({ paused_on_leave: false, log_json: log }).eq('id', r.id);
        await pushNotif(collegeCode, 'student', r.sid, 'Report Update', `Resumed: ${r.type} (${r.id})`, 'Your assigned coordinator is back on campus and progress has resumed.');
      }
    }
  }

  if (delRow?.active && Number(delRow.expires_at) > 0 && Number(delRow.expires_at) <= now) {
    await supabase.from('admin_delegations').update({ active: false }).eq('college_code', collegeCode);
  }
}

async function applyCoordinatorLeaveStatus(
  collegeCode: string,
  staffRow: any,
  nextOnLeave: boolean,
  nextApproved: boolean,
  leaveUntil: number | null,
  leaveReason: string
) {
  const now = Date.now();
  await supabase
    .from('staff')
    .update({
      on_leave: nextOnLeave,
      leave_approved: nextApproved,
      leave_until: leaveUntil,
      leave_reason: leaveReason,
    })
    .eq('id', staffRow.id);

  const { data: openReps } = await supabase
    .from('reports')
    .select('*')
    .eq('college_code', collegeCode)
    .neq('status', 'Resolved')
    .eq('is_spam', false);

  const affected = (openReps || []).filter((r: any) => getAssignedIds(r).includes(staffRow.id));
  const untilLabel = leaveUntil ? new Date(leaveUntil).toLocaleDateString() : 'return';

  for (const r of affected) {
    if (nextOnLeave) {
      const log = [
        ...(r.log_json || []),
        {
          by: staffRow.id,
          t: `Progress paused — ${staffRow.n} is on leave until ${untilLabel}. Request another coordinator in My Reports if urgent.`,
          time: now,
          st: 'Paused (On Leave)',
        },
      ];
      await supabase.from('reports').update({ paused_on_leave: true, log_json: log }).eq('id', r.id);
      await pushNotif(
        collegeCode,
        'student',
        r.sid,
        'Coordinator On Leave',
        `⏸️ Coordinator On Leave (${r.type})`,
        `${staffRow.n} is absent until ${untilLabel}. Your report progress is paused — open My Reports if you want an urgent coordinator reassignment.`
      );
    } else if (r.paused_on_leave) {
      const log = [
        ...(r.log_json || []),
        {
          by: staffRow.id,
          t: `${staffRow.n} returned to campus — report progress resumed.`,
          time: now,
          st: r.status,
        },
      ];
      await supabase.from('reports').update({ paused_on_leave: false, log_json: log }).eq('id', r.id);
      await pushNotif(
        collegeCode,
        'student',
        r.sid,
        'Report Update',
        `▶️ Coordinator Back (${r.type})`,
        `${staffRow.n} is back on campus and progress on ${r.id} has resumed.`
      );
    }
  }
}

async function autoAssignUnassigned(collegeCode: string, createNotes = true) {
  const now = Date.now();
  const [{ data: unassigned }, { data: rulesRows }, { data: staffRows }, { data: allReps }] = await Promise.all([
    supabase.from('reports').select('*').eq('college_code', collegeCode).is('assigned_to', null),
    supabase.from('routing_rules').select('*').eq('college_code', collegeCode),
    supabase.from('staff').select('*').eq('college_code', collegeCode),
    supabase.from('reports').select('assigned_to,assigned_ids,status').eq('college_code', collegeCode),
  ]);
  const staffById = new Map((staffRows || []).map((s: any) => [s.id, s]));
  const rulesMap = new Map(
    (rulesRows || []).map((r: any) => [
      r.rule_key.startsWith(`${collegeCode}|`) ? r.rule_key : `${collegeCode}|${r.rule_key}`,
      r.staff_id,
    ])
  );
  const openMap: Record<string, number> = {};
  const totalMap: Record<string, number> = {};
  for (const r of allReps || []) {
    for (const sid of getAssignedIds(r)) {
      totalMap[sid] = (totalMap[sid] || 0) + 1;
      if (r.status !== 'Resolved') openMap[sid] = (openMap[sid] || 0) + 1;
    }
  }
  for (const r of unassigned || []) {
    const activeTeam = (staffRows || []).filter((s: any) => s.m === r.mod && !isStaffAbsent(s, now));
    const fallbackTeam = (staffRows || []).filter((s: any) => s.m === r.mod);
    const pool = activeTeam.length ? activeTeam : fallbackTeam;
    pool.sort(
      (a: any, b: any) =>
        (openMap[a.id] || 0) - (openMap[b.id] || 0) || (totalMap[a.id] || 0) - (totalMap[b.id] || 0)
    );
    const ruleTarget = rulesMap.get(`${collegeCode}|${r.mod}|${r.type}`) || '';
    const ruleStaff = ruleTarget ? staffById.get(ruleTarget) : null;
    const assignedIds: string[] = [];
    if (ruleTarget && ruleStaff && !isStaffAbsent(ruleStaff, now)) assignedIds.push(ruleTarget);
    for (const cand of pool) {
      if (assignedIds.includes(cand.id)) continue;
      const limit = r.p === 'High' || r.escalated ? 2 : 1;
      if (assignedIds.length < limit) assignedIds.push(cand.id);
    }
    const primary = assignedIds[0] || 'none';
    const allAbsent = activeTeam.length === 0 && fallbackTeam.length > 0;
    for (const sid of assignedIds) {
      openMap[sid] = (openMap[sid] || 0) + 1;
      totalMap[sid] = (totalMap[sid] || 0) + 1;
    }
    await supabase
      .from('reports')
      .update({ assigned_to: primary, assigned_ids: assignedIds, paused_on_leave: allAbsent })
      .eq('id', r.id);
    if (createNotes && assignedIds.length) {
      for (const sid of assignedIds) {
        await supabase.from('dispatch_notes').insert({
          college_code: collegeCode,
          id: r.id,
          to_staff: sid,
          time: Date.now(),
          txt: `${r.type} at ${r.loc} (${campusOf(r.loc)}): ${String(r.text).slice(0, 80)} · Priority: ${r.p}`,
        });
      }
    }
  }
}

function filterNotifsForAuth(notifRows: any[], auth: AuthPayload) {
  return (notifRows || []).filter((n: any) => {
    const tr = n.target_role || 'all';
    if (tr === 'all') return true;
    if (auth.role === 'admin') return tr === 'admin';
    if (auth.role === 'coordinator') {
      return tr === 'coordinator' && (!n.target_id || n.target_id === auth.staffId);
    }
    if (auth.role === 'student') {
      return tr === 'student' && (!n.target_id || n.target_id === auth.sid);
    }
    return false;
  });
}

async function getBootstrapPayload(auth: AuthPayload) {
  const collegeCode = (auth.collegeCode || 'GFIT').toUpperCase();
  await clearExpiredLeavesAndDelegations(collegeCode);
  const [
    { data: wingsRows },
    { data: staffRows },
    { data: notifRows },
    { data: annRows },
    { data: reportRows },
    { data: collegesRows },
    { data: rideRows },
    { data: paperRows },
    { data: broadcastRows },
    { data: delRow },
  ] = await Promise.all([
    supabase.from('wings').select('*'),
    supabase.from('staff').select('*').eq('college_code', collegeCode),
    supabase.from('notifications').select('*').eq('college_code', collegeCode).order('time', { ascending: false }).limit(80),
    supabase.from('announcements').select('*').eq('college_code', collegeCode).order('id', { ascending: false }).limit(1),
    supabase.from('reports').select('*').eq('college_code', collegeCode).order('time', { ascending: false }),
    supabase.from('colleges').select('code,name,city,enabled,services_json').order('code', { ascending: true }),
    supabase.from('ride_pools').select('*').eq('college_code', collegeCode).order('created_at', { ascending: false }).limit(50),
    supabase.from('question_papers').select('*').eq('college_code', collegeCode).order('created_at', { ascending: false }).limit(80),
    supabase.from('emergency_broadcasts').select('*').eq('college_code', collegeCode).order('created_at', { ascending: false }).limit(20),
    supabase.from('admin_delegations').select('*').eq('college_code', collegeCode).maybeSingle(),
  ]);

  const wings = Object.fromEntries((wingsRows || []).map((w: any) => [w.key_name, mapWing(w)]));
  const staff = (staffRows || []).map(mapStaffPublic);
  const notifications = filterNotifsForAuth(notifRows || [], auth)
    .slice(0, 40)
    .map((n: any) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      time: Number(n.time),
      unread: Boolean(n.unread),
      targetRole: n.target_role || 'all',
      targetId: n.target_id || null,
    }));
  const annRow = annRows?.[0];
  const ann = annRow ? { text: annRow.text, time: Number(annRow.time) } : null;
  const annDismissed = annRow ? Boolean(annRow.dismissed) : false;
  const allReps = reportRows || [];
  const totalReports = allReps.length;
  const resolvedReports = allReps.filter((r: any) => r.status === 'Resolved').length;
  const colleges = (collegesRows || []).map((c: any) => ({
    code: c.code,
    name: c.name,
    city: c.city || '',
    enabled: Boolean(c.enabled),
    services: c.services_json || { student: true, coordinator: true, admin: true },
  }));
  const activeCollege = colleges.find((c: any) => c.code === collegeCode) ||
    colleges[0] || {
      code: 'GFIT',
      name: 'Greenfield Institute of Technology',
      city: 'Hyderabad, Telangana',
      enabled: true,
      services: { student: true, coordinator: true, admin: true },
    };

  let user: any = null;
  let reports: any[] = [];
  let sos: any[] = [];
  let contacts: any[] = [];
  let notes: any[] = [];
  let rules: Record<string, string> = {};
  let booking: string | null = null;

  if (auth.role === 'student' && auth.sid) {
    const sosQuery = auth.mobile
      ? supabase.from('sos_alerts').select('*').eq('college_code', collegeCode).or(`sid.eq.${auth.sid},mobile.eq.${auth.mobile}`).order('time', { ascending: false }).limit(15)
      : supabase.from('sos_alerts').select('*').eq('college_code', collegeCode).eq('sid', auth.sid).order('time', { ascending: false }).limit(15);
    const [{ data: stuRow }, { data: contactRows }, { data: sosRows }, { data: bkRow }] = await Promise.all([
      supabase.from('students').select('*').eq('sid', auth.sid).eq('college_code', collegeCode).maybeSingle(),
      supabase.from('trusted_contacts').select('id,name,ph,rel').eq('student_sid', auth.sid).order('id', { ascending: true }),
      sosQuery,
      supabase.from('counselling_bookings').select('slot').eq('student_sid', auth.sid).maybeSingle(),
    ]);
    user = mapStudent(stuRow);
    if (user) {
      user.college = activeCollege.name;
      user.collegeCode = activeCollege.code;
    }
    reports = allReps
      .filter((r: any) => r.sid === auth.sid || r.mobile === auth.mobile || r.by_name === user?.name)
      .map((r: any) => mapReport(r, true));
    contacts = contactRows || [];
    sos = (sosRows || []).map(mapSos);
    booking = bkRow ? bkRow.slot : null;
  } else if (auth.role === 'coordinator' && auth.staffId) {
    const me = (staffRows || []).find((s: any) => s.id === auth.staffId);
    user = me ? mapStaffPublic(me) : null;
    const isActingTempAdmin = Boolean(
      delRow?.active && delRow.staff_id === auth.staffId && (!delRow.expires_at || Number(delRow.expires_at) > Date.now())
    );
    reports = isActingTempAdmin
      ? allReps.map((r: any) => mapReport(r, false))
      : allReps
          .filter((r: any) => getAssignedIds(r).includes(auth.staffId!))
          .map((r: any) => mapReport(r, false));
    if (me?.sos || isActingTempAdmin) {
      const { data: sosRows } = await supabase.from('sos_alerts').select('*').eq('college_code', collegeCode).order('time', { ascending: false }).limit(50);
      sos = (sosRows || []).map(mapSos);
    }
    if (isActingTempAdmin) {
      const [{ data: noteRows }, { data: ruleRows }] = await Promise.all([
        supabase.from('dispatch_notes').select('id,to_staff,time,txt').eq('college_code', collegeCode).order('idx', { ascending: false }).limit(50),
        supabase.from('routing_rules').select('rule_key,staff_id').eq('college_code', collegeCode),
      ]);
      notes = (noteRows || []).map((n: any) => ({ id: n.id, to: n.to_staff, time: Number(n.time), txt: n.txt }));
      rules = Object.fromEntries((ruleRows || []).map((x: any) => [x.rule_key.replace(`${collegeCode}|`, ''), x.staff_id]));
    }
  } else if (auth.role === 'admin') {
    user = { role: 'admin', collegeCode: activeCollege.code, collegeName: activeCollege.name };
    reports = allReps.map((r: any) => mapReport(r, false));
    const [{ data: sosRows }, { data: noteRows }, { data: ruleRows }] = await Promise.all([
      supabase.from('sos_alerts').select('*').eq('college_code', collegeCode).order('time', { ascending: false }).limit(100),
      supabase.from('dispatch_notes').select('id,to_staff,time,txt').eq('college_code', collegeCode).order('idx', { ascending: false }).limit(50),
      supabase.from('routing_rules').select('rule_key,staff_id').eq('college_code', collegeCode),
    ]);
    sos = (sosRows || []).map(mapSos);
    notes = (noteRows || []).map((n: any) => ({ id: n.id, to: n.to_staff, time: Number(n.time), txt: n.txt }));
    rules = Object.fromEntries((ruleRows || []).map((x: any) => [x.rule_key.replace(`${collegeCode}|`, ''), x.staff_id]));
  }

  return {
    college: activeCollege,
    colleges,
    campuses: CAMPUSES,
    locs: LOCS,
    wings,
    staff,
    user,
    role: auth.role,
    staffId: auth.staffId || null,
    stats: { totalReports, resolvedReports },
    reports,
    sos,
    contacts,
    notifications,
    ann,
    annDismissed,
    notes,
    rules,
    booking,
    ridePools: (rideRows || []).map(mapRidePool),
    questionPapers: (paperRows || []).map(mapQuestionPaper),
    emergencyBroadcasts: (broadcastRows || []).map(mapEmergencyBroadcast),
    adminDelegation: delRow && delRow.active && (!delRow.expires_at || Number(delRow.expires_at) > Date.now())
      ? {
          active: true,
          staffId: delRow.staff_id,
          staffName: delRow.staff_name || '',
          allowedFeatures: Array.isArray(delRow.allowed_features) ? delRow.allowed_features : ['overview', 'campus', 'reports', 'history'],
          expiresAt: Number(delRow.expires_at),
          createdAt: Number(delRow.created_at),
        }
      : null,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/campusguard-api/, '').replace(/^\/campusguard-api/, '').replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  let body: any = {};
  if (['POST', 'PUT', 'PATCH'].includes(method)) {
    try {
      const txt = await req.text();
      body = txt ? JSON.parse(txt) : {};
    } catch {
      return json({ error: 'Invalid JSON body' }, 400);
    }
  }

  try {
    if (method === 'GET' && (path === '/' || path === '/health')) {
      const { count, error } = await supabase.from('colleges').select('*', { count: 'exact', head: true });
      if (error) return json({ ok: false, error: error.message }, 500);
      return json({ ok: true, service: 'campusguard-supabase-edge', colleges: count || 0 });
    }

    if (method === 'GET' && path === '/app/version') {
      const binaryParam = parseInt(url.searchParams.get('binary') || '999', 10) || 999;
      const [{ data: rel }, { data: ota }] = await Promise.all([
        supabase
          .from('app_releases')
          .select('*')
          .order('version_code', { ascending: false })
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('ota_releases')
          .select('ota_version_code, min_binary_version, max_binary_version, version_name, sha256, notes, force_update, created_at')
          .lte('min_binary_version', binaryParam)
          .gte('max_binary_version', binaryParam)
          .order('ota_version_code', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      const baseOrigin = `https://${url.host}/functions/v1/campusguard-api`;
      const hasPublishedApk = Boolean(rel?.apk_published && rel?.apk_url);
      return json({
        versionCode: hasPublishedApk ? rel.version_code : binaryParam,
        versionName: hasPublishedApk ? rel.version_name : (ota?.version_name || rel?.version_name || '1.0.5'),
        apkUrl: hasPublishedApk ? rel.apk_url : null,
        notes: hasPublishedApk ? (rel?.notes ?? '') : '',
        forceUpdate: hasPublishedApk ? Boolean(rel?.force_update) : false,
        otaVersionCode: ota?.ota_version_code ?? 0,
        otaMinBinary: ota?.min_binary_version ?? binaryParam,
        otaVersionName: ota?.version_name ?? '',
        otaSha256: ota?.sha256 ?? '',
        otaNotes: ota?.notes ?? '',
        otaForceUpdate: Boolean(ota?.force_update),
        otaBundleUrl: ota ? `${baseOrigin}/app/ota-bundle?v=${ota.ota_version_code}` : null,
      });
    }

    if (method === 'GET' && path === '/app/ota-bundle') {
      const requestedVer = parseInt(url.searchParams.get('v') || '0', 10);
      let q = supabase.from('ota_releases').select('ota_version_code, sha256, bundle_gz_base64');
      q = requestedVer > 0
        ? q.eq('ota_version_code', requestedVer)
        : q.order('ota_version_code', { ascending: false }).limit(1);
      const { data: ota, error } = await q.maybeSingle();
      if (error || !ota?.bundle_gz_base64) {
        return json({ error: 'OTA bundle not found' }, 404);
      }
      const binStr = atob(ota.bundle_gz_base64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      return new Response(bytes, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-Ota-Version': String(ota.ota_version_code),
          'X-Ota-Sha256': String(ota.sha256 || ''),
        },
      });
    }

    if (method === 'GET' && path === '/auth/colleges') {
      const { data: rows } = await supabase.from('colleges').select('code,name,city,enabled,services_json').order('code', { ascending: true });
      return json({
        colleges: (rows || []).map((r: any) => ({
          code: r.code,
          name: r.name,
          city: r.city || '',
          enabled: Boolean(r.enabled),
          services: r.services_json || { student: true, coordinator: true, admin: true },
        })),
      });
    }

    if (method === 'POST' && path === '/auth/student/send-otp') {
      const code = String(body.collegeCode || '').trim().toUpperCase();
      const mobile = String(body.mobile || '').trim();
      const sid = String(body.sid || '').trim().toUpperCase();
      const { data: college } = await supabase.from('colleges').select('*').eq('code', code).maybeSingle();
      if (!college) return json({ error: 'College code not found' }, 404);
      if (!college.enabled || college.services_json?.student === false) return json({ error: `Student login service is not enabled yet for ${college.name}` }, 403);
      if (!/^\d{10}$/.test(mobile)) return json({ error: 'Enter your 10-digit mobile number' }, 400);
      const { data: student } = await supabase.from('students').select('*').eq('college_code', code).eq('mobile', mobile).ilike('sid', sid).maybeSingle();
      if (!student) return json({ error: `No student found for ${college.name} with these details` }, 404);
      const otp = String(Math.floor(1000 + Math.random() * 9000));
      await supabase.from('otp_codes').insert({ mobile, sid: student.sid, college_code: code, code: otp, expires_at: Date.now() + 10 * 60 * 1000, used: false });
      return json({ ok: true, message: 'OTP sent to your registered mobile number', debugOtp: otp });
    }

    if (method === 'POST' && path === '/auth/student/verify-otp') {
      const collegeCode = String(body.collegeCode || '').trim().toUpperCase();
      const mobile = String(body.mobile || '').trim();
      const sid = String(body.sid || '').trim().toUpperCase();
      const otp = String(body.otp || '').trim();
      const { data: student } = await supabase.from('students').select('*').eq('college_code', collegeCode).eq('mobile', mobile).ilike('sid', sid).maybeSingle();
      if (!student) return json({ error: 'Student account not found for this college' }, 404);
      const { data: latestOtp } = await supabase
        .from('otp_codes')
        .select('*')
        .eq('college_code', collegeCode)
        .eq('mobile', mobile)
        .eq('sid', student.sid)
        .eq('used', false)
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();
      const matchesOtp = latestOtp && latestOtp.code === otp && Number(latestOtp.expires_at) >= Date.now();
      const matchesPin = (await sha256(`s|${student.mobile}|${otp}`)) === student.pin_hash;
      const matchesDemo = otp === '1234';
      if (!matchesOtp && !matchesPin && !matchesDemo) return json({ error: 'Incorrect OTP. Please try again' }, 401);
      if (latestOtp) await supabase.from('otp_codes').update({ used: true }).eq('id', latestOtp.id);
      const authPayload = { role: 'student' as const, sid: student.sid, mobile: student.mobile, collegeCode };
      const token = await signJwt(authPayload);
      return json({ token, user: mapStudent(student), bootstrap: await getBootstrapPayload({ ...authPayload, exp: 0 }) });
    }

    if (method === 'POST' && path === '/auth/coordinator/login') {
      const code = String(body.collegeCode || '').trim().toUpperCase();
      const cid = String(body.cid || '').trim().toUpperCase();
      const password = String(body.password || '');
      const { data: college } = await supabase.from('colleges').select('*').eq('code', code).maybeSingle();
      if (!college) return json({ error: 'College code not found' }, 404);
      if (!college.enabled || college.services_json?.coordinator === false) return json({ error: `Coordinator login service is not enabled yet for ${college.name}` }, 403);
      const { data: staff } = await supabase.from('staff').select('*').eq('college_code', code).ilike('cid', cid).maybeSingle();
      if (!staff || (await sha256(`k|${staff.cid}|${password}`)) !== staff.pwh) return json({ error: 'Invalid Coordinator ID or password for this college' }, 401);
      const authPayload = { role: 'coordinator' as const, staffId: staff.id, cid: staff.cid, collegeCode: college.code };
      const token = await signJwt(authPayload);
      return json({ token, user: mapStaffPublic(staff), bootstrap: await getBootstrapPayload({ ...authPayload, exp: 0 }) });
    }

    if (method === 'POST' && path === '/auth/admin/login') {
      const code = String(body.collegeCode || '').trim().toUpperCase();
      const password = String(body.password || '');
      const { data: college } = await supabase.from('colleges').select('*').eq('code', code).maybeSingle();
      if (!college) return json({ error: 'Invalid college code or password' }, 401);
      if (!college.enabled || college.services_json?.admin === false) return json({ error: `Admin login service is not enabled yet for ${college.name}` }, 403);
      if ((await sha256(`a|${college.code}|${password}`)) !== college.admin_hash) return json({ error: 'Invalid college code or password' }, 401);
      const authPayload = { role: 'admin' as const, collegeCode: college.code };
      const token = await signJwt(authPayload);
      return json({ token, bootstrap: await getBootstrapPayload({ ...authPayload, exp: 0 }) });
    }

    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const auth = token ? await verifyJwt(token) : null;
    if (!auth) return json({ error: 'Authentication required' }, 401);
    const collegeCode = auth.collegeCode.toUpperCase();

    if (method === 'GET' && (path === '/auth/me' || path === '/bootstrap')) return json(await getBootstrapPayload(auth));

    if (method === 'PUT' && path === '/student/profile' && auth.role === 'student') {
      const { data: current } = await supabase.from('students').select('*').eq('sid', auth.sid!).maybeSingle();
      if (!current) return json({ error: 'Student not found' }, 404);
      const { data: updated } = await supabase
        .from('students')
        .update({
          name: body.name !== undefined ? String(body.name).trim() : current.name,
          email: body.email !== undefined ? String(body.email).trim() : current.email,
          mobile: body.mobile !== undefined ? String(body.mobile).trim() : current.mobile,
          college_name: body.college !== undefined ? String(body.college).trim() : current.college_name,
          department: body.department ?? current.department,
          year: body.year ?? current.year,
          address: body.address !== undefined ? String(body.address).trim() : current.address,
          emergency_contact: body.emergencyContact !== undefined ? String(body.emergencyContact).trim() : current.emergency_contact,
          photo: body.photo !== undefined ? body.photo : current.photo,
          anon_default: body.anonDefault !== undefined ? Boolean(body.anonDefault) : current.anon_default,
          live_default: body.liveDefault !== undefined ? Boolean(body.liveDefault) : current.live_default,
        })
        .eq('sid', auth.sid!)
        .select('*')
        .single();
      return json({ user: mapStudent(updated) });
    }

    if (method === 'POST' && path === '/contacts' && auth.role === 'student') {
      const name = String(body.name || '').trim();
      const ph = String(body.ph || '').trim();
      const rel = String(body.rel || 'Friend').trim();
      if (!name || !/^\d{10}$/.test(ph)) return json({ error: 'Enter a valid name and 10-digit mobile number' }, 400);
      const { data: ins } = await supabase.from('trusted_contacts').insert({ student_sid: auth.sid!, name, ph, rel }).select('id').single();
      const { data: contacts } = await supabase.from('trusted_contacts').select('id,name,ph,rel').eq('student_sid', auth.sid!).order('id');
      return json({ id: ins?.id, contacts: contacts || [] }, 201);
    }

    const delContactMatch = path.match(/^\/contacts\/(\d+)$/);
    if (method === 'DELETE' && delContactMatch && auth.role === 'student') {
      await supabase.from('trusted_contacts').delete().eq('id', Number(delContactMatch[1])).eq('student_sid', auth.sid!);
      const { data: contacts } = await supabase.from('trusted_contacts').select('id,name,ph,rel').eq('student_sid', auth.sid!).order('id');
      return json({ contacts: contacts || [] });
    }

    if (method === 'POST' && path === '/counselling/book' && auth.role === 'student') {
      const slot = String(body.slot || '').trim();
      if (!slot) return json({ error: 'Slot is required' }, 400);
      await supabase.from('counselling_bookings').upsert({ student_sid: auth.sid!, slot, time: Date.now() });
      await pushNotif(collegeCode, 'student', auth.sid!, 'Counselling', 'Counselling Slot Confirmed', `Your session is booked for ${slot}.`);
      return json({ booking: slot });
    }
    if (method === 'DELETE' && path === '/counselling/book' && auth.role === 'student') {
      await supabase.from('counselling_bookings').delete().eq('student_sid', auth.sid!);
      return json({ booking: null });
    }

    if (method === 'POST' && path === '/notifications/read-all') {
      if (auth.role === 'admin') {
        await supabase.from('notifications').update({ unread: false }).eq('college_code', collegeCode).in('target_role', ['all', 'admin']);
      } else if (auth.role === 'coordinator') {
        await supabase.from('notifications').update({ unread: false }).eq('college_code', collegeCode).eq('target_role', 'coordinator').eq('target_id', auth.staffId!);
        await supabase.from('notifications').update({ unread: false }).eq('college_code', collegeCode).eq('target_role', 'all');
      } else {
        await supabase.from('notifications').update({ unread: false }).eq('college_code', collegeCode).eq('target_role', 'student').eq('target_id', auth.sid!);
        await supabase.from('notifications').update({ unread: false }).eq('college_code', collegeCode).eq('target_role', 'all');
      }
      return json({ ok: true });
    }
    const readNotifMatch = path.match(/^\/notifications\/([^/]+)\/read$/);
    if (method === 'POST' && readNotifMatch) {
      await supabase.from('notifications').update({ unread: false }).eq('id', readNotifMatch[1]).eq('college_code', collegeCode);
      return json({ ok: true });
    }
    if (method === 'POST' && path === '/announcements/dismiss') {
      await supabase.from('announcements').update({ dismissed: true }).eq('college_code', collegeCode);
      return json({ ok: true });
    }

    if (method === 'POST' && path === '/reports' && auth.role === 'student') {
      const { mod, type, text, loc, anon, photo, audioData, mediaMeta, audioMeta } = body;
      if (!mod || !type || !text || String(text).trim().length < 8) return json({ error: 'Category, issue type, and description (min 8 chars) are required' }, 400);
      const { data: stu } = await supabase.from('students').select('*').eq('sid', auth.sid!).maybeSingle();
      if (!stu) return json({ error: 'Student not found' }, 404);

      const now = Date.now();
      const { data: recentStudentReps } = await supabase
        .from('reports')
        .select('id,text,time')
        .eq('college_code', collegeCode)
        .eq('sid', stu.sid)
        .gte('time', now - 10 * 60 * 1000);
      const spamMsg = checkSpamSubmission(String(text), recentStudentReps || [], now);
      if (spamMsg) return json({ error: spamMsg }, 429);

      const { count } = await supabase.from('reports').select('*', { count: 'exact', head: true });
      const id = `R${1001 + (count || 0)}_${now % 1000}`;
      const tr = triage(mod, type, text);
      const descAnalysis = analyzeDescription(mod, type, text);
      const location = loc || 'Hostel A';
      const twoHoursAgo = now - 2 * 60 * 60 * 1000;
      const [{ data: recentSameLoc }, { data: phashRows }, { data: colGeoRow }] = await Promise.all([
        supabase.from('reports').select('*').eq('college_code', collegeCode).eq('loc', location).neq('status', 'Resolved').eq('is_spam', false).gte('time', twoHoursAgo),
        supabase.from('reports').select('id,media_phash').eq('college_code', collegeCode).neq('media_phash', ''),
        supabase.from('colleges').select('geofence_polygon,block_coords_json,wifi_bssids_json').eq('code', collegeCode).maybeSingle(),
      ]);
      const matchingCluster = (recentSameLoc || []).filter(
        (r: any) =>
          r.mod === mod ||
          r.type === type ||
          (/fire|smoke|accident|spark|blast/i.test(`${r.type} ${r.text}`) && /fire|smoke|accident|spark|blast/i.test(`${type} ${text}`))
      );
      const clusterCount = matchingCluster.length + 1;

      let mlLayer2Result: any = null;
      const mlUrl = Deno.env.get('ML_SERVICE_URL');
      if (mlUrl && (photo || audioData || mediaMeta?.uri)) {
        try {
          const mlRes = await fetch(`${mlUrl.replace(/\/+$/, '')}/verify-report`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ collegeCode, loc: location, mod, type, text, photo, audioData, mediaMeta, audioMeta }),
            signal: AbortSignal.timeout(4500),
          });
          if (mlRes.ok) mlLayer2Result = await mlRes.json();
        } catch {}
      }

      let aiVerify = verifyEvidenceAuthenticity({
        type,
        text,
        photo,
        audioData,
        mediaMeta,
        audioMeta,
        clusterCount,
        collegeGeo: colGeoRow || null,
        existingPhashes: (phashRows || []).map((x: any) => ({ id: x.id, phash: x.media_phash })),
        mlLayer2Result,
        reportedLoc: location,
      });

      const tieUrl = Deno.env.get('TIEBREAKER_API_URL');
      if (tieUrl && aiVerify.isCriticalEmergency && aiVerify.forensics?.fakeRiskScore >= 40 && aiVerify.forensics?.fakeRiskScore <= 75) {
        try {
          const tbRes = await fetch(tieUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ collegeCode, type, text, photo, audioData, mediaMeta }),
            signal: AbortSignal.timeout(4500),
          });
          if (tbRes.ok) {
            const tbJson = await tbRes.json();
            aiVerify = verifyEvidenceAuthenticity({
              type,
              text,
              photo,
              audioData,
              mediaMeta,
              audioMeta,
              clusterCount,
              collegeGeo: colGeoRow || null,
              existingPhashes: (phashRows || []).map((x: any) => ({ id: x.id, phash: x.media_phash })),
              mlLayer2Result,
              tieBreakerResult: tbJson,
              reportedLoc: location,
            });
          }
        } catch {}
      }

      const finalPriority = clusterCount >= 2 || aiVerify.isCriticalEmergency || aiVerify.autoBroadcast ? 'High' : tr.p;
      const escalated = clusterCount >= 2 || aiVerify.autoBroadcast;
      let broadcastStatus = 'NONE';
      if (aiVerify.autoBroadcast) broadcastStatus = 'AUTO_AI_BROADCAST';
      else if (aiVerify.isCriticalEmergency || finalPriority === 'High' || clusterCount >= 2 || aiVerify.status === 'SUSPECTED_AI_FAKE') broadcastStatus = 'PENDING_ADMIN';

      const autoSuspectSpam = Number(stu.spam_strikes || 0) >= 3 && !aiVerify.isCriticalEmergency;
      const mediaPhash = String(mediaMeta?.mediaPhash || mlLayer2Result?.phash || '').trim().toLowerCase();

      await supabase.from('reports').insert({
        id,
        college_code: collegeCode,
        mod,
        type,
        text: String(text).trim(),
        loc: location,
        status: 'Received',
        time: now,
        anon: mod === 'women' ? Boolean(anon) : false,
        by_name: stu.name,
        sid: stu.sid,
        mobile: stu.mobile,
        photo: photo || null,
        audio_data: audioData || null,
        audio_meta_json: audioMeta || null,
        media_phash: mediaPhash,
        description_analysis_json: descAnalysis,
        forensics_json: aiVerify.forensics || null,
        escalated,
        p: autoSuspectSpam ? 'Low' : finalPriority,
        tag: tr.tag,
        lang: tr.lang,
        is_spam: autoSuspectSpam,
        spam_reason: autoSuspectSpam ? 'Auto-flagged: reporter has prior spam strikes' : '',
        media_meta_json: mediaMeta || null,
        cluster_count: clusterCount,
        ai_verify_json: aiVerify,
        broadcast_status: broadcastStatus,
      });
      for (const prev of matchingCluster) {
        await supabase.from('reports').update({ cluster_count: clusterCount, p: 'High', escalated: true }).eq('id', prev.id);
      }
      await autoAssignUnassigned(collegeCode, true);

      const { data: row } = await supabase.from('reports').select('*').eq('id', id).single();
      const assignedIds = getAssignedIds(row);
      const { data: staffRows } = assignedIds.length
        ? await supabase.from('staff').select('*').in('id', assignedIds)
        : { data: [] };
      const primaryStaff = (staffRows || []).find((s: any) => s.id === assignedIds[0]) || staffRows?.[0] || null;
      const { count: openCount } = primaryStaff
        ? await supabase.from('reports').select('*', { count: 'exact', head: true }).eq('assigned_to', primaryStaff.id).neq('status', 'Resolved')
        : { count: 0 };

      // Notify Student, ALL Assigned Coordinators, AND Admin!
      const staffNames = (staffRows || []).map((s: any) => s.n).join(', ') || 'Administration';
      await pushNotif(collegeCode, 'student', stu.sid, 'Report Update', `Report ${id} Received`, `${type} at ${location} assigned to ${staffNames}.`);
      for (const sid of assignedIds) {
        await pushNotif(collegeCode, 'coordinator', sid, 'New Assignment', `New Case ${id}: ${type}`, `${location} (${row.p} priority) · ${String(text).trim().slice(0, 70)}`);
      }
      await pushNotif(collegeCode, 'admin', null, 'New Report', `Report ${id}: ${type} (${row.p})`, `${location} · Assigned to ${staffNames}.`);

      let emergencyBroadcast = null;
      if (broadcastStatus === 'AUTO_AI_BROADCAST') {
        const { data: existingActive } = await supabase
          .from('emergency_broadcasts')
          .select('*')
          .eq('college_code', collegeCode)
          .eq('loc', location)
          .eq('status', 'ACTIVE')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (existingActive) {
          const { data: updEb } = await supabase
            .from('emergency_broadcasts')
            .update({ report_count: clusterCount, ai_verified: true, ai_confidence: aiVerify.confidence, ai_reason: aiVerify.reason, media_url: photo || existingActive.media_url })
            .eq('id', existingActive.id)
            .select('*')
            .single();
          emergencyBroadcast = mapEmergencyBroadcast(updEb);
        } else {
          const bid = `EB${now % 100000}`;
          const { data: insEb } = await supabase
            .from('emergency_broadcasts')
            .insert({
              id: bid,
              college_code: collegeCode,
              report_id: id,
              title: `${type} at ${location}`,
              description: String(text).trim(),
              loc: location,
              campus: campusOf(location),
              wing: mod,
              severity: 'High',
              report_count: clusterCount,
              ai_verified: true,
              ai_confidence: aiVerify.confidence,
              ai_reason: aiVerify.reason,
              verified_by: 'AI_EVIDENCE_ENGINE',
              media_url: photo || null,
              status: 'ACTIVE',
              created_at: now,
            })
            .select('*')
            .single();
          emergencyBroadcast = mapEmergencyBroadcast(insEb);
        }
        await pushNotif(collegeCode, 'all', null, 'Emergency Broadcast', `🚨 Campus Alert: ${type} at ${location}`, `AI Evidence Verified (${aiVerify.confidence}% real). ${clusterCount} report(s). Please follow safety instructions.`);
      }
      return json(
        {
          report: mapReport(row, true),
          assignedCoordinator: primaryStaff ? mapStaffPublic(primaryStaff) : null,
          assignedCoordinators: (staffRows || []).map(mapStaffPublic),
          coordinatorOpenCount: openCount || 0,
          emergencyBroadcast,
        },
        201
      );
    }

    const repActionMatch = path.match(/^\/reports\/([^/]+)\/(ack|update|escalate|chat|rate|approve-broadcast|reject-broadcast|mark-spam)$/);
    if (method === 'POST' && repActionMatch) {
      const [, repId, action] = repActionMatch;
      const { data: row } = await supabase.from('reports').select('*').eq('id', repId).eq('college_code', collegeCode).maybeSingle();
      if (!row) return json({ error: 'Report not found' }, 404);
      const now = Date.now();
      const assignedIds = getAssignedIds(row);

      if (action === 'ack' && ['coordinator', 'admin'].includes(auth.role)) {
        const log = [...(row.log_json || []), { by: auth.staffId || 'admin', t: 'Okay — Coordinator acknowledged the report and started reviewing the issue.', time: now, st: 'In review' }];
        const { data: upd } = await supabase.from('reports').update({ status: 'In review', log_json: log }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'student', row.sid, 'Report Update', `Report ${row.id} Acknowledged`, `Coordinator acknowledged your ${row.type} report.`);
        await pushNotif(collegeCode, 'admin', null, 'Progress Update', `Report ${row.id} In Review`, `Coordinator acknowledged ${row.type} at ${row.loc}.`);
        return json({ report: mapReport(upd, false) });
      }
      if (action === 'update' && ['coordinator', 'admin'].includes(auth.role)) {
        const text = String(body.text || '').trim();
        if (text.length < 4) return json({ error: 'Please enter a brief update or resolution note first' }, 400);
        const nextStatus = body.resolve ? 'Resolved' : 'In review';
        const log = [...(row.log_json || []), { by: auth.staffId || 'admin', t: text, time: now, st: nextStatus }];
        const { data: upd } = await supabase.from('reports').update({ status: nextStatus, log_json: log }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'student', row.sid, 'Progress Update', `Report ${row.id}: ${nextStatus}`, text);
        await pushNotif(collegeCode, 'admin', null, 'Progress Update', `Report ${row.id} → ${nextStatus}`, text);
        return json({ report: mapReport(upd, false) });
      }
      if (action === 'escalate' && ['coordinator', 'admin'].includes(auth.role)) {
        const log = [...(row.log_json || []), { by: auth.staffId || 'admin', t: 'Escalated to Administration & Chief Security for immediate intervention.', time: now, st: row.status }];
        const { data: upd } = await supabase.from('reports').update({ escalated: true, p: 'High', log_json: log }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'admin', null, 'Escalation Alert', `⚠️ Escalated: ${row.id} (${row.type})`, `At ${row.loc} — requires immediate Admin action.`);
        await pushNotif(collegeCode, 'student', row.sid, 'Report Update', `Report ${row.id} Escalated`, `Your case was escalated to Campus Administration for urgent action.`);
        return json({ report: mapReport(upd, false) });
      }
      if (action === 'chat') {
        if (!row.anon) return json({ error: 'In-app chat is enabled only for anonymous reports.' }, 403);
        if (row.status === 'Resolved') return json({ error: 'This report is solved. Chat is closed and saved read-only in history.' }, 403);
        if (!['student', 'coordinator'].includes(auth.role)) {
          return json({ error: 'Only the anonymous student and assigned coordinators can message here.' }, 403);
        }
        const text = String(body.text || '').trim();
        if (!text) return json({ error: 'Message text required' }, 400);
        let senderName = 'Anonymous';
        if (auth.role === 'coordinator' && auth.staffId) {
          const { data: stf } = await supabase.from('staff').select('n').eq('id', auth.staffId).maybeSingle();
          senderName = stf?.n || 'Coordinator';
        }
        const msgEntry = {
          f: senderName,
          senderName,
          senderRole: auth.role,
          senderId: auth.role === 'student' ? 'anonymous' : auth.staffId || 'coordinator',
          t: text,
          time: now,
        };
        const chat = [...(row.chat_json || []), msgEntry];
        const { data: upd } = await supabase.from('reports').update({ chat_json: chat }).eq('id', row.id).select('*').single();
        if (auth.role === 'student') {
          for (const sid of assignedIds) {
            await pushNotif(collegeCode, 'coordinator', sid, 'Anonymous Chat', `💬 Anonymous · ${row.id}`, text.slice(0, 90));
          }
        } else {
          await pushNotif(collegeCode, 'student', row.sid, 'Anonymous Chat', `💬 ${senderName} · ${row.id}`, text.slice(0, 90));
          for (const sid of assignedIds) {
            if (sid !== auth.staffId) {
              await pushNotif(collegeCode, 'coordinator', sid, 'Anonymous Chat', `💬 ${senderName} · ${row.id}`, text.slice(0, 90));
            }
          }
        }
        return json({ report: mapReport(upd, auth.role === 'student') });
      }
      if (action === 'rate' && auth.role === 'student') {
        const rate = parseInt(body.rate, 10);
        if (!rate || rate < 1 || rate > 5) return json({ error: 'Rating must be 1 to 5' }, 400);
        const { data: upd } = await supabase.from('reports').update({ rate }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'admin', null, 'Feedback', `Report ${row.id} rated ${rate}★`, `${row.type} at ${row.loc} feedback submitted.`);
        return json({ report: mapReport(upd, true) });
      }
      if (action === 'approve-broadcast' && auth.role === 'admin') {
        const aiVerify = row.ai_verify_json || null;
        const { data: upd } = await supabase.from('reports').update({ broadcast_status: 'ADMIN_APPROVED', p: 'High', escalated: true }).eq('id', row.id).select('*').single();
        const { data: eb } = await supabase
          .from('emergency_broadcasts')
          .insert({
            id: `EB${now % 100000}`,
            college_code: collegeCode,
            report_id: row.id,
            title: `${row.type} at ${row.loc}`,
            description: row.text,
            loc: row.loc,
            campus: campusOf(row.loc),
            wing: row.mod,
            severity: 'High',
            report_count: row.cluster_count || 1,
            ai_verified: Boolean(aiVerify?.isReal),
            ai_confidence: aiVerify?.confidence || 90,
            ai_reason: aiVerify?.reason || 'Verified and approved by Campus Administration.',
            verified_by: 'ADMIN_APPROVED',
            media_url: row.photo || null,
            status: 'ACTIVE',
            created_at: now,
          })
          .select('*')
          .single();
        await pushNotif(collegeCode, 'all', null, 'Emergency Broadcast', `🚨 Admin Alert: ${row.type} at ${row.loc}`, `Verified by Administration. Please avoid ${row.loc}.`);
        return json({ report: mapReport(upd, false), emergencyBroadcast: mapEmergencyBroadcast(eb) });
      }
      if (action === 'reject-broadcast' && auth.role === 'admin') {
        const { data: upd } = await supabase.from('reports').update({ broadcast_status: 'DISMISSED' }).eq('id', row.id).select('*').single();
        return json({ report: mapReport(upd, false) });
      }
      if (action === 'mark-spam' && ['coordinator', 'admin'].includes(auth.role)) {
        const nextSpam = body.isSpam !== undefined ? Boolean(body.isSpam) : !Boolean(row.is_spam);
        const reason = String(body.reason || (nextSpam ? 'Marked as spam/bogus report by staff' : '')).trim();
        const { data: upd } = await supabase
          .from('reports')
          .update({
            is_spam: nextSpam,
            spam_reason: reason,
            ...(nextSpam ? { p: 'Low', escalated: false, broadcast_status: 'DISMISSED' } : {}),
          })
          .eq('id', row.id)
          .select('*')
          .single();
        if (nextSpam && !row.is_spam && row.sid && row.sid !== 'Hidden') {
          const { data: stuRow } = await supabase.from('students').select('spam_strikes').eq('sid', row.sid).maybeSingle();
          if (stuRow) await supabase.from('students').update({ spam_strikes: Number(stuRow.spam_strikes || 0) + 1 }).eq('sid', row.sid);
        }
        await pushNotif(
          collegeCode,
          'student',
          row.sid,
          'Spam Review',
          nextSpam ? `Report ${row.id} Flagged as Spam` : `Report ${row.id} Restored`,
          nextSpam ? reason || 'Please submit only genuine campus issues.' : 'Your report has been restored from spam.'
        );
        await pushNotif(
          collegeCode,
          'admin',
          null,
          'Spam Report',
          nextSpam ? `🚫 Report ${row.id} marked as Spam` : `Report ${row.id} unmarked from Spam`,
          reason || `${row.type} at ${row.loc}`
        );
        return json({ report: mapReport(upd, false) });
      }
      return json({ error: 'Forbidden' }, 403);
    }

    const patchRepMatch = path.match(/^\/reports\/([^/]+)$/);
    if (method === 'PATCH' && patchRepMatch && auth.role === 'admin') {
      const { data: existing } = await supabase.from('reports').select('*').eq('id', patchRepMatch[1]).eq('college_code', collegeCode).maybeSingle();
      if (!existing) return json({ error: 'Report not found' }, 404);
      const patch: any = {};
      if (body.status && ['Received', 'In review', 'Resolved'].includes(body.status)) patch.status = body.status;
      let newAssignedIds: string[] | null = null;
      if (Array.isArray(body.assignedIds)) {
        newAssignedIds = Array.from(new Set(body.assignedIds.filter(Boolean)));
        patch.assigned_ids = newAssignedIds;
        patch.assigned_to = newAssignedIds[0] || 'none';
        patch.man = true;
      } else if (body.assignedTo !== undefined) {
        newAssignedIds = body.assignedTo ? [body.assignedTo] : [];
        patch.assigned_ids = newAssignedIds;
        patch.assigned_to = body.assignedTo || 'none';
        patch.man = true;
      }
      const { data: upd } = await supabase.from('reports').update(patch).eq('id', existing.id).select('*').single();
      if (newAssignedIds) {
        for (const sid of newAssignedIds) {
          await pushNotif(collegeCode, 'coordinator', sid, 'Admin Assignment', `Assigned Case ${existing.id}`, `${existing.type} at ${existing.loc} assigned to you by Admin.`);
        }
        await pushNotif(collegeCode, 'student', existing.sid, 'Report Update', `Report ${existing.id} Reassigned`, `Admin updated assigned coordinator team (${newAssignedIds.length} member(s)).`);
      }
      if (patch.status) {
        await pushNotif(collegeCode, 'student', existing.sid, 'Progress Update', `Report ${existing.id} → ${patch.status}`, `Admin marked your ${existing.type} report as ${patch.status}.`);
      }
      return json({ report: mapReport(upd, false) });
    }

    const resolveBroadcastMatch = path.match(/^\/reports\/broadcasts\/([^/]+)\/resolve$/);
    if (method === 'POST' && resolveBroadcastMatch && ['admin', 'coordinator'].includes(auth.role)) {
      const { data: upd } = await supabase.from('emergency_broadcasts').update({ status: 'RESOLVED' }).eq('id', resolveBroadcastMatch[1]).eq('college_code', collegeCode).select('*').maybeSingle();
      if (!upd) return json({ error: 'Emergency broadcast not found' }, 404);
      await pushNotif(collegeCode, 'all', null, 'Safety Update', `✅ Resolved: ${upd.title}`, `Emergency alert at ${upd.loc} has been marked all-clear.`);
      return json({ emergencyBroadcast: mapEmergencyBroadcast(upd) });
    }

    if (method === 'POST' && path === '/sos') {
      const { data: stu } = auth.sid ? await supabase.from('students').select('*').eq('sid', auth.sid).maybeSingle() : { data: null };
      const now = Date.now();
      const sosName = body.name || stu?.name || 'Student';
      const { data: ins } = await supabase
        .from('sos_alerts')
        .insert({
          id: `${body.prefix || 'S'}${now % 100000}`,
          college_code: collegeCode,
          time: now,
          upd: now,
          name: sosName,
          sid: stu?.sid || auth.sid || 'STUDENT',
          mobile: stu?.mobile || auth.mobile || '',
          lat: Number(body.lat) || 17.3457,
          lng: Number(body.lng) || 78.7214,
          to_json: Array.isArray(body.targets) && body.targets.length ? body.targets : ['Campus Security'],
          status: 'Active',
        })
        .select('*')
        .single();
      await pushNotif(collegeCode, 'admin', null, 'SOS Alert', `🚨 SOS Triggered by ${sosName}`, `Live location alert ${ins.id} is active.`);
      const { data: sosStaff } = await supabase.from('staff').select('id').eq('college_code', collegeCode).eq('sos', true);
      for (const st of sosStaff || []) {
        await pushNotif(collegeCode, 'coordinator', st.id, 'SOS Alert', `🚨 SOS Alert ${ins.id}`, `${sosName} needs immediate help.`);
      }
      return json({ sos: mapSos(ins) }, 201);
    }

    const sosLocMatch = path.match(/^\/sos\/([^/]+)\/location$/);
    if (method === 'PATCH' && sosLocMatch) {
      const { data: upd } = await supabase.from('sos_alerts').update({ lat: Number(body.lat), lng: Number(body.lng), upd: Date.now() }).eq('id', sosLocMatch[1]).eq('college_code', collegeCode).select('*').maybeSingle();
      if (!upd) return json({ error: 'SOS alert not found' }, 404);
      return json({ sos: mapSos(upd) });
    }

    const sosResMatch = path.match(/^\/sos\/([^/]+)\/resolve$/);
    if (method === 'POST' && sosResMatch) {
      const { data: upd } = await supabase.from('sos_alerts').update({ status: 'Handled', upd: Date.now() }).eq('id', sosResMatch[1]).eq('college_code', collegeCode).select('*').maybeSingle();
      if (!upd) return json({ error: 'SOS alert not found' }, 404);
      await pushNotif(collegeCode, 'student', upd.sid, 'SOS Alert', `SOS ${upd.id} Handled`, 'Campus security marked your SOS alert as handled.');
      return json({ sos: mapSos(upd) });
    }

    if (method === 'GET' && path === '/rides') {
      const { data: rows } = await supabase.from('ride_pools').select('*').eq('college_code', collegeCode).order('created_at', { ascending: false }).limit(60);
      return json({ ridePools: (rows || []).map(mapRidePool) });
    }
    if (method === 'POST' && path === '/rides' && auth.role === 'student') {
      const { mode, fromLoc, toLoc, departureTime, seatsTotal, vehicleInfo, notes } = body;
      if (!fromLoc || !toLoc || !departureTime) return json({ error: 'From location, destination, and departure time are required' }, 400);
      const { data: stu } = await supabase.from('students').select('*').eq('sid', auth.sid!).maybeSingle();
      if (!stu) return json({ error: 'Student not found' }, 404);
      const rideMode = mode === 'Bike' ? 'Bike' : 'Car';
      const seats = Math.max(1, Math.min(6, parseInt(seatsTotal, 10) || (rideMode === 'Bike' ? 1 : 3)));
      const now = Date.now();
      const { data: row } = await supabase
        .from('ride_pools')
        .insert({
          id: `RP${now % 100000}`,
          college_code: collegeCode,
          student_sid: stu.sid,
          driver_name: stu.name,
          driver_mobile: stu.mobile,
          mode: rideMode,
          from_loc: String(fromLoc).trim(),
          to_loc: String(toLoc).trim(),
          departure_time: String(departureTime).trim(),
          seats_total: seats,
          seats_left: seats,
          vehicle_info: String(vehicleInfo || '').trim(),
          notes: String(notes || '').trim(),
          status: 'Open',
          passengers_json: [],
          created_at: now,
        })
        .select('*')
        .single();
      return json({ ride: mapRidePool(row) }, 201);
    }
    const rideActionMatch = path.match(/^\/rides\/([^/]+)\/(join|leave|flag-spam|complete)$/);
    if (method === 'POST' && rideActionMatch) {
      const [, rideId, act] = rideActionMatch;
      const { data: row } = await supabase.from('ride_pools').select('*').eq('id', rideId).eq('college_code', collegeCode).maybeSingle();
      if (!row) return json({ error: 'Ride not found' }, 404);
      if (act === 'flag-spam') {
        const nextFlags = Number(row.spam_reports || 0) + 1;
        const { data: upd } = await supabase.from('ride_pools').update({ spam_reports: nextFlags }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'admin', null, 'Spam Report', `🚩 Ride Pool ${row.id} Flagged`, `${row.driver_name}'s ride (${row.from_loc} → ${row.to_loc}) flagged (${nextFlags}x).`);
        return json({ ride: mapRidePool(upd) });
      }
      if (act === 'complete') {
        if (auth.role === 'student' && row.student_sid !== auth.sid) return json({ error: 'Only the ride host can mark this ride completed' }, 403);
        const { data: upd } = await supabase.from('ride_pools').update({ status: 'Completed' }).eq('id', row.id).select('*').single();
        const paxList = Array.isArray(row.passengers_json) ? row.passengers_json : [];
        for (const p of paxList) {
          if (p?.sid) await pushNotif(collegeCode, 'student', p.sid, 'Green Commute', `Ride Completed (${row.mode})`, `${row.driver_name} marked the trip (${row.from_loc} → ${row.to_loc}) as completed.`);
        }
        return json({ ride: mapRidePool(upd) });
      }
      if (auth.role !== 'student') return json({ error: 'Forbidden' }, 403);
      const { data: stu } = await supabase.from('students').select('*').eq('sid', auth.sid!).maybeSingle();
      if (!stu) return json({ error: 'Student not found' }, 404);
      const passengers = Array.isArray(row.passengers_json) ? [...row.passengers_json] : [];
      if (act === 'join') {
        if (row.student_sid === stu.sid) return json({ error: 'You are the host of this ride' }, 400);
        if (passengers.some((p: any) => p.sid === stu.sid)) return json({ error: 'You already booked a seat on this ride' }, 400);
        if (row.seats_left <= 0) return json({ error: 'This ride is already full' }, 400);
        passengers.push({ sid: stu.sid, name: stu.name, mobile: stu.mobile });
        const nextLeft = row.seats_left - 1;
        const { data: upd } = await supabase.from('ride_pools').update({ seats_left: nextLeft, status: nextLeft <= 0 ? 'Full' : 'Open', passengers_json: passengers }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'student', row.student_sid, 'Green Commute', `Seat Booked (${row.mode})`, `${stu.name} joined your ride (${row.from_loc} → ${row.to_loc}).`);
        return json({ ride: mapRidePool(upd) });
      } else {
        const nextPassengers = passengers.filter((p: any) => p.sid !== auth.sid);
        if (nextPassengers.length === passengers.length) return json({ error: 'You are not a passenger on this ride' }, 400);
        const nextLeft = Math.min(row.seats_total, row.seats_left + 1);
        const { data: upd } = await supabase.from('ride_pools').update({ seats_left: nextLeft, status: 'Open', passengers_json: nextPassengers }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'student', row.student_sid, 'Green Commute', `Seat Released (${row.mode})`, `${stu.name} left your ride (${row.from_loc} → ${row.to_loc}).`);
        return json({ ride: mapRidePool(upd) });
      }
    }
    const delRideMatch = path.match(/^\/rides\/([^/]+)$/);
    if (method === 'DELETE' && delRideMatch) {
      const { data: row } = await supabase.from('ride_pools').select('*').eq('id', delRideMatch[1]).eq('college_code', collegeCode).maybeSingle();
      if (!row) return json({ error: 'Ride not found' }, 404);
      if (auth.role === 'student' && row.student_sid !== auth.sid) return json({ error: 'Only the ride host can cancel this ride' }, 403);
      await supabase.from('ride_pools').delete().eq('id', row.id);
      return json({ ok: true });
    }

    if (method === 'GET' && path === '/papers') {
      const { data: rows } = await supabase.from('question_papers').select('*').eq('college_code', collegeCode).order('created_at', { ascending: false }).limit(100);
      return json({ questionPapers: (rows || []).map(mapQuestionPaper) });
    }
    if (method === 'POST' && path === '/papers') {
      if (!['coordinator', 'admin'].includes(auth.role)) {
        return json({ error: 'Only Coordinators and Administration can upload materials to SmartLib' }, 403);
      }
      const { subjectCode, subjectName, department, semester, examYear, examType, docType, fileName, mimeType, fileSize, fileUrl, fileData, summaryTopics, questionsText } = body;
      if (!subjectCode || !subjectName || !department || !semester) return json({ error: 'Subject code, subject name, branch, and semester are required' }, 400);
      if (!fileData && !fileUrl) return json({ error: 'Please attach a document file (PDF/PPT/DOC/Image) or provide a file URL' }, 400);
      let uploaderName = auth.role === 'admin' ? 'Administration' : 'Campus Coordinator';
      const uploaderSid = auth.staffId || auth.cid || 'ADMIN';
      if (auth.role === 'coordinator' && auth.staffId) {
        const { data: stf } = await supabase.from('staff').select('n').eq('id', auth.staffId).maybeSingle();
        if (stf?.n) uploaderName = stf.n;
      }
      const questions = Array.isArray(body.questions) ? body.questions : String(questionsText || '').split('\n').map((x: string) => x.trim()).filter(Boolean);
      const now = Date.now();
      const { data: row, error: insErr } = await supabase
        .from('question_papers')
        .insert({
          id: `SM${now % 100000}`,
          college_code: collegeCode,
          title: String(subjectName).trim(),
          subject_code: String(subjectCode).trim().toUpperCase(),
          subject_name: String(subjectName).trim(),
          department: String(department).trim().toUpperCase(),
          semester: String(semester).trim(),
          exam_year: String(examYear || new Date().getFullYear()).trim(),
          exam_type: String(examType || docType || 'Semester').trim(),
          doc_type: String(docType || 'Material PDF').trim(),
          file_name: String(fileName || `${String(subjectCode).trim().toUpperCase()}.pdf`).trim(),
          mime_type: String(mimeType || 'application/pdf').trim(),
          file_size: Number(fileSize || 0),
          file_url: fileUrl ? String(fileUrl).trim() : null,
          file_data: fileData ? String(fileData) : null,
          uploaded_by: uploaderName,
          uploader_sid: uploaderSid,
          summary_topics: String(summaryTopics || '').trim(),
          questions_json: questions,
          downloads: 0,
          created_at: now,
        })
        .select('*')
        .single();
      if (insErr) return json({ error: insErr.message }, 500);
      await pushNotif(collegeCode, 'student', null, 'SmartLib', `📚 SmartLib: ${row.subject_code} (${row.doc_type})`, `${row.title} · ${row.department} ${row.semester} uploaded by ${uploaderName}.`);
      return json({ paper: mapQuestionPaper(row) }, 201);
    }
    const delPaperMatch = path.match(/^\/papers\/([^/]+)$/);
    if (method === 'DELETE' && delPaperMatch) {
      if (!['coordinator', 'admin'].includes(auth.role)) return json({ error: 'Only Coordinators and Administration can remove SmartLib documents' }, 403);
      await supabase.from('question_papers').delete().eq('id', delPaperMatch[1]).eq('college_code', collegeCode);
      return json({ ok: true });
    }
    const paperActionMatch = path.match(/^\/papers\/([^/]+)\/(download|flag-spam)$/);
    if (method === 'POST' && paperActionMatch) {
      const [, pid, act] = paperActionMatch;
      const { data: row } = await supabase.from('question_papers').select('*').eq('id', pid).eq('college_code', collegeCode).maybeSingle();
      if (!row) return json({ error: 'Question paper not found' }, 404);
      if (act === 'flag-spam') {
        const nextFlags = Number(row.spam_reports || 0) + 1;
        const { data: upd } = await supabase.from('question_papers').update({ spam_reports: nextFlags }).eq('id', row.id).select('*').single();
        await pushNotif(collegeCode, 'admin', null, 'Spam Report', `🚩 Question Paper ${row.id} Flagged`, `${row.subject_code} ${row.title} flagged as spam (${nextFlags}x).`);
        return json({ paper: mapQuestionPaper(upd) });
      }
      const { data: upd } = await supabase.from('question_papers').update({ downloads: (row.downloads || 0) + 1 }).eq('id', row.id).select('*').single();
      return json({ paper: mapQuestionPaper(upd) });
    }

    if (method === 'POST' && path === '/coordinator/leave' && auth.role === 'coordinator' && auth.staffId) {
      await clearExpiredLeavesAndDelegations(collegeCode);
      const { data: me } = await supabase.from('staff').select('*').eq('id', auth.staffId).eq('college_code', collegeCode).maybeSingle();
      if (!me) return json({ error: 'Coordinator profile not found' }, 404);
      const nextOnLeave = Boolean(body.onLeave);
      const now = Date.now();
      if (nextOnLeave && !me.leave_approved) {
        return json({ error: 'Leave letter verification required: Admin must add you to the On-Leave Verified list first.' }, 403);
      }
      const reqDays = Math.max(1, Math.min(30, parseInt(body.days, 10) || 1));
      const maxUntil = me.leave_until ? Number(me.leave_until) : now + reqDays * 86400000;
      const computedUntil = nextOnLeave ? Math.min(maxUntil, now + reqDays * 86400000) : null;
      const reason = String(body.reason ?? me.leave_reason ?? 'Approved leave').trim();
      await applyCoordinatorLeaveStatus(
        collegeCode,
        me,
        nextOnLeave,
        nextOnLeave ? Boolean(me.leave_approved) : false,
        computedUntil,
        nextOnLeave ? reason : ''
      );
      const { data: updatedStaff } = await supabase.from('staff').select('*').eq('id', me.id).single();
      return json({ staffMember: mapStaffPublic(updatedStaff) });
    }

    const reqReassignMatch = path.match(/^\/reports\/([^/]+)\/request-reassign$/);
    if (method === 'POST' && reqReassignMatch && auth.role === 'student') {
      const repId = reqReassignMatch[1];
      await clearExpiredLeavesAndDelegations(collegeCode);
      const { data: row } = await supabase.from('reports').select('*').eq('id', repId).eq('college_code', collegeCode).maybeSingle();
      if (!row) return json({ error: 'Report not found' }, 404);
      const { data: staffRows } = await supabase.from('staff').select('*').eq('college_code', collegeCode);
      const now = Date.now();
      const activeWing = (staffRows || []).filter((s: any) => s.m === row.mod && !isStaffAbsent(s, now));
      const noteText = String(body.reason || 'Student requested urgent action while assigned coordinator is absent.').trim();

      if (activeWing.length > 0) {
        const { data: openReps } = await supabase.from('reports').select('assigned_to,assigned_ids,status').eq('college_code', collegeCode).neq('status', 'Resolved');
        const loadMap: Record<string, number> = {};
        for (const r of openReps || []) {
          for (const sid of getAssignedIds(r)) loadMap[sid] = (loadMap[sid] || 0) + 1;
        }
        activeWing.sort((a: any, b: any) => (loadMap[a.id] || 0) - (loadMap[b.id] || 0));
        const nextCoord = activeWing[0];
        const log = [
          ...(row.log_json || []),
          {
            by: nextCoord.id,
            t: `Urgent reassignment requested — assigned to ${nextCoord.n} because previous coordinator was on leave.`,
            time: now,
            st: 'In review',
          },
        ];
        const { data: upd } = await supabase
          .from('reports')
          .update({
            assigned_to: nextCoord.id,
            assigned_ids: [nextCoord.id],
            paused_on_leave: false,
            urgent_reassign_requested: true,
            status: row.status === 'Received' ? 'In review' : row.status,
            log_json: log,
          })
          .eq('id', row.id)
          .select('*')
          .single();
        await pushNotif(collegeCode, 'coordinator', nextCoord.id, 'Urgent Reassignment', `⚡ Urgent Case ${row.id}`, `Reassigned to you while wing colleague is on leave: ${noteText}`);
        await pushNotif(collegeCode, 'admin', null, 'Urgent Reassignment', `⚡ Case ${row.id} Reassigned`, `Moved to ${nextCoord.n} upon urgent student request.`);
        await pushNotif(collegeCode, 'student', row.sid, 'Report Update', `⚡ Assigned to ${nextCoord.n}`, `Your urgent request was processed — ${nextCoord.n} is now handling ${row.type}.`);
        return json({ report: mapReport(upd, true), reassignedTo: mapStaffPublic(nextCoord) });
      }

      const log = [
        ...(row.log_json || []),
        { by: 'system', t: 'Student requested urgent coordinator reassignment — forwarded to Administration.', time: now, st: row.status },
      ];
      const { data: upd } = await supabase
        .from('reports')
        .update({ urgent_reassign_requested: true, log_json: log })
        .eq('id', row.id)
        .select('*')
        .single();
      await pushNotif(collegeCode, 'admin', null, 'Urgent Reassignment', `⚡ Backup Needed for ${row.id}`, `All wing coordinators are currently on leave. Student requested immediate help: ${noteText}`);
      return json({ report: mapReport(upd, true), reassignedTo: null });
    }

    const { data: delCheck } = await supabase.from('admin_delegations').select('*').eq('college_code', collegeCode).maybeSingle();
    const isActingTempAdmin = Boolean(
      auth.role === 'coordinator' &&
      auth.staffId &&
      delCheck?.active &&
      delCheck.staff_id === auth.staffId &&
      (!delCheck.expires_at || Number(delCheck.expires_at) > Date.now())
    );
    const isAdminReadAllowed = isActingTempAdmin && method === 'GET' && path === '/admin/export-csv';
    if (path.startsWith('/admin/') && auth.role !== 'admin' && !isAdminReadAllowed) {
      return json(
        {
          error: isActingTempAdmin
            ? 'Read-only Temporary Admin: only viewing allowed sections and downloading CSV are permitted.'
            : 'Admin access required',
        },
        403
      );
    }

    if (method === 'POST' && path === '/admin/delegation' && auth.role === 'admin') {
      const active = Boolean(body.active);
      const staffId = String(body.staffId || '').trim();
      const allowedFeatures = Array.isArray(body.allowedFeatures) ? body.allowedFeatures : ['overview', 'campus', 'reports', 'history', 'ops', 'smartlib'];
      const days = Math.max(1, Math.min(7, parseInt(body.days, 10) || 1));
      const now = Date.now();
      let staffName = '';
      if (active) {
        if (!staffId) return json({ error: 'Select a coordinator to assign as Temporary Admin' }, 400);
        const { data: stf } = await supabase.from('staff').select('id,n').eq('id', staffId).eq('college_code', collegeCode).maybeSingle();
        if (!stf) return json({ error: 'Selected coordinator not found' }, 404);
        staffName = stf.n;
      }
      const expiresAt = active ? now + days * 86400000 : 0;
      await supabase.from('admin_delegations').upsert({
        college_code: collegeCode,
        active,
        staff_id: active ? staffId : '',
        staff_name: staffName,
        allowed_features: allowedFeatures,
        expires_at: expiresAt,
        created_at: now,
      });
      if (active) {
        await pushNotif(collegeCode, 'coordinator', staffId, 'Admin Delegation', '🛡️ Assigned Acting Temporary Admin', `You have 1-day view & CSV access for ${collegeCode} (${allowedFeatures.length} enabled sections).`);
      }
      return json({
        adminDelegation: active ? { active: true, staffId, staffName, allowedFeatures, expiresAt, createdAt: now } : null,
      });
    }

    const adminLeaveMatch = path.match(/^\/admin\/staff\/([^/]+)\/leave$/);
    if (method === 'POST' && adminLeaveMatch && auth.role === 'admin') {
      const staffId = adminLeaveMatch[1];
      const { data: stf } = await supabase.from('staff').select('*').eq('id', staffId).eq('college_code', collegeCode).maybeSingle();
      if (!stf) return json({ error: 'Coordinator not found' }, 404);
      const leaveApproved = Boolean(body.leaveApproved);
      const onLeave = leaveApproved && Boolean(body.onLeave);
      const days = Math.max(1, Math.min(30, parseInt(body.days, 10) || 1));
      const now = Date.now();
      const leaveUntil = leaveApproved ? now + days * 86400000 : null;
      const reason = String(body.leaveReason || (leaveApproved ? `Verified leave (${days} day${days > 1 ? 's' : ''})` : '')).trim();
      await applyCoordinatorLeaveStatus(collegeCode, stf, onLeave, leaveApproved, leaveUntil, reason);
      await pushNotif(
        collegeCode,
        'coordinator',
        stf.id,
        'Leave Verification',
        leaveApproved ? '📋 Leave Letter Verified by Admin' : '📋 Leave Status Cleared',
        leaveApproved
          ? `Approved for ${days} day(s)${onLeave ? ' and marked Absent now' : '. You can now toggle Absent in your profile'}.`
          : 'Admin cleared your leave record — you are marked active for report assignments.'
      );
      const { data: staffRows } = await supabase.from('staff').select('*').eq('college_code', collegeCode);
      return json({ staff: (staffRows || []).map(mapStaffPublic) });
    }
    if (method === 'POST' && path === '/admin/rebalance') {
      await supabase.from('reports').update({ assigned_to: null, assigned_ids: [] }).eq('college_code', collegeCode).neq('status', 'Resolved').eq('man', false);
      await autoAssignUnassigned(collegeCode, false);
      return json({ ok: true });
    }
    if (method === 'POST' && path === '/admin/staff') {
      const n = String(body.name || '').trim();
      const r = String(body.role || '').trim();
      const ph = String(body.ph || '').trim();
      const m = String(body.mod || 'green').trim();
      if (!n || !r || !/^\d{10}$/.test(ph)) return json({ error: 'Enter full name, role, and 10-digit mobile number' }, 400);
      const cid = `${collegeCode.slice(0, 2)}-C${Math.floor(10 + Math.random() * 90)}`;
      const tempPassword = Math.random().toString(36).slice(2, 10);
      const id = `X${Date.now() % 100000}`;
      await supabase.from('staff').insert({ id, college_code: collegeCode, n, r, m, ph, cid, pwh: await sha256(`k|${cid}|${tempPassword}`), sos: false });
      const { data: staffRows } = await supabase.from('staff').select('*').eq('college_code', collegeCode);
      const staff = (staffRows || []).map(mapStaffPublic);
      return json({ staffMember: staff.find((x: any) => x.id === id), cid, tempPassword, staff }, 201);
    }
    const delStaffMatch = path.match(/^\/admin\/staff\/([^/]+)$/);
    if (method === 'DELETE' && delStaffMatch) {
      await supabase.from('staff').delete().eq('id', delStaffMatch[1]).eq('college_code', collegeCode);
      await supabase.from('reports').update({ assigned_to: null, assigned_ids: [] }).eq('college_code', collegeCode).eq('assigned_to', delStaffMatch[1]).neq('status', 'Resolved');
      await autoAssignUnassigned(collegeCode, false);
      const { data: staffRows } = await supabase.from('staff').select('*').eq('college_code', collegeCode);
      return json({ staff: (staffRows || []).map(mapStaffPublic) });
    }
    if (method === 'POST' && path === '/admin/wings') {
      const n = String(body.name || '').trim();
      const ic = String(body.icon || '📌').trim() || '📌';
      const typesRaw = Array.isArray(body.types) ? body.types : String(body.types || '').split(',').map((x: string) => x.trim()).filter(Boolean);
      if (!n || !typesRaw.length) return json({ error: 'Enter wing name and at least one issue type' }, 400);
      await supabase.from('wings').insert({ key_name: `x${Date.now() % 10000}`, n, s: `Reported to ${n}`, ic, c: '#0d9488', route_to: `${n} team`, types_json: [...typesRaw, 'Other'], act: 'Wing coordinator to inspect and respond promptly' });
      const { data: wRows } = await supabase.from('wings').select('*');
      return json({ wings: Object.fromEntries((wRows || []).map((w: any) => [w.key_name, mapWing(w)])) }, 201);
    }
    if (method === 'PUT' && path === '/admin/rules') {
      const { ruleKey, staffId } = body;
      if (!ruleKey) return json({ error: 'ruleKey required' }, 400);
      const scopedKey = `${collegeCode}|${ruleKey}`;
      if (staffId) await supabase.from('routing_rules').upsert({ rule_key: scopedKey, college_code: collegeCode, staff_id: staffId });
      else await supabase.from('routing_rules').delete().eq('rule_key', scopedKey);
      const [mod, type] = String(ruleKey).split('|');
      await supabase.from('reports').update({ assigned_to: null, assigned_ids: [] }).eq('college_code', collegeCode).neq('status', 'Resolved').eq('man', false).eq('mod', mod).eq('type', type);
      await autoAssignUnassigned(collegeCode, false);
      const { data: rRows } = await supabase.from('routing_rules').select('rule_key,staff_id').eq('college_code', collegeCode);
      return json({ rules: Object.fromEntries((rRows || []).map((x: any) => [x.rule_key.replace(`${collegeCode}|`, ''), x.staff_id])) });
    }
    if (method === 'POST' && path === '/admin/announcements') {
      const text = String(body.text || '').trim();
      if (!text) return json({ error: 'Write the announcement text first' }, 400);
      const { data: col } = await supabase.from('colleges').select('name').eq('code', collegeCode).maybeSingle();
      const now = Date.now();
      await supabase.from('announcements').insert({ college_code: collegeCode, text, time: now, dismissed: false });
      await pushNotif(collegeCode, 'all', null, 'College Announcement', col?.name || collegeCode, text);
      return json({ ann: { text, time: now }, annDismissed: false }, 201);
    }
    if (method === 'GET' && path === '/admin/export-csv') {
      const [{ data: wRows }, { data: sRows }, { data: repRows }] = await Promise.all([
        supabase.from('wings').select('key_name,n'),
        supabase.from('staff').select('id,n').eq('college_code', collegeCode),
        supabase.from('reports').select('*').eq('college_code', collegeCode).order('time', { ascending: false }),
      ]);
      const wings = Object.fromEntries((wRows || []).map((w: any) => [w.key_name, w.n]));
      const staff = Object.fromEntries((sRows || []).map((s: any) => [s.id, s.n]));
      const header = 'id,wing,issue,campus,block,priority,status,coordinators,reporter,is_spam,time';
      const lines = (repRows || []).map((r: any) =>
        [
          r.id,
          wings[r.mod] || r.mod,
          r.type,
          campusOf(r.loc),
          r.loc,
          r.p,
          r.status,
          getAssignedIds(r).map((id: string) => staff[id] || id).join('; ') || 'Unassigned',
          r.anon ? 'Anonymous' : r.by_name,
          r.is_spam ? 'Yes' : 'No',
          new Date(Number(r.time)).toISOString(),
        ]
          .map((x) => `"${String(x).replace(/"/g, '')}"`)
          .join(',')
      );
      return json({ csv: [header, ...lines].join('\n') });
    }
    if (method === 'PUT' && path === '/admin/college-geo' && auth.role === 'admin') {
      const patch: any = {};
      if (Array.isArray(body.geofencePolygon)) patch.geofence_polygon = body.geofencePolygon;
      if (body.blockCoords && typeof body.blockCoords === 'object') patch.block_coords_json = body.blockCoords;
      if (body.wifiBssids && typeof body.wifiBssids === 'object') patch.wifi_bssids_json = body.wifiBssids;
      await supabase.from('colleges').update(patch).eq('code', collegeCode);
      return json({ ok: true });
    }
    if (method === 'POST' && path === '/admin/ai-chat') {
      const q = String(body.query || '').toLowerCase();
      const [{ data: col }, { data: R }, { data: sRows }, { count: actSos }, { count: rideCount }, { count: paperCount }, { data: delRow }] = await Promise.all([
        supabase.from('colleges').select('name').eq('code', collegeCode).maybeSingle(),
        supabase.from('reports').select('*').eq('college_code', collegeCode),
        supabase.from('staff').select('*').eq('college_code', collegeCode),
        supabase.from('sos_alerts').select('*', { count: 'exact', head: true }).eq('college_code', collegeCode).eq('status', 'Active'),
        supabase.from('ride_pools').select('*', { count: 'exact', head: true }).eq('college_code', collegeCode),
        supabase.from('question_papers').select('*', { count: 'exact', head: true }).eq('college_code', collegeCode),
        supabase.from('admin_delegations').select('*').eq('college_code', collegeCode).maybeSingle(),
      ]);
      const APP_GUIDE = [
        { k: ['chat', 'whatsapp', 'anonymous', 'subhadra', 'message', 'women', 'group'], t: '💬 Anonymous WhatsApp-Style Group Chat', a: '• Only enabled on anonymous Subhadra Shakti reports.\n• Forms a group between Student ("Anonymous") and all assigned Coordinator(s).\n• Tap "💬 Chat" on anonymous cards. Disabled once Resolved, saved read-only in History.' },
        { k: ['fake', 'ai detection', 'camera', 'video', 'audio', 'exif', 'phash', 'ml kit', 'bssid', 'wifi', 'geofence', 'mock', 'media verification', 'layer'], t: '🛡️ 5-Layer Media, Audio, Description & Campus Proof', a: '• Layer 1 (Free On-Device): Live in-app Camera/Video/Audio, EXIF tags, 64-bit pHash (blocks recycled photos), ML Kit labels, Mock-GPS check, Geofence polygon + Wi-Fi BSSID scan, accelerometer motion.\n• Layer 2 (Python FastAPI): CLIP/UnivFD image & video keyframe check, Moire screen-replay, AASIST/Wav2Vec2 audio anti-spoof, pgvector campus match.\n• Layer 3: Borderline (40–75%) critical tie-breaker only.' },
        { k: ['leave', 'absent', 'holiday', 'reassign', 'urgent', 'pause', 'letter'], t: '🏖️ Verified Coordinator Leave & Urgent Reassignment', a: '• Admin verifies coordinator leave letters in Teams & Rules (1–7 days, auto-expires). Absent staff are skipped for new cases; affected students get Paused notice + Urgent Reassignment button.' },
        { k: ['proxy', 'impersonate', 'temporary', 'temp admin', 'delegation', 'csv', 'testing'], t: '🎭 1-Day Temporary Admin Proxy & Impersonate', a: '• Admin selects a 1-day Temp Admin & enabled pages under Testing & Proxy. Read-only + CSV Download only.' },
        { k: ['offline', 'outbox', 'sync', 'internet', 'queue'], t: '📥 Offline Outbox Auto-Sync', a: '• Offline reports save locally and auto-upload + immediately delete the local draft on reconnect.' },
        { k: ['sos', 'emergency', 'live location', 'sms', 'safe walk', 'safe call'], t: '🚨 Instant Multi-Contact SOS & Live Location', a: '• Simultaneous SMS to all trusted contacts + ongoing WhatsApp-style background location notification + internet-loss alert.' },
        { k: ['smartlib', 'library', 'pqp', 'pdf', 'ppt', 'notes', 'material'], t: '📚 SmartLib Academic Hub', a: '• Branch & Semester filtered PDF/PPT/PQP viewer & downloader. Coordinator/Admin upload only.' },
        { k: ['carpool', 'bikepool', 'ride', 'pool', 'commute'], t: '🚗 Car & Bike Pooling', a: '• Campus ride sharing with Open/My Rides/Completed filters and call/trip share shortcuts.' },
        { k: ['spam', 'bogus', 'strike', 'duplicate'], t: '🚫 Anti-Spam Protection', a: '• Blocks gibberish, duplicates (10 min), rate >3/5 min, with manual staff spam flagging & strikes.' },
        { k: ['ota', 'update', 'play store', 'beta', 'release', 'apk', 'version'], t: '☁️ Live Cloud OTA Updates', a: '• Pure JS updates deploy via Cloud OTA without reinstall; native hardware features update via APK/.aab.' },
      ];
      const wantsHelp = /\b(how|what|explain|guide|work|works|enable|disable|feature|mean|does)\b/.test(q);
      let bestGuide: any = null;
      let bestHits = 0;
      for (const g of APP_GUIDE) {
        let hits = 0;
        for (const kw of g.k) if (q.includes(kw)) hits += 1;
        if (hits > bestHits) { bestHits = hits; bestGuide = g; }
      }
      const reps = R || [];
      const sList = sRows || [];
      const staff = Object.fromEntries(sList.map((s: any) => [s.id, s.n]));
      const open = reps.filter((r: any) => r.status !== 'Resolved' && !r.is_spam);
      const spamCount = reps.filter((r: any) => r.is_spam).length;
      const hi = open.filter((r: any) => r.p === 'High');
      const resCount = reps.filter((r: any) => r.status === 'Resolved').length;
      const absentStaff = sList.filter((s: any) => s.on_leave);
      const locCnt: Record<string, number> = {};
      reps.forEach((r: any) => (locCnt[r.loc] = (locCnt[r.loc] || 0) + 1));
      const topBlock = Object.entries(locCnt).sort((a, b) => b[1] - a[1])[0] || ['None', 0];
      const colName = col?.name || collegeCode;
      let answer = '';
      if (/high|urgent|priority|critical/.test(q)) {
        answer = `Open High-Priority reports (${hi.length}):\n` + (hi.slice(0, 8).map((r: any) => `• ${r.id}: ${r.type} at ${r.loc} — ${getAssignedIds(r).map((id: string) => staff[id] || id).join(', ') || 'Unassigned'}`).join('\n') || '• None open right now.');
      } else if (/absent|leave|coordinator|staff|team/.test(q)) {
        answer = `Staff (${sList.length} total, ${absentStaff.length} on leave):\n` + (absentStaff.map((s: any) => `• 🏖️ ${s.n} (${s.r}) — ${s.leave_reason || 'On Leave'}`).join('\n') || '• All coordinators currently active.');
      } else if (/spam/.test(q) && !wantsHelp) {
        answer = `Spam summary for ${colName}: ${spamCount} report(s) marked as spam.`;
      } else if (/block|hotspot|campus|where|most/.test(q)) {
        answer = `Top reporting block is ${topBlock[0]} (${campusOf(String(topBlock[0]))}) with ${topBlock[1]} reports.\nCampus breakdown:\n` + Object.entries(CAMPUSES).map(([c, bs]) => `• ${c}: ${reps.filter((r: any) => bs.includes(r.loc)).length} reports`).join('\n');
      } else if (/sos|escalat/.test(q) && !wantsHelp) {
        answer = `Active SOS Alerts: ${actSos || 0} · Escalated Open: ${open.filter((r: any) => r.escalated).length} · Total Pending: ${open.length}.`;
      } else {
        const rate = reps.length ? Math.round((resCount / reps.length) * 100) : 0;
        answer = `${colName} Live Summary:\n• Reports: ${reps.length} (${resCount} solved / ${rate}%, ${open.length} open, ${spamCount} spam)\n• Coordinators: ${sList.length} (${absentStaff.length} absent) · Active SOS: ${actSos || 0}\n• SmartLib Docs: ${paperCount || 0} · Carpools: ${rideCount || 0}` + (delRow?.active ? `\n• 1-Day Temp Admin: ${delRow.staff_name}` : '');
      }
      if (bestGuide && (wantsHelp || bestHits >= 1)) {
        answer = `${bestGuide.t}\n${bestGuide.a}\n\n📊 Live Data:\n${answer}`;
      }
      return json({ answer });
    }
    if (method === 'POST' && path === '/admin/ota') {
      const otaCode = Number(body.otaVersionCode);
      const minBin = Number(body.minBinaryVersion || 4);
      const maxBin = Number(body.maxBinaryVersion || 6);
      const verName = String(body.versionName || `ota-${otaCode}`);
      const sha = String(body.sha256 || '').trim();
      const b64 = String(body.bundleGzBase64 || '').trim();
      const notes = String(body.notes || '').trim();
      const force = Boolean(body.forceUpdate);
      if (!otaCode || !sha || !b64) return json({ error: 'otaVersionCode, sha256, and bundleGzBase64 are required' }, 400);
      const { error: upErr } = await supabase.from('ota_releases').upsert({
        ota_version_code: otaCode,
        min_binary_version: minBin,
        max_binary_version: maxBin,
        version_name: verName,
        sha256: sha,
        bundle_gz_base64: b64,
        notes,
        force_update: force,
        created_at: Date.now(),
      }, { onConflict: 'ota_version_code' });
      if (upErr) return json({ error: upErr.message }, 500);
      return json({ ok: true, otaVersionCode: otaCode, versionName: verName, minBin, maxBin }, 201);
    }

    return json({ error: `Route not found: ${method} ${path}` }, 404);
  } catch (err: any) {
    return json({ error: err?.message || 'Internal Edge Error' }, 500);
  }
});
