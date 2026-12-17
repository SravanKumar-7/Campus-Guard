import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../constants/theme';
import { TYPE_ICONS, campusOf, formatTime } from '../constants/campusData';
import { Report, StudentUser, UserRole } from '../types';
import { useApp } from '../context/AppContext';
import { openMapsLocation } from '../native/CampusNative';
import { StudentHeader } from './StudentChrome';
import { AnonymousChatModal } from './AnonymousChatModal';
import { AppButton, Card, Tag, useThemeUI } from './UI';

type HistoryCategory = 'all' | 'inprogress' | 'solved' | 'report' | 'sos' | 'ride' | 'smartlib';

interface HistoryEvent {
  uid: string;
  kind: 'report' | 'sos' | 'ride' | 'smartlib';
  id: string;
  title: string;
  subtitle: string;
  description: string;
  statusLabel: string;
  isSolved: boolean;
  isInProgress: boolean;
  timestamp: number;
  icon: string;
  accentColor: string;
  metaLines: string[];
  reportRef?: Report;
  sosCoords?: { lat: number; lng: number };
}

function getDateBucketLabel(ts: number): 'Today' | 'Yesterday' | 'This Week' | 'Earlier' {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86400000;
  const startWeek = startToday - 6 * 86400000;
  if (ts >= startToday) return 'Today';
  if (ts >= startYesterday) return 'Yesterday';
  if (ts >= startWeek) return 'This Week';
  return 'Earlier';
}

function formatClockTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return formatTime(ts);
  }
}

