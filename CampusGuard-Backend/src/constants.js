const crypto = require('crypto');

const COLLEGE_NAME = 'Greenfield Institute of Technology';

const DEFAULT_MODS = {
  green: {
    key: 'green',
    n: 'Green Campus',
    s: 'Garbage, power waste, water leaks',
    ic: '🌿',
    c: '#2f855a',
    to: 'Security & facilities team',
    types: ['Garbage & waste', 'Electricity overuse', 'Water leakage', 'Other'],
    act: 'Security & facilities team to inspect and resolve today',
  },
  drug: {
    key: 'drug',
    n: 'Anti-drug & alcohol',
    s: 'Report unethical activity',
    ic: '🚭',
    c: '#7c3aed',
    to: 'Campus head office',
    types: ['Substance use', 'Selling or supply', 'Alcohol on campus', 'Other'],
    act: 'Campus head & proctor to arrange discreet verification and patrol',
  },
  women: {
    key: 'women',
    n: 'Subhadra Shakti',
    s: 'Women’s safety wing',
    ic: '🛡️',
    c: '#be185d',
    to: 'Women’s cell',
    types: ['Harassment', 'Abusive calls or messages', 'Stalking', 'Unsafe area', 'Other'],
    act: 'Women’s cell to contact student within 1 hour and coordinate security',
  },
  well: {
    key: 'well',
    n: 'Wellbeing and ragging',
    s: 'Stress, bullying, counselling',
    ic: '💙',
    c: '#0369a1',
    to: 'Campus counsellors',
    types: ['Stress or anxiety', 'Bullying or ragging', 'Need counselling', 'Other'],
    act: 'Student counsellor to reach out discreetly and offer support',
  },
  medical: {
    key: 'medical',
    n: 'Medical emergency',
    s: 'Injury, illness, urgent help',
    ic: '🚑',
    c: '#dc2626',
    to: 'Campus doctor and nurse',
    types: ['Injury or accident', 'Fainting or unconscious', 'Chest pain or breathing', 'Fire or smoke', 'Other'],
    act: 'Campus doctor or nurse to attend immediately. Call 108 if critical',
  },
};

const CAMPUSES = {
  'Main Campus': ['Block C', 'Library', 'Canteen', 'Main gate'],
  'North Campus': ['Ground'],
  'Hostel Zone': ['Hostel A', 'Hostel B'],
};

const LOCS = ['Hostel A', 'Hostel B', 'Canteen', 'Library', 'Block C', 'Main gate', 'Ground'];

const campusOf = (loc) =>
  Object.entries(CAMPUSES).find(([, blocks]) => blocks.includes(loc))?.[0] || 'Main Campus';

function triage(mod, type, text) {
  const s = `${type || ''} ${text || ''}`.toLowerCase();
  const hi =
    /threat|harass|stalk|follow|abus|assault|sell|supply|inject|fire|spark|suicide|hurt|blackmail|వేధ|బెదిరి|వెంబడ|మంట|ఆత్మహత్య|छेड़|धमकी|पीछा|आग|आत्महत्या|मारपीट|ब्लैकमेल/.test(
      s
    );
  const md =
    /leak|overflow|smok|alcohol|rag|bully|fight|short circuit|drink|లీక్|మద్యం|పొగ|रिसाव|लीक|शराब|धुआँ|झगड़ा|रैगिंग/.test(
      s
    );
  const lang = /[\u0C00-\u0C7F]/.test(s)
    ? 'Telugu'
    : /[\u0900-\u097F]/.test(s)
      ? 'Hindi'
      : 'English';

  if (mod === 'medical') {
    return {
      p: /minor|fever|headache|small cut|sprain/i.test(s) ? 'Medium' : 'High',
      tag: 'Medical',
      lang,
    };
  }

  let p = hi ? 'High' : md ? 'Medium' : 'Low';
  if (mod === 'women' && p === 'Low') p = 'Medium';
  const tags = {
    green: 'Resource waste',
    drug: 'Discipline',
    women: 'Safety',
    well: 'Wellbeing',
  };
  return {
    p,
    tag: tags[mod] || 'General',
    lang,
  };
}

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const formatPhone = (p) =>
  p && String(p).length === 10
    ? `+91 ${String(p).slice(0, 5)} ${String(p).slice(5)}`
    : p || 'Not Available';

const formatTime = (t) =>
  new Date(t).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

const aiSummary = (r) => `${r.type} at ${r.loc} (${campusOf(r.loc)}): ${String(r.text).slice(0, 80)}`;

const waMessage = (r, wingName, actionRequired) =>
  `🚨 *CampusGuard Official Alert*\n*Institution:* ${COLLEGE_NAME}\n*Report ID:* ${r.id} | *Status:* ${r.status}\n*Date & Time:* ${formatTime(r.time)}\n*Incident:* ${r.type} (${wingName})\n*Priority:* ${r.p}\n*Campus & Block:* ${campusOf(r.loc)} — ${r.loc}\n*Description:* "${r.text}"\n*Reporter:* ${r.anon ? 'Anonymous (Identity Protected)' : r.by}\n*Reporter Mobile:* ${r.anon ? 'Protected / Hidden' : formatPhone(r.mobile)}\n*Action Required:* ${actionRequired}`;

