import React, { useRef, useState } from 'react';
import { Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS, ThemePalette, WING_COLORS } from '../../constants/theme';
import {
  COLLEGE_NAME,
  TYPE_ICONS,
  campusOf,
  formatPhone,
  formatTime,
} from '../../constants/campusData';
import { CoordPane, Report, StaffMember } from '../../types';
import { useApp } from '../../context/AppContext';
import { dialNumber, openMapsLocation, openWhatsApp } from '../../native/CampusNative';
import { AppButton, Avatar, Card, SectionLabel, Tag, useAutoScrollFocusedInput, useKeyboardHeight } from '../../components/UI';
import { NotificationsModal } from '../../components/StudentChrome';
import { SmartLibManagerPanel } from '../../components/SmartLibManagerPanel';
import { ActivityHistoryView } from '../../components/ActivityHistoryView';
import { SettingsContentPanel } from '../../components/SettingsScreen';
import { AdminDashboardScreen } from './AdminDashboardScreen';

export const CoordinatorDashboardScreen: React.FC = () => {
  const {
    data,
    staffId,
    coordPane,
    setCoordPane,
    logout,
    setPreviewPhoto,
    acknowledgeReport,
    updateReportProgress,
    escalateReport,
    markReportSpam,
    sendReportChat,
    resolveSos,
    refreshBootstrap,
    showToast,
    themeColors,
    toggleCoordinatorLeave,
  } = useApp();

  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();
  const scrollRef = useRef<any>(null);
  const scrollYRef = useRef(0);
  const scrollFocusedIntoView = useAutoScrollFocusedInput(scrollRef, scrollYRef, kbHeight);
  const styles = React.useMemo(() => makeStyles(themeColors), [themeColors]);
  const [refreshing, setRefreshing] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const me: StaffMember =
    data.staff.find((s) => s.id === staffId) ||
    (data.user as StaffMember) || {
      id: 'H1',
      n: 'Coordinator',
      r: 'Campus Coordinator',
      m: 'green',
      ph: '9848011111',
      cid: 'SEC01',
      sos: false,
    };

  const [menuOpen, setMenuOpen] = useState(false);
  const [tempAdminView, setTempAdminView] = useState(false);
  const [leaveDays, setLeaveDays] = useState(1);
  const [leaveReasonDraft, setLeaveReasonDraft] = useState('');
  const [kfilter, setKfilter] = useState<'all' | 'open' | 'high' | 'review' | 'esc' | 'solved'>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [anonDrafts, setAnonDrafts] = useState<Record<string, string>>({});

  const activeDelegation =
    data.adminDelegation &&
    data.adminDelegation.active &&
    (!data.adminDelegation.expiresAt || data.adminDelegation.expiresAt > Date.now())
      ? data.adminDelegation
      : null;
  const isDelegatedTempAdmin = Boolean(activeDelegation && activeDelegation.staffId === me.id);

  if (tempAdminView && isDelegatedTempAdmin) {
    return <AdminDashboardScreen onExitTempAdmin={() => setTempAdminView(false)} />;
  }

  const mine = data.reports.filter((r) => (r.assignedIds?.includes(me.id) || r.to === me.id) && !r.isSpam);
  const unreadNotifs = (data.notifications || []).filter((n) => n.unread).length;
  const open = mine
    .filter((r) => r.status !== 'Resolved')
    .sort(
      (a, b) =>
        (b.escalated ? 1 : 0) - (a.escalated ? 1 : 0) ||
        (a.p === 'High' ? 0 : 1) - (b.p === 'High' ? 0 : 1) ||
        b.time - a.time
    );
  const done = mine.filter((r) => r.status === 'Resolved');
  const escList = mine.filter((r) => r.escalated && r.status !== 'Resolved');
  const inRev = mine.filter((r) => r.status === 'In review');
  const hi = open.filter((r) => r.p === 'High');
  const actSos = data.sos.filter((s) => s.status === 'Active').length;

  const navItems: Array<{ key: CoordPane; icon: string; label: string; badge?: number }> = [
    { key: 'inbox', icon: '📥', label: 'All Cases', badge: mine.length },
    { key: 'history', icon: '🕒', label: 'Full History', badge: mine.length + data.sos.length },
    { key: 'escalated', icon: '⚠️', label: 'Escalated Tasks', badge: escList.length },
    { key: 'done', icon: '✅', label: 'Solved Cases', badge: done.length },
    ...(me.sos ? [{ key: 'alerts' as CoordPane, icon: '🚨', label: 'SOS Alerts', badge: actSos }] : []),
    { key: 'smartlib', icon: '📚', label: 'SmartLib Materials', badge: (data.questionPapers || []).length },
    { key: 'me', icon: '🪪', label: 'Coordinator Profile' },
    { key: 'settings', icon: '⚙️', label: 'Settings' },
  ];

  const renderCaseCard = (r: Report) => {
    const borderLeftColor = r.escalated ? COLORS.red : (WING_COLORS[r.mod]?.[1] || COLORS.primary);
    return (
      <Card key={r.id} style={{ borderLeftWidth: 4, borderLeftColor }}>
        <View style={styles.rowBetween}>
          <Text style={styles.caseTitle}>
            {TYPE_ICONS[r.type] || ''} {r.type} · {r.loc}{' '}
            <Text style={{ fontFamily: FONTS.sans, color: COLORS.muted }}>({campusOf(r.loc)})</Text>
          </Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          {r.escalated ? <Tag label="⚠️ Escalated" tone="Escalated" /> : null}
          <Tag label={r.p} tone={r.p} />
          <Tag label={r.status} tone={r.status === 'Resolved' ? 'Low' : 'default'} />
        </View>
        <Text style={[styles.muted, { marginTop: 6 }]}>
          {r.id} · {data.wings[r.mod]?.n || r.mod} · {formatTime(r.time)}
        </Text>
        {(r.assignedIds?.length || 0) > 1 ? (
          <Text style={[styles.muted, { color: COLORS.primary, marginTop: 2 }]}>
            Co-assigned team: {r.assignedIds!.map((id) => data.staff.find((s) => s.id === id)?.n || id).join(', ')}
          </Text>
        ) : null}
        <Text style={styles.caseBody}>{r.text}</Text>

        {r.photo ? (
          <View style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
            <AppButton title="🖼️ View Attached Photo" small variant="ghost" onPress={() => setPreviewPhoto(r.photo)} />
          </View>
        ) : null}

        <SectionLabel text="Reporter Details" style={{ marginTop: 6, marginBottom: 6 }} />
        <View style={styles.repBox}>
          {r.anon ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={styles.anonIcon}>
                <Text style={{ fontSize: 20 }}>🕶️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink }}>Anonymous Reporter</Text>
                <Text style={styles.muted}>Identity protected. Use anonymous message box below.</Text>
              </View>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar name={r.by} size="sm" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink }}>{r.by}</Text>
                  <Text style={styles.muted}>
                    College ID: <Text style={{ fontFamily: FONTS.sansBold }}>{r.sid}</Text> · Mobile:{' '}
                    <Text style={{ fontFamily: FONTS.sansBold }}>{formatPhone(r.mobile)}</Text>
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <AppButton title="📞 Call" small onPress={() => dialNumber(r.mobile)} />
                <AppButton
                  title="💬 WhatsApp"
                  small
                  variant="ghost"
                  onPress={() =>
                    openWhatsApp(
                      r.mobile,
                      `Hi ${r.by}, this is ${me.n} (${me.r}) at ${COLLEGE_NAME} regarding your report ${r.id} (${r.type} at ${r.loc}).`
                    )
                  }
                />
              </View>
            </View>
          )}
        </View>

        {(r.log || []).map((x, li) => {
          const res = x.st === 'Resolved';
          return (
            <View key={li} style={[styles.ans, !res && styles.ansProg]}>
              <Text style={styles.ansHead}>
                {res ? '✅ Resolved' : '💬 Progress Update'} ·{' '}
                <Text style={{ fontFamily: FONTS.sans, color: COLORS.muted }}>{formatTime(x.time)}</Text>
              </Text>
              <Text style={styles.ansTxt}>{x.t}</Text>
            </View>
          );
        })}

        {r.status !== 'Resolved' ? (
          <View style={styles.actionDivider}>
            {r.status === 'Received' ? (
              <View style={styles.quickAckBox}>
                <Text style={{ flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.ink }}>
                  <Text style={{ fontFamily: FONTS.sansBold }}>New case assigned</Text> · Send quick acknowledgment to student
                </Text>
                <AppButton title="👍 Okay" small onPress={() => acknowledgeReport(r.id)} />
              </View>
            ) : null}

            <Text style={styles.actionLbl}>Coordinator Action — Progress Note / Resolution Answer</Text>
            <TextInput
              style={styles.textarea}
              multiline
              numberOfLines={2}
              value={noteDrafts[r.id] || ''}
              onChangeText={(v) => setNoteDrafts((p) => ({ ...p, [r.id]: v }))}
              placeholder="Write action taken or progress update for the student..."
              placeholderTextColor="#9ca3af"
              textAlignVertical="top"
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <AppButton
                title="💬 Update Progress (In Review)"
                small
                variant="ghost"
                onPress={async () => {
                  const ok = await updateReportProgress(r.id, noteDrafts[r.id] || '', false);
                  if (ok) setNoteDrafts((p) => ({ ...p, [r.id]: '' }));
                }}
              />
              <AppButton
                title="✓ Mark Issue Resolved"
                small
                variant="ok"
                onPress={async () => {
                  const ok = await updateReportProgress(r.id, noteDrafts[r.id] || '', true);
                  if (ok) setNoteDrafts((p) => ({ ...p, [r.id]: '' }));
                }}
              />
              {!r.escalated ? (
                <AppButton
                  title="⚠️ Escalate Serious Incident"
                  small
                  variant="red"
                  onPress={() => escalateReport(r.id)}
                />
              ) : (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: COLORS.muted, alignSelf: 'center' }}>
                  Escalated to Admin &amp; Security
                </Text>
              )}
              <AppButton
                title="🚫 Mark Spam"
                small
                variant="ghost"
                onPress={() => markReportSpam(r.id, true, 'Flagged as spam by Coordinator')}
              />
            </View>
          </View>
        ) : null}

        {r.anon ? (
          <View style={{ marginTop: 10 }}>
            {(r.chat || []).map((c, ci) => (
              <View key={ci} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 3 }}>
                <Tag label={c.f} />
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: COLORS.ink, flex: 1 }}>{c.t}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' }}>
              <TextInput
                style={styles.chatInput}
                value={anonDrafts[r.id] || ''}
                onChangeText={(v) => setAnonDrafts((p) => ({ ...p, [r.id]: v }))}
                placeholder="Send anonymous follow-up question to student..."
                placeholderTextColor="#9ca3af"
              />
              <AppButton
                title="Send"
                small
                onPress={async () => {
                  const msg = (anonDrafts[r.id] || '').trim();
                  if (!msg) return;
                  await sendReportChat(r.id, msg);
                  setAnonDrafts((p) => ({ ...p, [r.id]: '' }));
                }}
              />
            </View>
          </View>
        ) : null}
      </Card>
    );
  };

  const allSorted = [...mine].sort(
    (a, b) =>
      (a.status === 'Resolved' ? 1 : 0) - (b.status === 'Resolved' ? 1 : 0) ||
      (b.escalated ? 1 : 0) - (a.escalated ? 1 : 0) ||
      (a.p === 'High' ? 0 : 1) - (b.p === 'High' ? 0 : 1) ||
      b.time - a.time
  );

  const filteredOpen = allSorted.filter(
    (r) =>
      kfilter === 'all' ||
      (kfilter === 'open' && r.status !== 'Resolved') ||
      (kfilter === 'high' && r.p === 'High' && r.status !== 'Resolved') ||
      (kfilter === 'review' && r.status === 'In review') ||
      (kfilter === 'esc' && r.escalated && r.status !== 'Resolved') ||
      (kfilter === 'solved' && r.status === 'Resolved')
  );

  const initial = me.n.replace(/^(Dr\.|Mr\.|Ms\.|Miss|Prof\.|Capt\.|Nurse)\s+/, '')[0] || 'C';

  const activePaneLabel = navItems.find((i) => i.key === coordPane)?.label || 'Assigned Cases';

  const handleRefresh = async () => {
    setRefreshing(true);
    const ok = await refreshBootstrap();
    setRefreshing(false);
    showToast(ok ? 'Synced latest reports' : 'Offline — showing saved cases');
  };

  return (
    <View style={{ flex: 1, backgroundColor: themeColors.bg }}>
      <ScrollView
        ref={scrollRef}
        scrollEventThrottle={16}
        onScroll={(e) => {
          scrollYRef.current = e.nativeEvent.contentOffset.y;
        }}
        onTouchEnd={() => {
          if (kbHeight > 0) setTimeout(scrollFocusedIntoView, 140);
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[themeColors.primary]} />}
        contentContainerStyle={{
          padding: 14,
          paddingTop: Math.max(14, insets.top + 8),
          paddingBottom: Math.max(36, insets.bottom + 24) + kbHeight,
        }}
      >
        <View style={styles.topHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <TouchableOpacity onPress={() => setMenuOpen(true)} style={styles.iconBtn} accessibilityLabel="Navigation Menu">
              <Text style={styles.iconBtnTxt}>☰</Text>
            </TouchableOpacity>
            <Avatar name={initial} size="sm" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.coordTitle} numberOfLines={1}>{me.n}</Text>
              <Text style={styles.muted} numberOfLines={1}>
                {activePaneLabel} · ID {me.cid}{me.onLeave ? ' · 🏖️ On Leave' : ''}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={() => setNotifOpen(true)} style={styles.iconBtn} accessibilityLabel="Notifications">
              <Text style={styles.iconBtnTxt}>🔔</Text>
              {unreadNotifs > 0 ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeTxt}>{unreadNotifs > 9 ? '9+' : unreadNotifs}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <AppButton title="Log Out" small variant="ghost" onPress={logout} />
          </View>
        </View>

        {isDelegatedTempAdmin ? (
          <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.primary, backgroundColor: '#eef2ff' }}>
            <View style={[styles.rowBetween, { gap: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink }}>
                  🛡️ 1-Day Acting Temporary Admin Assigned
                </Text>
                <Text style={styles.muted}>
                  Admin delegated read-only &amp; .CSV export access until{' '}
                  {new Date(activeDelegation!.expiresAt).toLocaleString()}.
                </Text>
              </View>
              <AppButton title="Open Admin View" small onPress={() => setTempAdminView(true)} />
            </View>
          </Card>
        ) : null}

        {coordPane === 'done' ? (
          done.length ? (
            done.map(renderCaseCard)
          ) : (
            <Card>
              <Text style={styles.muted}>No resolved cases yet.</Text>
            </Card>
          )
        ) : coordPane === 'escalated' ? (
          escList.length ? (
            escList.map(renderCaseCard)
          ) : (
            <Card>
              <Text style={styles.muted}>No escalated incidents pending.</Text>
            </Card>
          )
        ) : coordPane === 'alerts' ? (
          <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.red, backgroundColor: '#fffbfb' }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.ink, marginBottom: 8 }}>
              🚨 Active SOS Alerts
            </Text>
            {data.sos.length === 0 ? (
              <Text style={styles.muted}>No active SOS alerts at this moment.</Text>
            ) : (
              data.sos.map((s) => (
                <View key={s.id} style={styles.sosRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink }}>
                      {s.name} ({s.sid}) · {formatPhone(s.mobile)}
                    </Text>
                    <Text style={styles.muted}>{formatTime(s.time)}</Text>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 }}>
                      <TouchableOpacity onPress={() => openMapsLocation(s.lat, s.lng)}>
                        <Text style={{ color: COLORS.primary, fontFamily: FONTS.sansBold, fontSize: 12.5 }}>
                          Open Live Location ↗
                        </Text>
                      </TouchableOpacity>
                      <Tag label={s.status} tone={s.status === 'Active' ? 'High' : 'Low'} />
                    </View>
                  </View>
                  {s.status === 'Active' ? (
                    <AppButton title="Mark Handled" small onPress={() => resolveSos(s.id)} />
                  ) : null}
                </View>
              ))
            )}
          </Card>
        ) : coordPane === 'history' ? (
          <ActivityHistoryView viewerRole="coordinator" />
        ) : coordPane === 'settings' ? (
          <SettingsContentPanel
            onOpenHistory={() => setCoordPane('history')}
            onOpenProfile={() => setCoordPane('me')}
          />
        ) : coordPane === 'smartlib' ? (
          <SmartLibManagerPanel />
        ) : coordPane === 'me' ? (
          <View>
            <Card>
              <Text style={styles.eb}>COORDINATOR PROFILE</Text>
              <Text style={styles.coordTitle}>{me.n}</Text>
              <Text style={[styles.muted, { marginBottom: 12 }]}>
                {me.r} · {data.wings[me.m]?.n || me.m} · {COLLEGE_NAME}
              </Text>
              {[
                ['Coordinator ID', me.cid],
                ['College Code', data.college.code],
                ['Registered Mobile', formatPhone(me.ph)],
                ['Total Assigned Cases', String(mine.length)],
              ].map(([k, v], i, arr) => (
                <View key={k} style={[styles.profRow, i === arr.length - 1 && { borderBottomWidth: 0 }]}>
                  <Text style={styles.muted}>{k}</Text>
                  <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.ink }}>{v}</Text>
                </View>
              ))}
            </Card>

            <Card style={{ borderLeftWidth: 5, borderLeftColor: me.onLeave ? COLORS.amber : COLORS.green }}>
              <View style={[styles.rowBetween, { marginBottom: 6 }]}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink }}>
                  🏖️ Absent / Leave Status
                </Text>
                <Tag
                  label={me.onLeave ? 'Absent (On Leave)' : 'Active'}
                  tone={me.onLeave ? 'Medium' : 'Low'}
                />
              </View>
              <Text style={[styles.muted, { marginBottom: 8 }]}>
                {me.onLeave
                  ? `You are on leave${me.leaveUntil ? ` until ${new Date(me.leaveUntil).toLocaleDateString()}` : ''}. New cases skip you automatically and revert once the days end.`
                  : me.leaveApproved
                    ? 'Admin has verified your leave letter. You may toggle Absent mode for approved days below.'
                    : 'To prevent fake absences, Admin must first verify your leave letter under Teams & Rules before Absent mode can be turned on.'}
              </Text>
              {!me.onLeave ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    {[1, 2, 3, 5, 7].map((d) => (
                      <TouchableOpacity
                        key={d}
                        onPress={() => setLeaveDays(d)}
                        style={[styles.chip, leaveDays === d && styles.chipOn]}
                      >
                        <Text style={[styles.chipTxt, leaveDays === d && { color: '#fff' }]}>
                          {d} Day{d > 1 ? 's' : ''}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    style={[styles.chip, { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10, color: COLORS.ink }]}
                    value={leaveReasonDraft}
                    onChangeText={setLeaveReasonDraft}
                    placeholder="Reason / leave letter note (optional)"
                    placeholderTextColor="#9ca3af"
                  />
                  <AppButton
                    title={`🏖️ Enable Absent Mode (${leaveDays}d)`}
                    small
                    onPress={() => toggleCoordinatorLeave(true, leaveDays, leaveReasonDraft)}
                  />
                </>
              ) : (
                <AppButton
                  title="✓ I Am Back — Disable Absent Mode"
                  small
                  variant="ok"
                  onPress={() => toggleCoordinatorLeave(false)}
                />
              )}
            </Card>
          </View>
        ) : (
          <>
            {me.onLeave ? (
              <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.amber, backgroundColor: '#fffbeb' }}>
                <View style={[styles.rowBetween, { gap: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink }}>
                      🏖️ Absent Mode Active
                    </Text>
                    <Text style={styles.muted}>
                      New reports skip you until{' '}
                      {me.leaveUntil ? new Date(me.leaveUntil).toLocaleDateString() : 'your return'}.
                    </Text>
                  </View>
                  <AppButton title="Return Active" small onPress={() => toggleCoordinatorLeave(false)} />
                </View>
              </Card>
            ) : null}
            <View style={styles.kpiGrid}>
              {[
                ['Assigned Open', open.length, COLORS.inkDark],
                ['High Priority', hi.length, COLORS.red],
                ['In Review', inRev.length, COLORS.amber],
                ['Resolved', done.length, COLORS.green],
              ].map(([lbl, val, col]) => (
                <Card key={String(lbl)} style={styles.kpiCard}>
                  <Text style={[styles.kpiVal, { color: String(col) }]}>{val}</Text>
                  <Text style={styles.muted}>{lbl}</Text>
                </Card>
              ))}
            </View>

            <View style={styles.chips}>
              {(
                [
                  ['all', `All (${mine.length})`],
                  ['open', `Open (${open.length})`],
                  ['review', `In Review (${inRev.length})`],
                  ['solved', `Solved (${done.length})`],
                  ['high', `High (${hi.length})`],
                  ['esc', `Escalated (${escList.length})`],
                ] as const
              ).map(([k, lbl]) => (
                <TouchableOpacity
                  key={k}
                  onPress={() => setKfilter(k)}
                  style={[styles.chip, kfilter === k && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, kfilter === k && { color: '#fff' }]}>{lbl}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {filteredOpen.length === 0 ? (
              <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
                <Text style={styles.muted}>No matching cases in this queue.</Text>
              </Card>
            ) : (
              filteredOpen.map(renderCaseCard)
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.drawerBg}>
          <View
            style={[
              styles.drawerPanel,
              {
                paddingTop: Math.max(20, insets.top + 12),
                paddingBottom: Math.max(16, insets.bottom + 8),
              },
            ]}
          >
            <View style={styles.drawerTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Avatar name={initial} size="sm" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.drawerName} numberOfLines={1}>{me.n}</Text>
                  <Text style={styles.drawerRole} numberOfLines={1}>{me.r}</Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setMenuOpen(false)} style={[styles.iconBtn, { width: 34, height: 34 }]}>
                <Text style={{ fontSize: 15, color: COLORS.ink }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.drawerCollege}>
              {data.college.name} · ID {me.cid}
            </Text>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              {navItems.map((item) => {
                const active = coordPane === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.drawerLink, active && styles.drawerLinkActive]}
                    onPress={() => {
                      setCoordPane(item.key);
                      setMenuOpen(false);
                    }}
                  >
                    <Text style={{ fontSize: 17 }}>{item.icon}</Text>
                    <Text style={[styles.drawerLinkTxt, active && { color: COLORS.primary }]} numberOfLines={1}>
                      {item.label}
                    </Text>
                    {item.badge ? (
                      <View style={styles.drawerBadge}>
                        <Text style={styles.drawerBadgeTxt}>{item.badge}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.drawerFoot}>
              <TouchableOpacity
                style={styles.drawerLink}
                onPress={() => {
                  setMenuOpen(false);
                  logout();
                }}
              >
                <Text style={{ fontSize: 17 }}>🚪</Text>
                <Text style={[styles.drawerLinkTxt, { color: COLORS.red }]}>Log Out</Text>
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setMenuOpen(false)} />
        </View>
      </Modal>

      <NotificationsModal visible={notifOpen} onClose={() => setNotifOpen(false)} />
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  coordTitle: {
    fontFamily: FONTS.display,
    fontSize: 22,
    color: COLORS.ink,
  },
  muted: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: COLORS.muted,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 6,
  },
  kpiCard: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 16,
    marginBottom: 2,
  },
  kpiVal: {
    fontFamily: FONTS.display,
    fontSize: 32,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 10,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipOn: {
    backgroundColor: COLORS.inkDark,
    borderColor: COLORS.inkDark,
  },
  chipTxt: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  caseTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 14.5,
    color: COLORS.ink,
    flex: 1,
  },
  caseBody: {
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: COLORS.ink,
    marginVertical: 8,
    lineHeight: 20,
  },
  repBox: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    padding: 11,
    marginBottom: 8,
  },
  anonIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ans: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 10,
    marginVertical: 4,
  },
  ansProg: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.lineAlt,
  },
  ansHead: {
    fontFamily: FONTS.sansBold,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  ansTxt: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    marginTop: 3,
  },
  actionDivider: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f1ed',
  },
  quickAckBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceMuted,
    padding: 10,
    borderRadius: 12,
    marginBottom: 10,
  },
  actionLbl: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.ink,
    marginBottom: 6,
  },
  textarea: {
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 12,
    padding: 10,
    minHeight: 68,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    backgroundColor: '#ffffff',
    marginBottom: 10,
  },
  chatInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.ink,
    backgroundColor: '#ffffff',
  },
  sosRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f0',
  },
  eb: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: '#9ca3af',
    marginBottom: 6,
  },
  profRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f0',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e9f2',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnTxt: {
    fontSize: 17,
    color: COLORS.ink,
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#ef4444',
    borderRadius: 99,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeTxt: {
    color: '#ffffff',
    fontFamily: FONTS.sansBold,
    fontSize: 10,
  },
  drawerBg: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15,23,42,0.45)',
  },
  drawerPanel: {
    width: 292,
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    elevation: 16,
  },
  drawerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  drawerName: {
    fontFamily: FONTS.sansBold,
    fontSize: 15,
    color: COLORS.ink,
  },
  drawerRole: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: COLORS.muted,
  },
  drawerCollege: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: COLORS.muted,
    paddingBottom: 10,
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lineAlt,
  },
  drawerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 2,
  },
  drawerLinkActive: {
    backgroundColor: '#f5f5ff',
  },
  drawerLinkTxt: {
    flex: 1,
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  drawerBadge: {
    backgroundColor: '#fb4265',
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  drawerBadgeTxt: {
    color: '#ffffff',
    fontFamily: FONTS.sansBold,
    fontSize: 11,
  },
  drawerFoot: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.lineAlt,
  },
});
