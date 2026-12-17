// Zero-cost Admin AI Knowledge Guide & deterministic query engine ($0 API cost)

const APP_KNOWLEDGE_BASE = [
  {
    id: 'chat',
    keywords: ['chat', 'whatsapp', 'anonymous', 'subhadra', 'message', 'women', 'group'],
    title: '💬 Anonymous WhatsApp-Style Group Chat',
    answer:
      '• Only enabled on anonymous Subhadra Shakti (Women’s Wing) reports.\n' +
      '• Forms a group between the Student (shown only as "Anonymous") and all assigned Coordinator(s) (shown by name).\n' +
      '• Tap "💬 Chat" inside any anonymous case card to open the WhatsApp-style conversation.\n' +
      '• Once a report is marked Resolved, sending new messages is disabled, while the full chat stays saved read-only in Full History.',
  },
  {
    id: 'antifake',
    keywords: ['fake', 'ai detection', 'camera', 'video', 'audio', 'exif', 'phash', 'ml kit', 'mlkit', 'bssid', 'wifi', 'geofence', 'mock', 'media verification', 'authenticity', 'layer'],
    title: '🛡️ 5-Layer Media, Audio, Description & Campus Proof',
    answer:
      '• Layer 1 (On-Device, Free): Captures live in-app Camera/Video/Audio, EXIF camera tags, 64-bit pHash (blocks recycled photos), Google ML Kit labels (flags screen photos/mismatches), Mock-GPS rejection, campus Geofence polygon + Wi-Fi BSSID scans, and accelerometer micro-motion.\n' +
      '• Layer 2 (Self-Hosted Python FastAPI): Runs CLIP/UnivFD image & video keyframe checks, Moire screen-replay detection, AASIST/Wav2Vec2 audio anti-spoof, and Campus Zone pgvector visual similarity.\n' +
      '• Layer 3 (Borderline Tie-Breaker): Only 40–75% uncertain critical emergencies optionally trigger an external tie-breaker; clear real (<25% risk) auto-verify and >75% or duplicate pHash hold for Admin.',
  },
  {
    id: 'leave',
    keywords: ['leave', 'absent', 'holiday', 'reassign', 'urgent', 'pause', 'verify leave', 'leave verification', 'letter'],
    title: '🏖️ Verified Coordinator Leave & Urgent Reassignment',
    answer:
      '• Coordinators cannot fake absence (blocked 403) until Admin adds/verifies their leave letter under Teams & Rules → Coordinator Leave Verification List.\n' +
      '• Approved leave auto-expires cleanly once the set days (1–7d) finish.\n' +
      '• New reports skip absent coordinators automatically. Existing open cases show "Paused (On Leave)", notify the student, and show an "⚡ Request Urgent Reassignment" button to shift to another active wing coordinator.',
  },
  {
    id: 'delegation',
    keywords: ['proxy', 'impersonate', 'temporary', 'temp admin', 'delegation', 'delegate', 'absent admin', 'csv', 'testing'],
    title: '🎭 1-Day Temporary Admin Proxy & Impersonate Mode',
    answer:
      '• In Menu → Testing & Proxy, Admin can assign any coordinator as 1-Day Temporary Admin and check which sections they may view.\n' +
      '• Temp Admin is strictly Read-Only + CSV Download Only (all edits/reassignments/announcements are blocked in UI and HTTP 403 on backend).\n' +
      '• Admin can tap "Impersonate Temp View" anytime to preview that exact restricted view.',
  },
  {
    id: 'offline',
    keywords: ['offline', 'outbox', 'sync', 'internet', 'queue', 'draft', 'reconnect'],
    title: '📥 Offline Report Outbox & Auto-Sync',
    answer:
      '• When a student submits a report with no internet, it saves safely in local phone storage (Offline Draft).\n' +
      '• As soon as internet reconnects (4s sync tick, pull-to-refresh, or app resume), it uploads automatically and immediately deletes the local draft from the phone.',
  },
  {
    id: 'sos',
    keywords: ['sos', 'emergency', 'live location', 'sms', 'trusted contact', 'background', 'gps', 'safe walk', 'safe call'],
    title: '🚨 Instant Multi-Contact SOS & Live Location',
    answer:
      '• Uses fast cached + high-accuracy GPS and sends emergency SMS to ALL trusted contacts simultaneously.\n' +
      '• Keeps a non-removable WhatsApp-style Live Location notification active while running in background and alerts if internet drops.\n' +
      '• Includes Safe Walk timer alerts and Safe Call fake-ring triggers.',
  },
  {
    id: 'smartlib',
    keywords: ['smartlib', 'library', 'pqp', 'pdf', 'ppt', 'notes', 'upload', 'material', 'branch', 'semester'],
    title: '📚 SmartLib Academic Document Hub',
    answer:
      '• Auto-matches documents to each student’s Branch and Semester (PQP, Model Papers, Notes PDF, PPT, Lab Manuals).\n' +
      '• Only Coordinators and Admins can upload/delete files; Students can preview PDFs page-by-page inside the app and download to Downloads/CampusGuard.',
  },
  {
    id: 'carpool',
    keywords: ['carpool', 'bikepool', 'ride', 'pool', 'commute', 'seat'],
    title: '🚗 Student Car & Bike Pooling',
    answer:
      '• Verified students can post Car or Bike rides with Open/My Rides/All/Completed filters, co-rider call shortcuts, safety trip sharing, and spam flagging.',
  },
  {
    id: 'spam',
    keywords: ['spam', 'bogus', 'fake report', 'strike', 'rate limit', 'duplicate'],
    title: '🚫 Anti-Spam & Abuse Protection',
    answer:
      '• Automatically blocks gibberish (<2 words or repeated chars), duplicate descriptions within 10 mins, and >3 reports in 5 mins.\n' +
      '• Coordinators/Admins can flag or restore reports under Spam Review; 3+ strikes auto-deprioritize future non-critical reports.',
  },
  {
    id: 'ota',
    keywords: ['ota', 'update', 'play store', 'beta', 'release', 'apk', 'version', 'install'],
    title: '☁️ Live Cloud OTA Updates & Play Store Releases',
    answer:
      '• JS/UI fixes push live inside the app via Cloud OTA (ota_releases) without requiring an APK reinstall.\n' +
      '• Native Kotlin changes (Camera/Audio/ML Kit/Permissions) require building a fresh .apk / Play Console .aab release.',
  },
];