function analyzeDescription(mod, type, text) {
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

function hammingDistanceHex(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== hexB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hexA.length; i++) {
    const xor = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    if (!Number.isNaN(xor)) dist += xor.toString(2).split('1').length - 1;
  }
  return dist;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointInPolygon(lat, lng, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return null;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = Number(polygon[i][0]);
    const yi = Number(polygon[i][1]);
    const xj = Number(polygon[j][0]);
    const yj = Number(polygon[j][1]);
    const intersect = yi > lng !== yj > lng && lat < ((xj - xi) * (lng - yi)) / (yj - yi + 1e-12) + xi;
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
  reportedLoc = '',
}) {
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
    ? (existingPhashes || []).find((entry) => entry.phash && hammingDistanceHex(entry.phash, mediaPhash) <= 6)
    : null;

  const locObj = mediaMeta?.location || audioMeta?.location || null;
  const isMockGps = Boolean(locObj?.isMock);
  const nearbyBssids = Array.isArray(mediaMeta?.nearbyBssids)
    ? mediaMeta.nearbyBssids.map((b) => String(b).toLowerCase())
    : [];
  const mlLabels = Array.isArray(mediaMeta?.mlLabels) ? mediaMeta.mlLabels : [];
  const screenReplayHint = mlLabels.some(
    (l) => /monitor|screen|television|display|laptop|computer|screenshot/i.test(String(l.label || '')) && Number(l.confidence || 0) >= 0.55
  );
  const selfieMismatchHint =
    isCriticalEmergency &&
    /fire|smoke|spark|accident/.test(combined) &&
    mlLabels.some((l) => /selfie|smile|eyewear/i.test(String(l.label || '')) && Number(l.confidence || 0) >= 0.7) &&
    !mlLabels.some((l) => /fire|smoke|flame|explosion|spark/i.test(String(l.label || '')));

  // Geofence & Wi-Fi BSSID verification when college geo data is configured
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
    const allKnown = Object.values(collegeGeo.wifi_bssids_json).flat().map((x) => String(x).toLowerCase());
    totalConfiguredBssids = allKnown.length;
    matchedBssids = nearbyBssids.filter((b) => allKnown.includes(b)).length;
  }

  const hasAiGenSignature =
    /midjourney|dall-e|dalle|stable.?diffusion|sdxl|flux|firefly|sora|runway|ai.?gen|synthetic|c2pa|comfyui|leonardo|fake/.test(
      fileName
    );

  // Layer 1 + Layer 2 fake risk scoring (0 = completely authentic, 100 = definitely fake/spoofed)
  let fakeRiskScore = 12;
  const reasons = [];
  if (hasAiGenSignature || (hasVisualMedia && fileSize > 0 && fileSize < 1200)) {
    fakeRiskScore = Math.max(fakeRiskScore, 89);
    reasons.push('AI-generator filename/C2PA/corrupted payload detected');
  }
  if (dupMatch) {
    fakeRiskScore = Math.max(fakeRiskScore, 92);
    reasons.push(`Duplicate/recycled photo matches prior report ${dupMatch.id}`);
  }
  if (isMockGps) {
    fakeRiskScore = Math.max(fakeRiskScore, 90);
    reasons.push('Mock GPS spoofing detected on device');
  }
  if (geofenceStatus === 'OUTSIDE_CAMPUS') {
    fakeRiskScore = Math.max(fakeRiskScore, 82);
    reasons.push('Capture GPS coordinates are outside campus boundary');
  }
  if (screenReplayHint || selfieMismatchHint) {
    fakeRiskScore = Math.max(fakeRiskScore, 78);
    reasons.push(screenReplayHint ? 'On-device ML Kit detected screen/monitor replay' : 'On-device ML Kit detected visual mismatch with reported emergency');
  }
  if (isGallery) {
    fakeRiskScore = Math.max(fakeRiskScore, 52);
    reasons.push('Uploaded from gallery (UNVERIFIED_GALLERY — live in-app capture required for auto-broadcast)');
  }
  if (isStaleCapture) {
    fakeRiskScore = Math.max(fakeRiskScore, 60);
    reasons.push('Capture timestamp older than 2-minute live submission window');
  }
  if (hasAudio && audioMeta) {
    if (audioMeta.ambientNoiseDetected === false || Number(audioMeta.silenceRatio || 0) > 0.85) {
      fakeRiskScore = Math.max(fakeRiskScore, 68);
      reasons.push('Audio lacks natural ambient background noise (possible synthetic TTS)');
    }
  }
  if (mlLayer2Result && typeof mlLayer2Result.fakeRiskScore === 'number') {
    fakeRiskScore = Math.round(Math.max(fakeRiskScore, mlLayer2Result.fakeRiskScore));
    if (mlLayer2Result.reason) reasons.push(mlLayer2Result.reason);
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
    campusVisualMatch: mlLayer2Result?.campusMatch || null,
    needsBorderlineTiebreaker: fakeRiskScore >= 40 && fakeRiskScore <= 75 && isCriticalEmergency,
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

module.exports = {
  COLLEGE_NAME,
  DEFAULT_MODS,
  CAMPUSES,
  LOCS,
  campusOf,
  triage,
  analyzeDescription,
  hammingDistanceHex,
  haversineMeters,
  pointInPolygon,
  verifyEvidenceAuthenticity,
  sha256,
  formatPhone,
  formatTime,
  aiSummary,
  waMessage,
};
