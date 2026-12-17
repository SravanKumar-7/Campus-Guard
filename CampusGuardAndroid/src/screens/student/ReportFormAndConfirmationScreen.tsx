import React, { useState } from 'react';
import { Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import {
  COLLEGE_NAME,
  LOCS,
  TYPE_ICONS,
  campusOf,
  formatPhone,
  triageIssue,
  verifyEvidenceAuthenticity,
} from '../../constants/campusData';
import { AudioMeta, MediaMeta } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  dialNumber,
  openWhatsApp,
  pickMediaEvidence,
  startLiveAudioCaptureNative,
  stopLiveAudioCaptureNative,
} from '../../native/CampusNative';
import { AppButton, Card, SwitchRow, Tag, useThemeUI } from '../../components/UI';

export const ReportFormScreen: React.FC = () => {
  const {
    data,
    selectedMod,
    setSelectedMod,
    anonDefault,
    setStudentScreen,
    submitReport,
    showToast,
  } = useApp();
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const wing = data.wings[selectedMod] || Object.values(data.wings)[0];
  const [issueType, setIssueType] = useState<string>('');
  const [loc, setLoc] = useState<string>(LOCS[0]);
  const [text, setText] = useState<string>('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [mediaMeta, setMediaMeta] = useState<MediaMeta | null>(null);
  const [audioData, setAudioData] = useState<string | null>(null);
  const [audioMeta, setAudioMeta] = useState<AudioMeta | null>(null);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [anon, setAnon] = useState<boolean>(anonDefault);
  const [submitting, setSubmitting] = useState(false);

  const pct = 33 + (issueType ? 33 : 0) + (text.trim().length >= 10 ? 34 : 0);
  const ai = text.trim().length >= 10 ? triageIssue(selectedMod, issueType, text) : null;
  const aiMediaCheck =
    photo || audioData
      ? verifyEvidenceAuthenticity({
          type: issueType,
          text,
          photo,
          audioData,
          mediaMeta,
          audioMeta,
          clusterCount: 1,
        })
      : null;

  const handleAttachMedia = async (source: 'camera' | 'gallery', kind: 'photo' | 'video') => {
    const picked = await pickMediaEvidence(source, kind);
    if (picked) {
      setPhoto(picked.uri);
      setMediaMeta(picked.meta);
    }
  };

  const handleToggleAudio = async () => {
    if (!recordingAudio) {
      const started = await startLiveAudioCaptureNative();
      if (started) setRecordingAudio(true);
    } else {
      const res = await stopLiveAudioCaptureNative();
      setRecordingAudio(false);
      if (res) {
        setAudioData(res.dataUrl);
        setAudioMeta(res.meta);
        showToast(`Live audio recorded (${Math.max(1, Math.round((res.meta.durationMs || 1000) / 1000))}s)`);
      }
    }
  };

  const handleSubmit = async () => {
    if (!issueType) return showToast('Please select what happened');
    if (text.trim().length < 8) return showToast('Please briefly describe the issue');
    setSubmitting(true);
    await submitReport({
      mod: selectedMod,
      type: issueType,
      text: text.trim(),
      loc,
      anon: selectedMod === 'women' ? anon : false,
      photo,
      mediaMeta,
      audioData,
      audioMeta,
    });
    setSubmitting(false);
  };

  return (
    <View>
      <Card>
        <View style={styles.rowBetween}>
          <AppButton title="← Back" small variant="ghost" onPress={() => setStudentScreen('home')} />
          <Text style={{ fontSize: 28 }}>{wing.ic}</Text>
        </View>
        <Text style={styles.wingTitle}>{wing.n}</Text>
        <Text style={styles.muted}>
          Goes directly to: <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.ink }}>{wing.to}</Text> · {COLLEGE_NAME}
        </Text>
        <View style={styles.pgb}>
          <View style={[styles.pgbFill, { width: `${pct}%` }]} />
        </View>
      </Card>

      {selectedMod === 'medical' ? (
        <Card style={styles.medAlert}>
          <Text style={styles.medAlertTxt}>Life-threatening emergency? Call 108 first, then submit report.</Text>
          <View style={{ alignSelf: 'flex-start', marginTop: 8 }}>
            <AppButton title="📞 Call Ambulance 108" small variant="red" onPress={() => dialNumber('108')} />
          </View>
        </Card>
      ) : null}

      <Text style={styles.stepHead}>1. Switch Category (if needed)</Text>
      <View style={styles.chips}>
        {Object.entries(data.wings).map(([k, x]) => {
          const on = selectedMod === k;
          return (
            <TouchableOpacity
              key={k}
              onPress={() => {
                setSelectedMod(k);
                setIssueType('');
              }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>
                {x.ic} {x.n}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.stepHead}>2. What happened?</Text>
      <View style={styles.g3}>
        {wing.types.map((t) => {
          const on = issueType === t;
          return (
            <TouchableOpacity
              key={t}
              onPress={() => setIssueType(t)}
              style={[styles.bigBtn, on && styles.bigBtnOn]}
            >
              <Text style={{ fontSize: 22 }}>{TYPE_ICONS[t] || '•'}</Text>
              <Text style={[styles.bigBtnTxt, on && { color: '#ffffff' }]} numberOfLines={2}>
                {t}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.stepHead}>3. Campus & Block Location</Text>
      <View style={styles.chips}>
        {LOCS.map((l) => {
          const on = loc === l;
          return (
            <TouchableOpacity key={l} onPress={() => setLoc(l)} style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>
                {l}{' '}
                <Text style={{ fontSize: 11, opacity: 0.75 }}>({campusOf(l).split(' ')[0]})</Text>
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.stepHead}>4. Describe the issue</Text>
      <TextInput
        style={styles.textarea}
        multiline
        numberOfLines={4}
        value={text}
        onChangeText={setText}
        placeholder="Describe clearly what happened, when, and any helpful details..."
        placeholderTextColor="#9ca3af"
        textAlignVertical="top"
      />

      <View style={styles.aiBox}>
        {ai ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <Text style={styles.aiText}>🤖 AI reads this as</Text>
              <Tag label={`${ai.p} priority`} tone={ai.p} />
              <Tag label={ai.tag} />
              {ai.lang !== 'English' ? <Tag label={ai.lang} /> : null}
            </View>
            <Text style={[styles.muted, { marginTop: 4 }]}>Routes to: {wing.to}</Text>
          </>
        ) : (
          <Text style={styles.aiText}>🤖 AI triage appears automatically as you describe the issue.</Text>
        )}
      </View>

      <View style={styles.dropBox}>
        {photo || audioData ? (
          <>
            {photo ? (
              mediaMeta?.isVideo ? (
                <View style={{ alignItems: 'center', paddingVertical: 14, gap: 4 }}>
                  <Text style={{ fontSize: 32 }}>🎥</Text>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink }}>
                    Video Evidence Attached ({mediaMeta.captureSource || 'Camera'})
                  </Text>
                  <Text style={styles.muted}>
                    {mediaMeta.fileName || 'video.mp4'}
                    {mediaMeta.duration ? ` · ${Math.round(mediaMeta.duration)}s` : ''}
                  </Text>
                </View>
              ) : (
                <Image source={{ uri: photo }} style={styles.previewImg} resizeMode="cover" />
              )
            ) : null}

            {audioData && audioMeta ? (
              <View style={{ marginTop: photo ? 8 : 0, padding: 10, borderRadius: 10, backgroundColor: '#f1f5f9', width: '100%' }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: COLORS.ink }}>
                  🎙️ Live Mic Audio Attached ({Math.max(1, Math.round((audioMeta.durationMs || 1000) / 1000))}s)
                </Text>
                <Text style={styles.muted}>
                  {audioMeta.ambientNoiseDetected !== false ? '✓ Natural ambient room noise' : '⚠️ Flat silence'} · Motion variance {Number(audioMeta.motionVariance || 0).toFixed(2)}
                </Text>
              </View>
            ) : null}

            {aiMediaCheck ? (
              <View style={{ marginTop: 8, alignItems: 'center', gap: 4 }}>
                <Tag
                  label={
                    aiMediaCheck.status === 'VERIFIED_REAL'
                      ? `🛡️ Verified Live Evidence (${aiMediaCheck.confidence}%)`
                      : aiMediaCheck.status === 'SUSPECTED_AI_FAKE'
                        ? `⚠️ AI/Spoof Flagged (${aiMediaCheck.confidence}%)`
                        : '⏳ Held for Admin Review (Gallery/Check)'
                  }
                  tone={
                    aiMediaCheck.status === 'VERIFIED_REAL'
                      ? 'Low'
                      : aiMediaCheck.status === 'SUSPECTED_AI_FAKE'
                        ? 'High'
                        : 'Medium'
                  }
                />
                <Text style={[styles.muted, { fontSize: 11.5, textAlign: 'center' }]}>{aiMediaCheck.reason}</Text>
                {mediaMeta?.mlLabels?.length ? (
                  <Text style={[styles.muted, { fontSize: 11, textAlign: 'center' }]}>
                    On-device ML Kit: {mediaMeta.mlLabels.slice(0, 4).map((l) => `${l.label} (${Math.round(l.confidence * 100)}%)`).join(', ')}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 8, flexWrap: 'wrap' }}>
              <AppButton title="📷 Live Photo" small variant="ghost" onPress={() => handleAttachMedia('camera', 'photo')} />
              <AppButton title="🎥 Live Video" small variant="ghost" onPress={() => handleAttachMedia('camera', 'video')} />
              <AppButton
                title={recordingAudio ? '⏹ Stop Mic' : '🎙️ Live Audio'}
                small
                variant={recordingAudio ? 'red' : 'ghost'}
                onPress={handleToggleAudio}
              />
              <AppButton
                title="Remove All"
                small
                variant="ghost"
                onPress={() => {
                  setPhoto(null);
                  setMediaMeta(null);
                  setAudioData(null);
                  setAudioMeta(null);
                }}
              />
            </View>
          </>
        ) : (
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Text style={styles.muted}>📷🎥🎙️ Add Live Camera, Video, or Mic Audio (5-Layer Verified)</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <AppButton title="📷 Live Photo" small variant="ghost" onPress={() => handleAttachMedia('camera', 'photo')} />
              <AppButton title="🎥 Live Video" small variant="ghost" onPress={() => handleAttachMedia('camera', 'video')} />
              <AppButton
                title={recordingAudio ? '⏹ Stop & Attach Audio' : '🎙️ Live Audio'}
                small
                variant={recordingAudio ? 'red' : 'ghost'}
                onPress={handleToggleAudio}
              />
              <AppButton title="Gallery (Unverified)" small variant="ghost" onPress={() => handleAttachMedia('gallery', 'photo')} />
            </View>
          </View>
        )}
      </View>

      {selectedMod === 'women' ? (
        <Card style={{ paddingVertical: 6 }}>
          <SwitchRow
            title="Report Anonymously (Subhadra Shakti)"
            subtitle="Your name and mobile number stay hidden from staff"
            value={anon}
            onValueChange={setAnon}
          />
        </Card>
      ) : null}

      <AppButton title={submitting ? 'Submitting...' : 'Submit Report'} disabled={submitting} onPress={handleSubmit} />
    </View>
  );
};

export const ReportConfirmationView: React.FC<{ reportId: string }> = ({ reportId }) => {
  const { data, setLastCreatedReportId } = useApp();
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const r = data.reports.find((x) => x.id === reportId);
  if (!r) return null;
  const assignedList = r.assignedIds?.length
    ? r.assignedIds
    : r.to && r.to !== 'none'
      ? [r.to]
      : [];
  const team = assignedList
    .map((id) => data.staff.find((x) => x.id === id))
    .filter(Boolean) as typeof data.staff;
  const s = team[0] || data.staff.find((x) => x.id === r.to);
  const sla = { High: 'within 1 hour', Medium: 'within 6 hours', Low: 'within 24 hours' }[r.p];
  const openCount = s ? data.reports.filter((x) => (x.assignedIds?.includes(s.id) || x.to === s.id) && x.status !== 'Resolved').length : 0;

  return (
    <View>
      <View style={styles.cfHead}>
        <View style={styles.okCircle}>
          <Text style={styles.okCircleTxt}>✓</Text>
        </View>
        <Text style={styles.cfTitle}>Report Submitted</Text>
        <Text style={styles.muted}>
          Ref {r.id} · {r.type} · {campusOf(r.loc)} — {r.loc}
        </Text>
      </View>

      <Card>
        <Text style={styles.eb}>
          {team.length > 1 ? `ASSIGNED COORDINATORS (${team.length})` : 'ASSIGNED COORDINATOR'}
        </Text>
        {s ? (
          <>
            <Text style={styles.coordBig}>{team.map((m) => m.n).join(' & ')}</Text>
            <Text style={styles.muted}>{team.map((m) => m.r).join(' · ')}</Text>
            <View style={styles.contactRow}>
              <Text style={styles.muted}>Direct Contact ({s.n})</Text>
              <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.ink }}>{formatPhone(s.ph)}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <AppButton title="📞 Call Coordinator" small onPress={() => dialNumber(s.ph)} />
              <AppButton
                title="💬 WhatsApp"
                small
                variant="ghost"
                onPress={() =>
                  openWhatsApp(
                    s.ph,
                    `Hi, I submitted report ${r.id} (${r.type} at ${r.loc}) on CampusGuard at ${COLLEGE_NAME}.`
                  )
                }
              />
            </View>
            <Text style={[styles.muted, { marginTop: 10, fontSize: 12.5 }]}>
              {team.length > 1
                ? `${team.length} coordinators alerted simultaneously for faster response.`
                : `Auto-assigned by AI based on wing expertise and current workload (${openCount} open case${openCount === 1 ? '' : 's'}).`}
            </Text>
          </>
        ) : (
          <Text style={styles.muted}>Administration has been notified.</Text>
        )}
      </Card>

      <Card>
        {[
          { done: true, label: `Report logged at ${COLLEGE_NAME}` },
          { done: true, label: `AI Priority set to ${r.p}` },
          {
            done: true,
            label: team.length > 1 ? `${team.map((m) => m.n).join(', ')} & Admin notified` : s ? `${s.n} & Admin notified` : 'Administration alerted',
          },
          { done: false, label: `Target resolution: ${sla}` },
        ].map((step, i) => (
          <View key={i} style={styles.stpRow}>
            <View style={[styles.stpDot, !step.done && styles.stpDotWait]}>
              <Text style={{ color: step.done ? '#fff' : COLORS.muted, fontSize: 11, fontFamily: FONTS.sansBold }}>
                {step.done ? '✓' : '…'}
              </Text>
            </View>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.ink, flex: 1 }}>{step.label}</Text>
          </View>
        ))}
      </Card>

      {r.aiVerification ? (
        <Card
          style={{
            backgroundColor:
              r.broadcastStatus === 'AUTO_AI_BROADCAST' ? '#fef2f2' : '#fffbeb',
            borderColor:
              r.broadcastStatus === 'AUTO_AI_BROADCAST' ? '#fca5a5' : '#fde68a',
          }}
        >
          <Text style={styles.eb}>AI EMERGENCY &amp; AUTHENTICITY CHECK</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 4, marginBottom: 6 }}>
            <Tag
              label={
                r.aiVerification.status === 'VERIFIED_REAL'
                  ? `🤖 Real Evidence (${r.aiVerification.confidence}%)`
                  : r.aiVerification.status === 'SUSPECTED_AI_FAKE'
                    ? `⚠️ Flagged AI/Fake (${r.aiVerification.confidence}%)`
                    : '⏳ Evidence Needed'
              }
              tone={
                r.aiVerification.status === 'VERIFIED_REAL'
                  ? 'Low'
                  : r.aiVerification.status === 'SUSPECTED_AI_FAKE'
                    ? 'High'
                    : 'Medium'
              }
            />
            <Tag label={`${r.clusterCount || 1} Crowd Report(s)`} tone={r.clusterCount && r.clusterCount >= 2 ? 'High' : 'default'} />
          </View>
          <Text style={styles.muted}>{r.aiVerification.reason}</Text>
          {r.broadcastStatus === 'AUTO_AI_BROADCAST' ? (
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: COLORS.red, marginTop: 6 }}>
              🚨 Critical emergency auto-broadcasted to all student dashboards!
            </Text>
          ) : r.broadcastStatus === 'PENDING_ADMIN' ? (
            <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.amber, marginTop: 6 }}>
              🛡️ Sent to Admin Safety Ops for manual verification before campus-wide broadcast.
            </Text>
          ) : null}
        </Card>
      ) : null}

      <AppButton title="Track in My Reports" onPress={() => setLastCreatedReportId(null)} />
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  wingTitle: {
    fontFamily: FONTS.display,
    fontSize: 25,
    color: COLORS.ink,
    marginTop: 10,
  },
  muted: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 2,
  },
  pgb: {
    height: 6,
    borderRadius: 9,
    backgroundColor: COLORS.lineAlt,
    marginTop: 10,
    overflow: 'hidden',
  },
  pgbFill: {
    height: '100%',
    backgroundColor: COLORS.inkDark,
    borderRadius: 9,
  },
  medAlert: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  medAlertTxt: {
    color: COLORS.red,
    fontFamily: FONTS.sansBold,
    fontSize: 13.5,
  },
  stepHead: {
    fontFamily: FONTS.sansBold,
    fontSize: 15,
    color: COLORS.ink,
    marginTop: 10,
    marginBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  chipOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipTxt: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.ink,
  },
  chipTxtOn: {
    color: '#ffffff',
  },
  g3: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  bigBtn: {
    width: '31%',
    minHeight: 74,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  bigBtnOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  bigBtnTxt: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.ink,
    textAlign: 'center',
  },
  textarea: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    padding: 13,
    minHeight: 100,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    color: COLORS.ink,
    marginBottom: 10,
  },
  aiBox: {
    backgroundColor: COLORS.slateBg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  aiText: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  dropBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.line,
    borderRadius: 14,
    padding: 14,
    backgroundColor: COLORS.card,
    marginBottom: 12,
  },
  previewImg: {
    width: '100%',
    height: 180,
    borderRadius: 12,
  },
  cfHead: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  okCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  okCircleTxt: {
    color: '#ffffff',
    fontSize: 28,
    fontFamily: FONTS.sansBold,
  },
  cfTitle: {
    fontFamily: FONTS.display,
    fontSize: 26,
    color: COLORS.ink,
  },
  eb: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: '#9ca3af',
    marginBottom: 6,
  },
  coordBig: {
    fontFamily: FONTS.serif,
    fontSize: 28,
    color: COLORS.ink,
  },
  contactRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    padding: 11,
    marginTop: 10,
  },
  stpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  stpDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stpDotWait: {
    backgroundColor: '#e5e7eb',
  },
});