function answerAdminAiQuestion({ query, collegeName, reports, staff, sosCount, delegation, rideCount, paperCount }) {
  const q = String(query || '').toLowerCase();
  const open = reports.filter((r) => r.status !== 'Resolved' && !r.isSpam);
  const spamCount = reports.filter((r) => r.isSpam).length;
  const hi = open.filter((r) => r.p === 'High');
  const resCount = reports.filter((r) => r.status === 'Resolved').length;
  const staffMap = Object.fromEntries(staff.map((s) => [s.id, s.n]));
  const absentStaff = staff.filter((s) => s.on_leave || s.onLeave);

  // Check if question asks "how", "what is", "explain", or matches an app feature guide strongly
  const wantsFeatureHelp = /\b(how|what|explain|guide|work|works|enable|disable|feature|mean|difference|does)\b/.test(q);
  let bestGuide = null;
  let bestHits = 0;
  for (const item of APP_KNOWLEDGE_BASE) {
    let hits = 0;
    for (const kw of item.keywords) {
      if (q.includes(kw)) hits += kw.includes(' ') ? 2 : 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestGuide = item;
    }
  }

  // Live DB analytics branches
  const getAssigned = (r) => {
    if (Array.isArray(r.assignedIds) && r.assignedIds.length) return r.assignedIds;
    if (r.assigned_ids_json) {
      try {
        return JSON.parse(r.assigned_ids_json);
      } catch {}
    }
    if (Array.isArray(r.assigned_ids)) return r.assigned_ids;
    return r.assigned_to && r.assigned_to !== 'none' ? [r.assigned_to] : r.to && r.to !== 'none' ? [r.to] : [];
  };

  let liveSection = '';
  if (/high|urgent|priority|critical/.test(q)) {
    liveSection =
      `There are ${hi.length} open High-Priority reports:\n` +
      (hi
        .slice(0, 8)
        .map((r) => `• ${r.id}: ${r.type} at ${r.loc} — ${getAssigned(r).map((id) => staffMap[id] || id).join(', ') || 'Unassigned'}`)
        .join('\n') || '• None open right now.');
  } else if (/absent|leave|coordinator|staff|workload|team/.test(q)) {
    liveSection =
      `Staff Overview (${staff.length} coordinators, ${absentStaff.length} on leave):\n` +
      (absentStaff.length
        ? absentStaff.map((s) => `• 🏖️ ${s.n} (${s.r}) — ${s.leave_reason || s.leaveReason || 'Approved leave'}`).join('\n')
        : '• All coordinators are currently active.');
  } else if (/block|hotspot|campus|where|most/.test(q)) {
    const locCnt = {};
    reports.forEach((r) => {
      locCnt[r.loc] = (locCnt[r.loc] || 0) + 1;
    });
    const sorted = Object.entries(locCnt).sort((a, b) => b[1] - a[1]);
    liveSection = `Top reporting locations:\n` + (sorted.slice(0, 5).map(([loc, c]) => `• ${loc}: ${c} report(s)`).join('\n') || '• No reports yet.');
  } else if (/fake|ai|suspected|spoof|media|verify/.test(q) && !wantsFeatureHelp) {
    const flagged = reports.filter((r) => (r.aiVerification || r.ai_verify_json)?.status === 'SUSPECTED_AI_FAKE');
    liveSection = `Media Forensics Queue: ${flagged.length} report(s) flagged as suspected fake/spoof.`;
  } else if (/sos|escalat/.test(q) && !wantsFeatureHelp) {
    liveSection = `Active SOS Alerts: ${sosCount || 0} · Escalated Open Reports: ${open.filter((r) => r.escalated).length} · Total Pending: ${open.length}.`;
  } else if (/summary|overview|stat|rate|resolv/.test(q) || !bestGuide) {
    const rate = reports.length ? Math.round((resCount / reports.length) * 100) : 0;
    liveSection =
      `${collegeName} Live Summary:\n` +
      `• Reports: ${reports.length} total (${resCount} solved / ${rate}%, ${open.length} open, ${spamCount} spam)\n` +
      `• Staff: ${staff.length} coordinators (${absentStaff.length} absent)\n` +
      `• Live SOS: ${sosCount || 0} · SmartLib Docs: ${paperCount || 0} · Carpools: ${rideCount || 0}` +
      (delegation?.active ? `\n• 1-Day Temp Admin Active: ${delegation.staffName || delegation.staff_name}` : '');
  }

  if (bestGuide && (wantsFeatureHelp || bestHits >= 1)) {
    return `${bestGuide.title}\n${bestGuide.answer}${liveSection ? `\n\n📊 Live Data:\n${liveSection}` : ''}`;
  }
  return liveSection || `Ask me about any CampusGuard feature (Chat, 5-Layer Media Check, Leave Verification, 1-Day Proxy, SOS, Offline Sync, SmartLib) or live reports/stats!`;
}

module.exports = { APP_KNOWLEDGE_BASE, answerAdminAiQuestion };
