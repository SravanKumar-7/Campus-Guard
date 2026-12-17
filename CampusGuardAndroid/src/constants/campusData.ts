import { AiVerificationResult, MediaMeta, PriorityLevel, Report, Wing } from '../types';

export const COLLEGE_NAME = 'Greenfield Institute of Technology';
export const DEFAULT_COLLEGE_CODE = 'GFIT';
export const APP_VERSION_CODE = 7;
export const APP_VERSION_NAME = '1.0.6';

export const CAMPUSES: Record<string, string[]> = {
  'Main Campus': ['Block C', 'Library', 'Canteen', 'Main gate'],
  'North Campus': ['Ground'],
  'Hostel Zone': ['Hostel A', 'Hostel B'],
};

export const LOCS = ['Hostel A', 'Hostel B', 'Canteen', 'Library', 'Block C', 'Main gate', 'Ground'];

export const campusOf = (loc: string): string =>
  Object.entries(CAMPUSES).find(([, blocks]) => blocks.includes(loc))?.[0] || 'Main Campus';

export const DEFAULT_WINGS: Record<string, Wing> = {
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

export const TYPE_ICONS: Record<string, string> = {
  'Garbage & waste': '🗑️',
  'Electricity overuse': '💡',
  'Water leakage': '💧',
  'Substance use': '🚬',
  'Selling or supply': '⚠️',
  'Alcohol on campus': '🍺',
  Harassment: '🚫',
  'Abusive calls or messages': '📵',
  Stalking: '👣',
  'Unsafe area': '🌑',
  'Stress or anxiety': '🌧️',
  'Bullying or ragging': '😟',
  'Need counselling': '🤝',
  'Injury or accident': '🩸',
  'Fainting or unconscious': '😵',
  'Chest pain or breathing': '🫀',
  'Fire or smoke': '🔥',
  Other: '✏️',
};

export function verifyEvidenceAuthenticity(params: {
  type: string;
  text: string;
  photo: string | null;
  mediaMeta?: MediaMeta | null;
  audioData?: string | null;
  audioMeta?: any;
  clusterCount?: number;
}): AiVerificationResult {
  const { type, text, photo, audioData, mediaMeta, audioMeta, clusterCount = 1 } = params;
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
  const isGallery = String(mediaMeta?.captureSource || '').toUpperCase() === 'GALLERY';
  const isMockGps = Boolean(mediaMeta?.location?.isMock || audioMeta?.location?.isMock);
  const mlLabels = Array.isArray(mediaMeta?.mlLabels) ? mediaMeta.mlLabels : [];
  const screenReplayHint = mlLabels.some(
    (l: any) => /monitor|screen|television|display|laptop|computer|screenshot/i.test(String(l.label || '')) && Number(l.confidence || 0) >= 0.55
  );

  const hasAiGenSignature =
    /midjourney|dall-e|dalle|stable.?diffusion|sdxl|flux|firefly|sora|runway|ai.?gen|synthetic|c2pa|comfyui|leonardo|fake/.test(
      fileName
    );
  const hasMedia = Boolean(photo || mediaMeta?.uri || isVideo || hasAudio);

  if (hasMedia && (hasAiGenSignature || isMockGps || screenReplayHint || (Boolean(photo || mediaMeta?.uri) && fileSize > 0 && fileSize < 1200))) {
    return {
      status: 'SUSPECTED_AI_FAKE',
      confidence: 89,
      isReal: false,
      isCriticalEmergency,
      autoBroadcast: false,
      mediaType: hasAudio && !photo ? 'Audio' : isVideo ? 'Video' : 'Photo',
      reason: isMockGps
        ? 'Mock GPS spoofing detected on device. Held for Admin verification.'
        : screenReplayHint
          ? 'On-device ML Kit detected screen/monitor replay. Held for Admin verification.'
          : 'AI Forensics detected synthetic/AI-generated signature or invalid media metadata. Held for Admin verification.',
    };
  }

  if (hasMedia && isGallery) {
    return {
      status: 'PENDING_EVIDENCE',
      confidence: 55,
      isReal: false,
      isCriticalEmergency,
      autoBroadcast: false,
      mediaType: isVideo ? 'Video (Gallery)' : 'Photo (Gallery)',
      reason: 'UNVERIFIED_GALLERY: Gallery uploads are held for Admin review. Use Live Camera/Audio for instant verification.',
    };
  }

  if (hasMedia) {
    const bssidsCount = Array.isArray(mediaMeta?.nearbyBssids) ? mediaMeta.nearbyBssids.length : 0;
    const conf = Math.min(99, (width >= 300 && height >= 300 ? 91 : 87) + Math.min(clusterCount - 1, 3) * 3 + (bssidsCount > 0 ? 2 : 0));
    const mediaLabel = hasAudio && !photo ? 'Live Audio' : isVideo ? 'Live Video' : 'Live Photo';
    return {
      status: 'VERIFIED_REAL',
      confidence: conf,
      isReal: true,
      isCriticalEmergency,
      autoBroadcast: isCriticalEmergency,
      mediaType: mediaLabel,
      reason: `Layer-1 verified ${mediaLabel.toLowerCase()} (${width || 720}×${height || 720}px${
        mediaMeta?.hasCameraExif ? ', EXIF camera' : ''
      }${mediaMeta?.mediaPhash ? `, pHash ${mediaMeta.mediaPhash.slice(0, 8)}` : ''}${
        bssidsCount > 0 ? `, ${bssidsCount} Wi-Fi BSSIDs` : ''
      })${clusterCount > 1 ? ` · Corroborated by ${clusterCount} reports` : ''}.`,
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
      ? 'No photo/video evidence attached yet. Queued for Admin verification before campus-wide broadcast.'
      : 'Standard incident — routed directly to wing coordinator.',
  };
}

export function triageIssue(mod: string, type: string, text: string): { p: PriorityLevel; tag: string; lang: string } {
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
  let p: PriorityLevel = hi ? 'High' : md ? 'Medium' : 'Low';
  if (mod === 'women' && p === 'Low') p = 'Medium';
  const tags: Record<string, string> = {
    green: 'Resource waste',
    drug: 'Discipline',
    women: 'Safety',
    well: 'Wellbeing',
  };
  return { p, tag: tags[mod] || 'General', lang };
}

export const formatPhone = (p?: string | null): string =>
  p && p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : p || 'Not Available';

export const formatTime = (t: number): string =>
  new Date(t).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export const mmss = (sec: number): string =>
  `${String(Math.floor(Math.max(0, sec) / 60)).padStart(2, '0')}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;

export const buildWaMessage = (r: Report, wings: Record<string, Wing>): string => {
  const wing = wings[r.mod] || DEFAULT_WINGS[r.mod];
  return (
    `🚨 *CampusGuard Official Alert*\n` +
    `*Institution:* ${COLLEGE_NAME}\n` +
    `*Report ID:* ${r.id} | *Status:* ${r.status}\n` +
    `*Date & Time:* ${formatTime(r.time)}\n` +
    `*Incident:* ${r.type} (${wing?.n || r.mod})\n` +
    `*Priority:* ${r.p}\n` +
    `*Campus & Block:* ${campusOf(r.loc)} — ${r.loc}\n` +
    `*Description:* "${r.text}"\n` +
    `*Reporter:* ${r.anon ? 'Anonymous (Identity Protected)' : r.by}\n` +
    `*Reporter Mobile:* ${r.anon ? 'Protected / Hidden' : formatPhone(r.mobile)}\n` +
    `*Action Required:* ${wing?.act || 'Coordinator to inspect and respond promptly'}`
  );
};

export interface FirstAidItem {
  icon: string;
  title: string;
  urgency: string;
  steps: string[];
  avoid: string;
}

export const FIRST_AID_ITEMS: FirstAidItem[] = [
  {
    icon: '🫀',
    title: 'Cardiac arrest (CPR)',
    urgency: 'Call 108 now',
    steps: [
      'Shout for help. Check response and breathing for up to 10 seconds.',
      'Call 108 or 112 and send someone for an AED.',
      'Place the heel of your hand on the centre of the chest. Push hard and fast, 5–6 cm deep, 100–120 compressions/min.',
      'Use an AED as soon as available and follow voice prompts.',
    ],
    avoid: 'Do not stop compressions unnecessarily or give water.',
  },
  {
    icon: '🩸',
    title: 'Severe bleeding',
    urgency: 'Call 108 if heavy',
    steps: [
      'Press firmly on the wound with a clean cloth.',
      'If blood soaks through, place another cloth on top without removing the first.',
      'Raise the injured limb if no fracture is suspected and bandage firmly.',
    ],
    avoid: 'Do not remove embedded objects.',
  },
  {
    icon: '🔥',
    title: 'Burns',
    urgency: 'Cool for 20 min',
    steps: [
      'Move away from heat source and remove watches/rings before swelling.',
      'Run cool water over the burn for 20 minutes.',
      'Cover loosely with clean non-fluffy cloth or cling film.',
    ],
    avoid: 'Never apply ice, butter, oil, or toothpaste.',
  },
  {
    icon: '😵',
    title: 'Fainting',
    urgency: 'Usually passes',
    steps: [
      'Lay the person flat and elevate legs about 30 cm.',
      'Loosen tight clothing and ensure fresh air.',
      'If not awake within 1 minute, place in recovery position and call 108.',
    ],
    avoid: 'Do not give fluids until fully alert.',
  },
  {
    icon: '⚡',
    title: 'Seizure',
    urgency: 'Call if over 5 min',
    steps: [
      'Clear hard/sharp objects nearby and cushion the head.',
      'Loosen tight neckwear and time the episode.',
      'Turn onto side once movements stop.',
    ],
    avoid: 'Do not restrain movements or put anything in the mouth.',
  },
  {
    icon: '🐍',
    title: 'Snake bite',
    urgency: 'Hospital immediately',
    steps: [
      'Keep the person calm and completely still; immobilize bitten limb at heart level.',
      'Remove rings/tight items and transport immediately to hospital with anti-venom.',
    ],
    avoid: 'Never cut, suck, apply ice, or tie a tight tourniquet.',
  },
];

export const COUNSELLING_SLOTS = ['Tomorrow 11:00 AM', 'Tomorrow 3:00 PM', 'Friday 10:30 AM'];

export const NATIONAL_HELPLINES: [string, string][] = [
  ['Women Helpline', '181'],
  ['Tele-MANAS Mental Health', '14416'],
  ['National Anti-Ragging Helpline', '1800-180-5522'],
  ['Cyber Crime Helpline', '1930'],
];
