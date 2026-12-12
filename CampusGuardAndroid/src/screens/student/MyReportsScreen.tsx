import React, { useState } from 'react';
import { Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import { TYPE_ICONS, campusOf, formatPhone, formatTime } from '../../constants/campusData';
import { StudentUser } from '../../types';
import { useApp } from '../../context/AppContext';
import { dialNumber } from '../../native/CampusNative';
import { AppButton, Avatar, Card, Tag, useThemeUI } from '../../components/UI';
import { StudentHeader } from '../../components/StudentChrome';
import { ReportConfirmationView } from './ReportFormAndConfirmationScreen';

export const MyReportsScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    lastCreatedReportId,
    setStudentScreen,
    setSelectedMod,
    setLastCreatedReportId,
    setPreviewPhoto,
    sendReportChat,
    rateReport,
    offlineQueueCount,
    flushOfflineReportOutbox,
    requestUrgentReassign,
  } = useApp();

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  if (lastCreatedReportId) {
    return <ReportConfirmationView reportId={lastCreatedReportId} />;
  }

  const user = (data.user as StudentUser) || { name: 'Student', mobile: '', sid: '' };
  const myReports = data.reports.filter(
    (r) => r.by === user.name || r.mobile === user.mobile || (user.sid && r.sid === user.sid)
  );
  const statuses = ['Received', 'In review', 'Resolved'];

  return (
    <View>
      <StudentHeader title="My Reports" onOpenMenu={onOpenMenu} onToggleNotif={onToggleNotif} />

      <View style={styles.topRow}>
        <Text style={styles.muted}>{myReports.length} report(s) submitted</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <AppButton
            title="🕒 History"
            small
            variant="ghost"
            onPress={() => setStudentScreen('history')}
          />
          <AppButton
            title="+ New Report"
            small
            onPress={() => {
              setSelectedMod('green');
              setLastCreatedReportId(null);
              setStudentScreen('form');
            }}
          />
        </View>
      </View>

      {offlineQueueCount > 0 ? (
        <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.amber, backgroundColor: '#fffbeb', marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink }}>
                📥 {offlineQueueCount} Offline Report{offlineQueueCount > 1 ? 's' : ''} Pending Upload
              </Text>
              <Text style={styles.muted}>
                Saved safely on your phone. Auto-sends on reconnect &amp; immediately deletes the local copy.
              </Text>
            </View>
            <AppButton title="Sync Now" small onPress={() => flushOfflineReportOutbox()} />
          </View>
        </Card>
      ) : null}

      {myReports.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
          <Text style={{ fontSize: 38 }}>📭</Text>
          <Text style={[styles.muted, { marginVertical: 10 }]}>No reports submitted yet.</Text>
          <AppButton
            title="Submit Your First Report"
            onPress={() => {
              setSelectedMod('green');
              setStudentScreen('form');
            }}
          />
        </Card>
      ) : (
        myReports.map((r) => {
          const assignedIds = r.assignedIds?.length ? r.assignedIds : r.to && r.to !== 'none' ? [r.to] : [];
          const team = assignedIds.map((id) => data.staff.find((s) => s.id === id)).filter(Boolean) as typeof data.staff;
          const staff = team[0] || data.staff.find((s) => s.id === r.to);
          const idx = statuses.indexOf(r.status);
          const wing = data.wings[r.mod];
          const absentMember = team.find((m) => m.onLeave && (!m.leaveUntil || m.leaveUntil > Date.now()));
          const showLeavePause = r.status !== 'Resolved' && !r.isSpam && Boolean(r.pausedOnLeave || absentMember);

          return (
            <Card key={r.id}>
              {r.photo ? (
                <TouchableOpacity onPress={() => setPreviewPhoto(r.photo)} activeOpacity={0.9}>
                  <Image source={{ uri: r.photo }} style={styles.photo} resizeMode="cover" />
                </TouchableOpacity>
              ) : null}

              <View style={styles.topRow}>
                <Text style={styles.cardTitle}>
                  {TYPE_ICONS[r.type] || ''} {r.type}
                </Text>
                <Tag
                  label={
                    r.offlinePending
                      ? 'Queued Offline'
                      : showLeavePause
                        ? 'Paused (On Leave)'
                        : `${r.escalated && r.status !== 'Resolved' ? 'Escalated · ' : ''}${r.status}`
                  }
                  tone={r.status === 'Resolved' ? 'Low' : r.offlinePending || showLeavePause ? 'Medium' : r.escalated ? 'Escalated' : 'default'}
                />
              </View>

              <Text style={styles.muted}>
                {r.id} · {wing?.n || r.mod} · {campusOf(r.loc)} — {r.loc} · {formatTime(r.time)}
              </Text>
              <Text style={styles.body}>{r.text}</Text>

              {showLeavePause ? (
                <View style={{ marginTop: 8, marginBottom: 8, padding: 10, borderRadius: 12, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a' }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: '#92400e', marginBottom: 3 }}>
                    ⏸️ Coordinator On Leave — Progress Paused
                  </Text>
                  <Text style={[styles.muted, { color: '#78350f', marginBottom: 8 }]}>
                    {absentMember
                      ? `${absentMember.n} is absent${absentMember.leaveUntil ? ` until ${new Date(absentMember.leaveUntil).toLocaleDateString()}` : ''}. Progress is paused until they return.`
                      : 'All wing coordinators are currently on leave — progress is paused.'}
                  </Text>
                  {!r.urgentReassignRequested ? (
                    <AppButton
                      title="⚡ Request Urgent Reassignment"
                      small
                      onPress={() => requestUrgentReassign(r.id, 'Urgent resolution requested by student')}
                    />
                  ) : (
                    <Tag label="⚡ Urgent Reassignment Requested" tone="Medium" />
                  )}
                </View>
              ) : null}

              {(r.log || []).map((x, i) => {
                const stf = data.staff.find((s) => s.id === x.by);
                const res = x.st === 'Resolved';
                return (
                  <View key={i} style={[styles.ans, !res && styles.ansProgress]}>
                    <Text style={styles.ansHead}>
                      {res ? '✅ Resolution' : '💬 Coordinator Update'} ·{' '}
                      <Text style={{ fontFamily: FONTS.sans, color: COLORS.muted }}>
                        {stf ? stf.n : 'Administration'} · {formatTime(x.time)}
                      </Text>
                    </Text>
                    <Text style={styles.ansBody}>{x.t}</Text>
                  </View>
                );
              })}

              {staff ? (
                <View style={styles.asgBox}>
                  <Avatar name={staff.n} size="sm" />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted }}>
                      {team.length > 1 ? `Assigned Coordinators (${team.length})` : 'Assigned Coordinator'}
                    </Text>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink }}>
                      {team.map((m) => m.n).join(' & ')}
                    </Text>
                    <Text style={styles.muted}>
                      {staff.r} · {formatPhone(staff.ph)}
                    </Text>
                  </View>
                  <AppButton title="Call" small variant="ghost" onPress={() => dialNumber(staff.ph)} />
                </View>
              ) : null}

              <View style={styles.tl}>
                <View style={[styles.tlDot, styles.tlDotDone]} />
                <View style={[styles.tlLine, idx > 0 && styles.tlDotDone]} />
                <View style={[styles.tlDot, idx > 0 && styles.tlDotDone]} />
                <View style={[styles.tlLine, idx > 1 && styles.tlDotDone]} />
                <View style={[styles.tlDot, idx > 1 && styles.tlDotDone]} />
              </View>
              <View style={styles.tlLabels}>
                <Text style={styles.tlLabel}>Received</Text>
                <Text style={styles.tlLabel}>In review</Text>
                <Text style={styles.tlLabel}>Resolved</Text>
              </View>

              {(r.chat || []).length > 0 ? (
                <View style={styles.chatWrap}>
                  {r.chat.map((c, ci) => (
                    <View key={ci} style={{ marginVertical: 3, alignItems: c.f === 'You' ? 'flex-end' : 'flex-start' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Tag label={c.f} />
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: COLORS.ink }}>{c.t}</Text>
                      </View>
                    </View>
                  ))}
                  <View style={styles.replyRow}>
                    <TextInput
                      style={styles.replyInput}
                      value={replyDrafts[r.id] || ''}
                      onChangeText={(val) => setReplyDrafts((p) => ({ ...p, [r.id]: val }))}
                      placeholder="Reply to coordinator"
                      placeholderTextColor="#9ca3af"
                    />
                    <AppButton
                      title="Send"
                      small
                      onPress={async () => {
                        const msg = (replyDrafts[r.id] || '').trim();
                        if (!msg) return;
                        await sendReportChat(r.id, msg);
                        setReplyDrafts((p) => ({ ...p, [r.id]: '' }));
                      }}
                    />
                  </View>
                </View>
              ) : null}

              {r.status === 'Resolved' ? (
                <View style={styles.rateRow}>
                  <Text style={styles.muted}>{r.rate ? `Rated ${r.rate}/5` : 'Rate resolution'}</Text>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <TouchableOpacity key={star} onPress={() => rateReport(r.id, star)}>
                        <Text style={{ fontSize: 22, color: (r.rate || 0) >= star ? '#f59e0b' : '#d1d5db' }}>★</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  photo: {
    width: '100%',
    height: 185,
    borderRadius: 12,
    marginBottom: 10,
  },
  cardTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 15,
    color: COLORS.ink,
    flex: 1,
  },
  muted: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: COLORS.muted,
  },
  body: {
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: COLORS.ink,
    marginVertical: 8,
    lineHeight: 20,
  },
  ans: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 10,
    marginVertical: 5,
  },
  ansProgress: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.lineAlt,
  },
  ansHead: {
    fontFamily: FONTS.sansBold,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  ansBody: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    marginTop: 4,
  },
  asgBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
  },
  tl: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  tlDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.lineAlt,
  },
  tlLine: {
    flex: 1,
    height: 3,
    backgroundColor: COLORS.lineAlt,
  },
  tlDotDone: {
    backgroundColor: COLORS.green,
  },
  tlLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  tlLabel: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: COLORS.muted,
  },
  chatWrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f1ed',
  },
  replyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  replyInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    backgroundColor: '#ffffff',
  },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
});