export const ActivityHistoryView: React.FC<{
  viewerRole: UserRole;
}> = ({ viewerRole }) => {
  const { data, staffId, setPreviewPhoto } = useApp();
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HistoryCategory>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [chatReportId, setChatReportId] = useState<string | null>(null);

  const staffName = (id: string) => data.staff.find((s) => s.id === id)?.n || id;

  const events = useMemo<HistoryEvent[]>(() => {
    const out: HistoryEvent[] = [];
    const stu = viewerRole === 'student' ? (data.user as StudentUser | null) : null;

    const visibleReports = (data.reports || []).filter((r) => {
      if (viewerRole === 'admin') return true;
      if (viewerRole === 'coordinator') {
        const ids = r.assignedIds?.length ? r.assignedIds : r.to && r.to !== 'none' ? [r.to] : [];
        return Boolean(staffId && ids.includes(staffId));
      }
      return Boolean(
        stu && (r.by === stu.name || r.mobile === stu.mobile || (stu.sid && r.sid === stu.sid))
      );
    });

    for (const r of visibleReports) {
      const assignedIds = r.assignedIds?.length ? r.assignedIds : r.to && r.to !== 'none' ? [r.to] : [];
      const teamNames = assignedIds.map(staffName).join(', ') || 'Unassigned';
      const lastEventTs =
        r.log && r.log.length ? Math.max(r.time, ...r.log.map((l) => Number(l.time) || 0)) : r.time;
      const wing = data.wings[r.mod];
      const isSolved = r.status === 'Resolved';
      const meta: string[] = [
        `Wing: ${wing?.n || r.mod}`,
        `Location: ${r.loc} (${campusOf(r.loc)})`,
        `Coordinators: ${teamNames}`,
        `Reporter: ${r.anon ? 'Anonymous' : r.by}`,
      ];
      if (r.isSpam) meta.push(`Flagged as Spam${r.spamReason ? `: ${r.spamReason}` : ''}`);
      out.push({
        uid: `rep_${r.id}`,
        kind: 'report',
        id: r.id,
        title: `${r.type} · ${r.loc}`,
        subtitle: `${wing?.n || r.mod} · Case ${r.id}`,
        description: r.text,
        statusLabel: isSolved ? 'Solved' : r.status,
        isSolved,
        isInProgress: !isSolved && !r.isSpam,
        timestamp: lastEventTs,
        icon: TYPE_ICONS[r.type] || wing?.ic || '📋',
        accentColor: isSolved ? COLORS.green : r.p === 'High' ? COLORS.red : COLORS.primary,
        metaLines: meta,
        reportRef: r,
      });
    }

    for (const s of data.sos || []) {
      const isHandled = s.status === 'Handled';
      out.push({
        uid: `sos_${s.id}`,
        kind: 'sos',
        id: s.id,
        title: `SOS Emergency Alert · ${s.name}`,
        subtitle: `Alert ${s.id} · ${isHandled ? 'Handled' : 'Active'}`,
        description: `Sent to ${(s.to || []).join(', ') || 'Campus Security'} at (${s.lat.toFixed(4)}, ${s.lng.toFixed(4)})`,
        statusLabel: s.status,
        isSolved: isHandled,
        isInProgress: !isHandled,
        timestamp: s.upd || s.time,
        icon: '🚨',
        accentColor: isHandled ? COLORS.green : COLORS.red,
        metaLines: [
          `Triggered: ${formatTime(s.time)}`,
          `Updated: ${formatTime(s.upd || s.time)}`,
          `Student ID: ${s.sid}`,
        ],
        sosCoords: { lat: s.lat, lng: s.lng },
      });
    }

    for (const ride of data.ridePools || []) {
      if (
        viewerRole === 'student' &&
        stu &&
        ride.studentSid !== stu.sid &&
        !(ride.passengers || []).some((p) => p.sid === stu.sid)
      ) {
        continue;
      }
      const isDone = ride.status === 'Completed';
      out.push({
        uid: `ride_${ride.id}`,
        kind: 'ride',
        id: ride.id,
        title: `${ride.mode} Pool: ${ride.fromLoc} → ${ride.toLoc}`,
        subtitle: `Host: ${ride.driverName} · ${ride.departureTime}`,
        description: `${ride.seatsTotal - ride.seatsLeft}/${ride.seatsTotal} seats filled${
          ride.vehicleInfo ? ` · ${ride.vehicleInfo}` : ''
        }`,
        statusLabel: ride.status,
        isSolved: isDone,
        isInProgress: !isDone,
        timestamp: ride.createdAt,
        icon: ride.mode === 'Bike' ? '🛵' : '🚗',
        accentColor: isDone ? COLORS.green : '#0284c7',
        metaLines: [
          `Co-riders: ${(ride.passengers || []).map((p) => p.name).join(', ') || 'None'}`,
        ],
      });
    }

    for (const doc of data.questionPapers || []) {
      if (viewerRole === 'coordinator' && staffId && doc.uploaderSid !== staffId && doc.downloads === 0) {
        continue;
      }
      out.push({
        uid: `lib_${doc.id}`,
        kind: 'smartlib',
        id: doc.id,
        title: `SmartLib: ${doc.subjectCode} · ${doc.title}`,
        subtitle: `${doc.docType || 'Material'} · ${doc.department} ${doc.semester}`,
        description: `Uploaded by ${doc.uploadedBy} · ${doc.downloads} downloads`,
        statusLabel: 'Available',
        isSolved: false,
        isInProgress: false,
        timestamp: doc.createdAt,
        icon: '📚',
        accentColor: '#0f766e',
        metaLines: [
          `File: ${doc.fileName || doc.subjectCode}`,
          ...(doc.summaryTopics ? [`Topics: ${doc.summaryTopics}`] : []),
        ],
      });
    }

    return out.sort((a, b) => b.timestamp - a.timestamp);
  }, [data.questionPapers, data.reports, data.ridePools, data.sos, data.staff, data.user, data.wings, staffId, viewerRole]);

  const counts = useMemo(
    () => ({
      all: events.length,
      inprogress: events.filter((e) => e.isInProgress).length,
      solved: events.filter((e) => e.isSolved).length,
      report: events.filter((e) => e.kind === 'report').length,
      sos: events.filter((e) => e.kind === 'sos').length,
      ride: events.filter((e) => e.kind === 'ride').length,
      smartlib: events.filter((e) => e.kind === 'smartlib').length,
    }),
    [events]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (filter === 'inprogress' && !ev.isInProgress) return false;
      if (filter === 'solved' && !ev.isSolved) return false;
      if (['report', 'sos', 'ride', 'smartlib'].includes(filter) && ev.kind !== filter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.subtitle.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.id.toLowerCase().includes(q) ||
        ev.statusLabel.toLowerCase().includes(q) ||
        ev.metaLines.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [events, filter, search]);

  const grouped = useMemo(() => {
    const buckets: Record<'Today' | 'Yesterday' | 'This Week' | 'Earlier', HistoryEvent[]> = {
      Today: [],
      Yesterday: [],
      'This Week': [],
      Earlier: [],
    };
    for (const item of filtered) {
      buckets[getDateBucketLabel(item.timestamp)].push(item);
    }
    return (['Today', 'Yesterday', 'This Week', 'Earlier'] as const)
      .filter((label) => buckets[label].length > 0)
      .map((label) => ({ label, items: buckets[label] }));
  }, [filtered]);

  const toggleExpand = (uid: string) => {
    setExpandedIds((prev) => ({ ...prev, [uid]: !prev[uid] }));
  };

  return (
    <View>
      <Card style={styles.heroCard}>
        <Text style={styles.eyebrow}>CHRONOLOGICAL ACTIVITY TIMELINE</Text>
        <Text style={styles.title}>🕒 Full History</Text>
        <Text style={styles.sub}>
          Browse every reported issue, progress update, solved case, SOS alert, carpool trip, and SmartLib entry sorted by time.
        </Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryPill}>
            <Text style={styles.summaryNum}>{counts.all}</Text>
            <Text style={styles.summaryLbl}>Total</Text>
          </View>
          <View style={[styles.summaryPill, { backgroundColor: '#fef3c7' }]}>
            <Text style={[styles.summaryNum, { color: '#b45309' }]}>{counts.inprogress}</Text>
            <Text style={styles.summaryLbl}>In Progress</Text>
          </View>
          <View style={[styles.summaryPill, { backgroundColor: '#dcfce7' }]}>
            <Text style={[styles.summaryNum, { color: '#047857' }]}>{counts.solved}</Text>
            <Text style={styles.summaryLbl}>Solved</Text>
          </View>
        </View>

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search history by case ID, block, issue, or coordinator..."
          placeholderTextColor={COLORS.muted}
          style={styles.searchInput}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {(
            [
              ['all', `All (${counts.all})`],
              ['inprogress', `In Progress (${counts.inprogress})`],
              ['solved', `Solved (${counts.solved})`],
              ['report', `Reports (${counts.report})`],
              ['sos', `SOS (${counts.sos})`],
              ['ride', `Carpool (${counts.ride})`],
              ['smartlib', `SmartLib (${counts.smartlib})`],
            ] as const
          ).map(([k, lbl]) => {
            const active = filter === k;
            return (
              <TouchableOpacity
                key={k}
                onPress={() => setFilter(k)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{lbl}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </Card>

      {grouped.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 30 }}>
          <Text style={{ fontSize: 32, marginBottom: 8 }}>🕒</Text>
          <Text style={styles.emptyTitle}>No history items match this filter</Text>
          <Text style={styles.sub}>Try selecting "All" or clearing the search box above.</Text>
        </Card>
      ) : (
        grouped.map((group) => (
          <View key={group.label} style={{ marginBottom: 14 }}>
            <View style={styles.bucketHeader}>
              <Text style={styles.bucketTitle}>{group.label}</Text>
              <Text style={styles.bucketCount}>{group.items.length} item(s)</Text>
            </View>

            {group.items.map((item) => {
              const expanded = Boolean(expandedIds[item.uid]);
              const r = item.reportRef;
              return (
                <Card
                  key={item.uid}
                  style={[styles.itemCard, { borderLeftWidth: 4, borderLeftColor: item.accentColor }]}
                >
                  <TouchableOpacity activeOpacity={0.85} onPress={() => toggleExpand(item.uid)}>
                    <View style={styles.itemTop}>
                      <View style={styles.iconCircle}>
                        <Text style={{ fontSize: 18 }}>{item.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle} numberOfLines={expanded ? undefined : 1}>
                          {item.title}
                        </Text>
                        <Text style={styles.itemSub} numberOfLines={1}>
                          {formatClockTime(item.timestamp)} · {item.subtitle}
                        </Text>
                      </View>
                      <Tag
                        label={item.statusLabel}
                        tone={item.isSolved ? 'Low' : item.isInProgress ? 'Medium' : 'default'}
                      />
                    </View>
                    <Text style={styles.itemDesc} numberOfLines={expanded ? undefined : 2}>
                      {item.description}
                    </Text>
                    <Text style={styles.expandHint}>
                      {expanded ? 'Hide details ▲' : 'Tap to view timeline & full details ▼'}
                    </Text>
                  </TouchableOpacity>

                  {expanded ? (
                    <View style={styles.detailsBox}>
                      {item.metaLines.map((line, i) => (
                        <Text key={i} style={styles.metaLine}>
                          • {line}
                        </Text>
                      ))}

                      {r?.photo ? (
                        <View style={{ alignSelf: 'flex-start', marginTop: 8 }}>
                          <AppButton title="🖼️ View Attached Photo" small variant="ghost" onPress={() => setPreviewPhoto(r.photo)} />
                        </View>
                      ) : null}

                      {item.sosCoords ? (
                        <View style={{ alignSelf: 'flex-start', marginTop: 8 }}>
                          <AppButton
                            title="📍 Open Recorded Map Location"
                            small
                            variant="ghost"
                            onPress={() => openMapsLocation(item.sosCoords!.lat, item.sosCoords!.lng)}
                          />
                        </View>
                      ) : null}

                      {r && (r.log || []).length > 0 ? (
                        <View style={styles.timelineWrap}>
                          <Text style={styles.timelineHeading}>Progress &amp; Resolution Timeline</Text>
                          {r.log.map((entry, idx) => (
                            <View key={idx} style={styles.timelineRow}>
                              <View
                                style={[
                                  styles.timelineDot,
                                  { backgroundColor: entry.st === 'Resolved' ? COLORS.green : COLORS.primary },
                                ]}
                              />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.timelineMeta}>
                                  {entry.st} · {staffName(entry.by)} · {formatTime(entry.time)}
                                </Text>
                                <Text style={styles.timelineText}>{entry.t}</Text>
                              </View>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {r && (r.chat || []).length > 0 ? (
                        <View style={styles.timelineWrap}>
                          <Text style={styles.timelineHeading}>Messages ({r.chat.length})</Text>
                          {r.chat.slice(-4).map((msg, mi) => (
                            <Text key={mi} style={styles.metaLine}>
                              <Text style={{ fontFamily: FONTS.sansBold }}>{msg.senderName || msg.f}:</Text> {msg.t}
                            </Text>
                          ))}
                          {r.anon && viewerRole !== 'admin' ? (
                            <View style={{ alignSelf: 'flex-start', marginTop: 6 }}>
                              <AppButton
                                title="💬 Open Saved Chat (Read-Only)"
                                small
                                variant="ghost"
                                onPress={() => setChatReportId(r.id)}
                              />
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>
        ))
      )}

      {viewerRole !== 'admin' ? (
        <AnonymousChatModal
          visible={Boolean(chatReportId)}
          report={(data.reports || []).find((x) => x.id === chatReportId) || null}
          viewerRole={viewerRole === 'coordinator' ? 'coordinator' : 'student'}
          readOnly
          onClose={() => setChatReportId(null)}
        />
      ) : null}
    </View>
  );
};

export const StudentHistoryScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => (
  <View>
    <StudentHeader
      title="History"
      subtitle="ACTIVITY TIMELINE"
      onOpenMenu={onOpenMenu}
      onToggleNotif={onToggleNotif}
    />
    <ActivityHistoryView viewerRole="student" />
  </View>
);

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  heroCard: { marginBottom: 12 },
  eyebrow: { fontFamily: FONTS.sansBold, fontSize: 10.5, letterSpacing: 1, color: COLORS.primary },
  title: { fontFamily: FONTS.sansBold, fontSize: 19, color: COLORS.ink, marginTop: 2 },
  sub: { fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted, marginTop: 3, lineHeight: 18 },
  summaryRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 10 },
  summaryPill: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#eef2ff',
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  summaryNum: { fontFamily: FONTS.sansBold, fontSize: 17, color: COLORS.primary },
  summaryLbl: { fontFamily: FONTS.sansSemiBold, fontSize: 11, color: COLORS.inkDark },
  searchInput: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#dfe4f2',
    backgroundColor: '#fafbff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    marginBottom: 10,
  },
  chipsRow: { flexDirection: 'row', gap: 7, paddingBottom: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#dfe4f2',
    backgroundColor: '#ffffff',
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipTxt: { fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.inkDark },
  chipTxtActive: { color: '#ffffff' },
  emptyTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink, marginBottom: 4 },
  bucketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginBottom: 8,
    marginTop: 4,
  },
  bucketTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink },
  bucketCount: { fontFamily: FONTS.sansSemiBold, fontSize: 11.5, color: COLORS.muted },
  itemCard: { marginBottom: 9, padding: 13 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink },
  itemSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 1 },
  itemDesc: { fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.inkDark, marginTop: 8, lineHeight: 18 },
  expandHint: { fontFamily: FONTS.sansSemiBold, fontSize: 11, color: COLORS.primary, marginTop: 6 },
  detailsBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#edf1f7',
  },
  metaLine: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.muted, lineHeight: 18 },
  timelineWrap: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timelineHeading: { fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.ink, marginBottom: 6 },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  timelineDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  timelineMeta: { fontFamily: FONTS.sansBold, fontSize: 11.5, color: COLORS.inkDark },
  timelineText: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.muted, marginTop: 1 },
});
