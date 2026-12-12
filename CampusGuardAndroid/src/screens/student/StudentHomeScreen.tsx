import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import { formatPhone, formatTime } from '../../constants/campusData';
import { StudentUser } from '../../types';
import { useApp } from '../../context/AppContext';
import { AppButton, Avatar, Card, GradientBox, SectionLabel, Tag, useThemeUI } from '../../components/UI';
import { StudentHeader } from '../../components/StudentChrome';

export const StudentHomeScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const { data, setStudentScreen, setSelectedMod, setLastCreatedReportId, dismissAnnouncement, setPreviewPhoto } = useApp();
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const user = (data.user as StudentUser) || { name: 'Student', mobile: '', sid: '' };

  const total = data.stats?.totalReports || data.reports.length || 1;
  const resolved = data.stats?.resolvedReports ?? data.reports.filter((r) => r.status === 'Resolved').length;
  const donePct = Math.round((resolved / total) * 100);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const myReports = data.reports.filter(
    (r) => r.by === user.name || r.mobile === user.mobile || (user.sid && r.sid === user.sid)
  );
  const last = myReports[0];
  const lastStaff = last ? data.staff.find((s) => s.id === last.to) : null;
  const wings = Object.entries(data.wings);
  const activeBroadcasts = (data.emergencyBroadcasts || []).filter((b) => b.status === 'ACTIVE');

  return (
    <View>
      <StudentHeader title={user.name} subtitle={greeting} onOpenMenu={onOpenMenu} onToggleNotif={onToggleNotif} />

      {activeBroadcasts.map((b) => (
        <Card
          key={b.id}
          style={{
            backgroundColor: '#fef2f2',
            borderColor: '#fca5a5',
            borderLeftWidth: 5,
            borderLeftColor: COLORS.red,
          }}
        >
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.red, flex: 1 }}>
              🚨 {b.title}
            </Text>
            <Tag label={`${b.reportCount} Reports`} tone="High" />
          </View>
          <Text style={[styles.mutedText, { color: COLORS.ink, fontFamily: FONTS.sansSemiBold, marginTop: 4 }]}>
            📍 {b.loc} · {b.verifiedBy === 'AI_EVIDENCE_ENGINE' ? `🤖 AI Verified Real (${b.aiConfidence}%)` : '🛡️ Admin Verified'}
          </Text>
          <Text style={[styles.mutedText, { color: COLORS.inkDark, marginTop: 4 }]}>{b.description}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <AppButton
              title="📞 Call 112"
              small
              variant="red"
              onPress={() => {
                const { dialNumber } = require('../../native/CampusNative');
                dialNumber('112');
              }}
            />
            {b.mediaUrl ? (
              <AppButton title="View Evidence" small variant="ghost" onPress={() => setPreviewPhoto(b.mediaUrl)} />
            ) : null}
          </View>
        </Card>
      ))}

      <Card>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.collegeName}>{data.college.name}</Text>
            <Text style={styles.mutedText}>{donePct}% of campus reports resolved</Text>
          </View>
          <AppButton title="Profile ›" small variant="ghost" onPress={() => setStudentScreen('profile')} />
        </View>
        <View style={styles.pbar}>
          <View style={[styles.pbarFill, { width: `${Math.min(100, Math.max(0, donePct))}%` }]} />
        </View>
      </Card>

      {data.ann && !data.annDismissed ? (
        <Card style={styles.noteCard}>
          <View style={styles.noteRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.noteTitle}>📢 {data.college.name}</Text>
              <Text style={styles.noteBody}>{data.ann.text}</Text>
            </View>
            <AppButton title="Okay" small onPress={dismissAnnouncement} />
          </View>
        </Card>
      ) : null}

      <TouchableOpacity activeOpacity={0.9} onPress={() => setStudentScreen('sos')} style={{ marginVertical: 4 }}>
        <GradientBox colors={['#26245f', '#5144c9']} borderRadius={18} style={styles.sosBanner}>
          <View style={styles.sosRing}>
            <Text style={{ fontSize: 22 }}>🚨</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sosBannerTitle}>Emergency SOS</Text>
            <Text style={styles.sosBannerSub}>
              Alert trusted contacts & campus security with live location
            </Text>
          </View>
        </GradientBox>
      </TouchableOpacity>

      <View style={styles.reportHeader}>
        <SectionLabel text="Report an Issue" style={{ marginTop: 0, marginBottom: 0 }} />
        <AppButton
          title="Start New Report →"
          small
          onPress={() => {
            setSelectedMod('green');
            setLastCreatedReportId(null);
            setStudentScreen('form');
          }}
        />
      </View>

      {wings.map(([k, m]) => (
        <TouchableOpacity
          key={k}
          activeOpacity={0.85}
          style={styles.wingRow}
          onPress={() => {
            setSelectedMod(k);
            setLastCreatedReportId(null);
            setStudentScreen('form');
          }}
        >
          <View style={[styles.wingIconBox, { backgroundColor: `${m.c}1F` }]}>
            <Text style={{ fontSize: 21 }}>{m.ic}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.wingTitle}>{m.n}</Text>
            <Text style={styles.wingSub}>{m.s}</Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </TouchableOpacity>
      ))}

      <SectionLabel text="Safety & Support Tools" />
      <View style={styles.toolsGrid}>
        {[
          { key: 'walk', icon: '🚶', label: 'Safe Walk' },
          { key: 'call', icon: '📞', label: 'Safe Call' },
          { key: 'aid', icon: '🩹', label: 'First Aid' },
          { key: 'care', icon: '🆘', label: 'Helplines' },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            activeOpacity={0.85}
            style={styles.toolTile}
            onPress={() => setStudentScreen(t.key as any)}
          >
            <Text style={{ fontSize: 20 }}>{t.icon}</Text>
            <Text style={styles.toolLabel}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <SectionLabel text="Campus Utilities & Commute" />
      <View style={styles.toolsGrid}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.toolTile}
          onPress={() => setStudentScreen('rides')}
        >
          <Text style={{ fontSize: 20 }}>🚗</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.toolLabel}>Car & Bike Pool</Text>
            <Text style={[styles.mutedText, { fontSize: 11 }]} numberOfLines={1}>
              {(data.ridePools || []).filter((r) => r.seatsLeft > 0).length} rides open
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.toolTile}
          onPress={() => setStudentScreen('papers')}
        >
          <Text style={{ fontSize: 20 }}>📚</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.toolLabel}>SmartLib</Text>
            <Text style={[styles.mutedText, { fontSize: 11 }]} numberOfLines={1}>
              {(data.questionPapers || []).length} Branch &amp; Sem docs
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        style={[styles.toolTile, { marginTop: 8, width: '100%' }]}
        onPress={() => setStudentScreen('history')}
      >
        <Text style={{ fontSize: 20 }}>🕒</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.toolLabel}>Activity History</Text>
          <Text style={[styles.mutedText, { fontSize: 11 }]} numberOfLines={1}>
            Timeline of all reported issues, progress updates, SOS &amp; trips
          </Text>
        </View>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.primary }}>View ↗</Text>
      </TouchableOpacity>

      {last ? (
        <>
          <SectionLabel text="Your Latest Report" />
          <Card>
            <View style={styles.rowBetween}>
              <Text style={styles.lastType}>{last.type}</Text>
              <Tag label={last.status} tone={last.status === 'Resolved' ? 'Low' : 'default'} />
            </View>
            <Text style={[styles.mutedText, { marginTop: 4 }]}>
              {data.wings[last.mod]?.n || last.mod} · {last.loc} · {formatTime(last.time)}
            </Text>
            {lastStaff ? (
              <View style={styles.asgBox}>
                <Avatar name={lastStaff.n} size="sm" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.asgLabel}>Assigned Coordinator</Text>
                  <Text style={styles.asgName}>{lastStaff.n}</Text>
                  <Text style={styles.mutedText}>{formatPhone(lastStaff.ph)}</Text>
                </View>
                <AppButton
                  title="Call"
                  small
                  variant="ghost"
                  onPress={() => {
                    const { dialNumber } = require('../../native/CampusNative');
                    dialNumber(lastStaff.ph);
                  }}
                />
              </View>
            ) : null}
          </Card>
        </>
      ) : null}
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  collegeName: {
    fontFamily: FONTS.sansBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  mutedText: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 2,
  },
  pbar: {
    height: 6,
    borderRadius: 9,
    backgroundColor: COLORS.lineAlt,
    marginTop: 10,
    overflow: 'hidden',
  },
  pbarFill: {
    height: '100%',
    backgroundColor: COLORS.inkDark,
    borderRadius: 9,
  },
  noteCard: {
    backgroundColor: COLORS.amberNoteBg,
    borderColor: COLORS.amberNoteBorder,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  noteTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  noteBody: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    marginTop: 3,
    lineHeight: 19,
  },
  sosBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 15,
    marginBottom: 8,
  },
  sosRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosBannerTitle: {
    color: '#ffffff',
    fontFamily: FONTS.sansBold,
    fontSize: 15.5,
  },
  sosBannerSub: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    marginTop: 2,
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 10,
  },
  wingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.lineAlt,
    borderRadius: 16,
    padding: 13,
    marginBottom: 9,
  },
  wingIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wingTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  wingSub: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 1,
  },
  chev: {
    color: '#9ca3af',
    fontSize: 22,
  },
  toolsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  toolTile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.lineAlt,
    borderRadius: 16,
    padding: 14,
  },
  toolLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  lastType: {
    fontFamily: FONTS.sansBold,
    fontSize: 15,
    color: COLORS.ink,
  },
  asgBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    padding: 11,
    marginTop: 10,
  },
  asgLabel: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: COLORS.muted,
  },
  asgName: {
    fontFamily: FONTS.sansBold,
    fontSize: 14,
    color: COLORS.ink,
  },
});
