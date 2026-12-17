import React, { useRef, useState } from 'react';
import { Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import {
  COLLEGE_NAME,
  buildWaMessage,
  campusOf,
  formatPhone,
  formatTime,
} from '../../constants/campusData';
import { AdminPane } from '../../types';
import { useApp } from '../../context/AppContext';
import { dialNumber, openMapsLocation, openWhatsApp } from '../../native/CampusNative';
import { AppButton, Card, GradientBox, Tag, useAutoScrollFocusedInput, useKeyboardHeight } from '../../components/UI';
import { NotificationsModal } from '../../components/StudentChrome';
import { SmartLibManagerPanel } from '../../components/SmartLibManagerPanel';
import { ActivityHistoryView } from '../../components/ActivityHistoryView';
import { SettingsContentPanel } from '../../components/SettingsScreen';
import {
  AdminCampusStatsPanel,
  AdminOverviewPanel,
  AdminReportsPanel,
  AdminTeamPanel,
} from './AdminPanels';

export const AdminDashboardScreen: React.FC<{ onExitTempAdmin?: () => void }> = ({ onExitTempAdmin }) => {
  const {
    data,
    role,
    staffId,
    adminPane,
    setAdminPane,
    logout,
    resolveSos,
    publishAnnouncement,
    adminChatMsgs,
    askAdminAi,
    approveReportBroadcast,
    rejectReportBroadcast,
    resolveEmergencyBroadcast,
    setPreviewPhoto,
    refreshBootstrap,
    showToast,
    themeColors,
    impersonatingTempAdmin,
    setImpersonatingTempAdmin,
    adminSetDelegation,
  } = useApp();

  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();
  const scrollRef = useRef<any>(null);
  const scrollYRef = useRef(0);
  const scrollFocusedIntoView = useAutoScrollFocusedInput(scrollRef, scrollYRef, kbHeight);
  const styles = React.useMemo(() => makeStyles(themeColors), [themeColors]);
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadNotifs = (data.notifications || []).filter((n) => n.unread).length;
  const [annText, setAnnText] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');

  const activeDelegation =
    data.adminDelegation &&
    data.adminDelegation.active &&
    (!data.adminDelegation.expiresAt || data.adminDelegation.expiresAt > Date.now())
      ? data.adminDelegation
      : null;
  const isActingCoordinator = role === 'coordinator' && Boolean(staffId && activeDelegation?.staffId === staffId);
  const isReadOnlyTempAdmin = impersonatingTempAdmin || isActingCoordinator;

  const [proxyStaffId, setProxyStaffId] = useState<string>(activeDelegation?.staffId || data.staff[0]?.id || '');
  const [proxyFeatures, setProxyFeatures] = useState<AdminPane[]>(
    activeDelegation?.allowedFeatures?.length
      ? activeDelegation.allowedFeatures
      : ['overview', 'campus', 'reports', 'history', 'smartlib', 'ops']
  );

  const R = data.reports;
  const open = R.filter((r) => r.status !== 'Resolved');
  const actSos = data.sos.filter((s) => s.status === 'Active');
  const escReports = R.filter((r) => r.escalated && r.status !== 'Resolved');
  const keyStaff = data.staff.slice(0, 4);
  const nm = (id: string) => data.staff.find((s) => s.id === id)?.n || 'Unassigned';

  const allNavItems: Array<{ key: AdminPane; icon: string; label: string; badge?: number }> = [
    { key: 'overview', icon: '📊', label: 'Overview' },
    { key: 'campus', icon: '🗺️', label: 'Campus Stats' },
    { key: 'reports', icon: '📋', label: 'All Reports', badge: R.length },
    { key: 'history', icon: '🕒', label: 'Full History', badge: R.length + data.sos.length },
    { key: 'team', icon: '👥', label: 'Teams & Rules' },
    { key: 'ops', icon: '🚨', label: 'Safety Ops', badge: actSos.length || undefined },
    { key: 'smartlib', icon: '📚', label: 'SmartLib Materials', badge: (data.questionPapers || []).length },
    { key: 'testing', icon: '🧪', label: 'Testing & Proxy' },
    { key: 'insights', icon: '🤖', label: 'AI Insights' },
    { key: 'alerts', icon: '📲', label: 'WhatsApp Alerts', badge: data.notes.length },
    { key: 'comms', icon: '📢', label: 'Announcements' },
    { key: 'settings', icon: '⚙️', label: 'Settings' },
  ];
  const allowedSet = new Set<AdminPane>(
    activeDelegation?.allowedFeatures?.length
      ? activeDelegation.allowedFeatures
      : proxyFeatures.length
        ? proxyFeatures
        : ['overview', 'campus', 'reports', 'history']
  );
  const navItems = isReadOnlyTempAdmin
    ? allNavItems.filter((item) => allowedSet.has(item.key))
    : allNavItems;

  const renderOps = () => (
    <View>
      <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.red, backgroundColor: '#fffbfb' }}>
        <View style={[styles.rowBetween, { marginBottom: 8 }]}>
          <Text style={styles.cardH3}>🚨 Live SOS Alerts &amp; Emergency Monitoring</Text>
          <Tag label={`${actSos.length} Active SOS`} tone={actSos.length ? 'High' : 'Low'} />
        </View>
        {data.sos.length === 0 ? (
          <Text style={styles.muted}>No active SOS alerts at this moment.</Text>
        ) : (
          data.sos.map((s) => (
            <View key={s.id} style={styles.trow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.bold}>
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
              {s.status === 'Active' && !isReadOnlyTempAdmin ? (
                <AppButton title="Mark Handled" small onPress={() => resolveSos(s.id)} />
              ) : null}
            </View>
          ))
        )}
      </Card>

      <Card>
        <Text style={styles.cardH3}>⚡ Quick Emergency Dispatch</Text>
        <Text style={[styles.muted, { marginBottom: 8 }]}>
          Direct hotline &amp; WhatsApp dispatch for {COLLEGE_NAME} response leads:
        </Text>
        {keyStaff.map((s) => (
          <View key={s.id} style={[styles.trow, { flexWrap: 'wrap' }]}>
            <View style={{ flex: 1, minWidth: 160 }}>
              <Text style={styles.bold}>{s.n}</Text>
              <Text style={styles.muted}>
                {s.r} · {formatPhone(s.ph)}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <AppButton title="📞 Call" small onPress={() => dialNumber(s.ph)} />
              <AppButton
                title="WhatsApp"
                small
                variant="ghost"
                onPress={() =>
                  openWhatsApp(
                    s.ph,
                    `🚨 URGENT DISPATCH from ${COLLEGE_NAME} Admin Control Room. Please respond immediately.`
                  )
                }
              />
            </View>
          </View>
        ))}
      </Card>

      <Card>
        <Text style={[styles.cardH3, { marginBottom: 6 }]}>🛡️ Active Safety Operations &amp; Escalations</Text>
        <View style={styles.trow}>
          <Text style={styles.muted}>Emergency Control Room</Text>
          <Text style={styles.bold}>Ext. 100 / +91 98480 11111</Text>
        </View>
        <View style={styles.trow}>
          <Text style={styles.muted}>Subhadra Shakti Women’s Desk</Text>
          <Text style={styles.bold}>Ext. 105 / +91 98480 66666</Text>
        </View>
        <View style={styles.trow}>
          <Text style={styles.muted}>Campus Medical &amp; Ambulance</Text>
          <Text style={styles.bold}>Ext. 108 / 108</Text>
        </View>
        <View style={[styles.trow, { borderBottomWidth: 0 }]}>
          <Text style={styles.muted}>Escalated Serious Incidents</Text>
          <Tag label={`${escReports.length} Open`} tone={escReports.length ? 'High' : 'Low'} />
        </View>
        {escReports.map((r) => (
          <View key={r.id} style={styles.escItem}>
            <Text style={styles.bold}>
              {r.id}: {r.type} ({r.loc})
            </Text>
            <Text style={styles.muted}>
              Assigned to {nm(r.to)} · Priority: {r.p}
            </Text>
          </View>
        ))}
      </Card>

      <Card style={{ borderLeftWidth: 5, borderLeftColor: '#f59e0b' }}>
        <View style={[styles.rowBetween, { marginBottom: 8 }]}>
          <Text style={styles.cardH3}>🤖 Emergency Broadcast Approval Queue</Text>
          <Tag
            label={`${R.filter((r) => r.broadcastStatus === 'PENDING_ADMIN').length} Pending`}
            tone={R.some((r) => r.broadcastStatus === 'PENDING_ADMIN') ? 'Medium' : 'Low'}
          />
        </View>
        {R.filter((r) => r.broadcastStatus === 'PENDING_ADMIN').length === 0 ? (
          <Text style={styles.muted}>
            No reports awaiting manual campus broadcast verification.
          </Text>
        ) : (
          R.filter((r) => r.broadcastStatus === 'PENDING_ADMIN').map((r) => (
            <View key={r.id} style={styles.escItem}>
              <View style={styles.rowBetween}>
                <Text style={styles.bold}>
                  {r.id} · {r.type} ({r.loc})
                </Text>
                <Tag label={`${r.clusterCount || 1} Report(s)`} tone="High" />
              </View>
              <Text style={styles.muted}>{r.text}</Text>
              {r.aiVerification ? (
                <Text style={[styles.muted, { marginTop: 4 }]}>
                  AI Check: {r.aiVerification.status} ({r.aiVerification.confidence}%) — {r.aiVerification.reason}
                </Text>
              ) : null}
              {!isReadOnlyTempAdmin ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <AppButton title="✓ Approve & Broadcast" small variant="red" onPress={() => approveReportBroadcast(r.id)} />
                  <AppButton title="✕ Dismiss" small variant="ghost" onPress={() => rejectReportBroadcast(r.id)} />
                  {r.photo && !r.mediaMeta?.isVideo ? (
                    <AppButton title="View Photo" small variant="ghost" onPress={() => setPreviewPhoto(r.photo)} />
                  ) : null}
                </View>
              ) : null}
            </View>
          ))
        )}
      </Card>

      <Card>
        <View style={[styles.rowBetween, { marginBottom: 8 }]}>
          <Text style={styles.cardH3}>📢 Active Campus-Wide Broadcasts</Text>
          <Tag
            label={`${(data.emergencyBroadcasts || []).filter((b) => b.status === 'ACTIVE').length} Live`}
            tone={(data.emergencyBroadcasts || []).some((b) => b.status === 'ACTIVE') ? 'High' : 'Low'}
          />
        </View>
        {(data.emergencyBroadcasts || []).filter((b) => b.status === 'ACTIVE').length === 0 ? (
          <Text style={styles.muted}>No active emergency campus-wide broadcasts.</Text>
        ) : (
          (data.emergencyBroadcasts || [])
            .filter((b) => b.status === 'ACTIVE')
            .map((b) => (
              <View key={b.id} style={styles.trow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bold}>
                    {b.title} · {b.loc}
                  </Text>
                  <Text style={styles.muted}>
                    {b.verifiedBy === 'AI_EVIDENCE_ENGINE' ? `🤖 AI Auto-Verified (${b.aiConfidence}%)` : '🛡️ Admin Approved'} · {b.reportCount} report(s)
                  </Text>
                </View>
                {!isReadOnlyTempAdmin ? (
                  <AppButton title="Resolve Alert" small onPress={() => resolveEmergencyBroadcast(b.id)} />
                ) : null}
              </View>
            ))
        )}
      </Card>
    </View>
  );

  const renderInsights = () => {
    const gp: Record<string, typeof R> = {};
    R.forEach((r) => {
      const k = `${r.loc}|${r.mod}`;
      (gp[k] = gp[k] || []).push(r);
    });
    const patterns = Object.entries(gp)
      .filter(([, arr]) => arr.length >= 2)
      .sort((a, b) => b[1].length - a[1].length);

    const risk: Record<string, number> = {};
    R.forEach((r) => {
      risk[r.loc] = (risk[r.loc] || 0) + (r.p === 'High' ? 3 : r.p === 'Medium' ? 2 : 1);
    });
    const highRisk = Object.entries(risk).sort((a, b) => b[1] - a[1]);

    const greenSolved = R.filter((r) => r.mod === 'green' && r.status === 'Resolved');
    const w = greenSolved.filter((r) => r.type === 'Water leakage').length;
    const p = greenSolved.filter((r) => r.type === 'Electricity overuse').length;
    const savings = w * 225 + p * 480;

    return (
      <View>
        <View style={styles.kpiGrid}>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiVal}>₹{savings.toLocaleString('en-IN')}</Text>
            <Text style={styles.muted}>Est. Monthly Green Savings</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiVal}>{patterns.length}</Text>
            <Text style={styles.muted}>Repeat Complaint Clusters</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiVal}>{highRisk[0]?.[0] || 'None'}</Text>
            <Text style={styles.muted}>Highest Risk Block</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiVal}>{R.filter((r) => r.p === 'High').length}</Text>
            <Text style={styles.muted}>Total High-Severity Cases</Text>
          </Card>
        </View>

        <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.inkDark }}>
          <Text style={styles.cardH3}>🔁 Repeat Complaints &amp; Safety Patterns</Text>
          {patterns.length === 0 ? (
            <Text style={styles.muted}>No repeat patterns detected.</Text>
          ) : (
            patterns.map(([k, arr]) => {
              const [loc, mod] = k.split('|');
              return (
                <View key={k} style={styles.trow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bold}>
                      {loc} <Text style={styles.muted}>({campusOf(loc)}) · {data.wings[mod]?.n || mod}</Text>
                    </Text>
                    <Text style={styles.muted}>{arr.map((x) => x.type).slice(0, 3).join(', ')}</Text>
                  </View>
                  <Tag label={`${arr.length} reports`} tone="High" />
                </View>
              );
            })
          )}
        </Card>

        <Card>
          <Text style={styles.cardH3}>⚠️ High-Risk Areas &amp; Trend Indicators</Text>
          {highRisk.slice(0, 5).map(([loc, sc], i) => (
            <View key={loc} style={styles.trow}>
              <Text style={styles.bold}>
                #{i + 1} {loc} <Text style={styles.muted}>· {campusOf(loc)}</Text>
              </Text>
              <Tag label={`Risk Index: ${sc}`} tone={sc >= 6 ? 'High' : sc >= 3 ? 'Medium' : 'Low'} />
            </View>
          ))}
        </Card>

        <Card>
          <Text style={styles.cardH3}>🎯 Actionable Recommendations by Wing</Text>
          {Object.entries(data.wings).map(([k, m]) => {
            const pend = open.filter((r) => r.mod === k);
            return (
              <View key={k} style={styles.trow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.bold}>
                    {m.ic} {m.n}
                  </Text>
                  <Text style={styles.muted}>{m.act}</Text>
                </View>
                <Tag label={`${pend.length} pending`} tone={pend.length >= 3 ? 'High' : pend.length ? 'Medium' : 'Low'} />
              </View>
            );
          })}
        </Card>
      </View>
    );
  };

  const renderWhatsApp = () => (
    <View>
      <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.inkDark }}>
        <Text style={styles.cardH3}>📲 Structured WhatsApp Alerts Log ({data.notes.length} Dispatched)</Text>
        <Text style={[styles.muted, { marginTop: 4 }]}>
          Authorized Administration View — Displays structured incident dispatches including campus, block, timestamp, status, and reporter contact details (respecting student anonymity settings).
        </Text>
      </Card>
      {data.notes.slice(0, 15).map((n, idx) => {
        const r = R.find((x) => x.id === n.id);
        const s = data.staff.find((x) => x.id === n.to);
        if (!r || !s) return null;
        const msg = buildWaMessage(r, data.wings);
        return (
          <Card key={`${n.id}-${idx}`}>
            <View style={styles.rowBetween}>
              <Text style={[styles.bold, { flex: 1 }]}>
                To Coordinator: {s.n}{' '}
                <Text style={styles.muted}>
                  ({s.r} · {formatPhone(s.ph)})
                </Text>
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              <Tag label={r.status} tone={r.status === 'Resolved' ? 'Low' : r.p === 'High' ? 'High' : 'Medium'} />
              <Tag label="✓✓ Sent" tone="Low" />
            </View>
            <View style={styles.waBubble}>
              <Text style={styles.waBubbleTxt}>{msg}</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <AppButton title="Open in WhatsApp" small variant="ghost" onPress={() => openWhatsApp(s.ph, msg)} />
              <AppButton title="📞 Call Coordinator" small variant="ghost" onPress={() => dialNumber(s.ph)} />
              {!r.anon && r.mobile ? (
                <AppButton title={`📞 Call Reporter`} small variant="ghost" onPress={() => dialNumber(r.mobile)} />
              ) : null}
            </View>
            <Text style={[styles.muted, { marginTop: 6 }]}>{formatTime(n.time)}</Text>
          </Card>
        );
      })}
    </View>
  );

  const renderComms = () => (
    <Card>
      <Text style={styles.cardH3}>📢 Broadcast Announcement to {COLLEGE_NAME} Students</Text>
      <TextInput
        style={styles.textarea}
        multiline
        numberOfLines={3}
        value={annText}
        onChangeText={setAnnText}
        placeholder="Write an important safety or campus announcement..."
        placeholderTextColor="#9ca3af"
        textAlignVertical="top"
      />
      <View style={{ alignSelf: 'flex-start' }}>
        <AppButton
          title="Publish Announcement"
          small
          onPress={async () => {
            const ok = await publishAnnouncement(annText);
            if (ok) setAnnText('');
          }}
        />
      </View>
      {data.ann ? (
        <Text style={[styles.muted, { marginTop: 10 }]}>Currently active: "{data.ann.text}"</Text>
      ) : null}
    </Card>
  );

  const delegatableFeatures: Array<{ key: AdminPane; label: string }> = [
    { key: 'overview', label: '📊 Overview' },
    { key: 'campus', label: '🗺️ Campus Stats' },
    { key: 'reports', label: '📋 Reports & CSV Export' },
    { key: 'history', label: '🕒 Full History' },
    { key: 'smartlib', label: '📚 SmartLib View' },
    { key: 'ops', label: '🚨 Safety Ops' },
    { key: 'insights', label: '🤖 AI Insights' },
    { key: 'alerts', label: '📲 WhatsApp Alerts' },
  ];

  const renderTestingPanel = () => {
    const selectedProxy = data.staff.find((s) => s.id === proxyStaffId) || data.staff[0];
    return (
      <View>
        <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.primary }}>
          <View style={[styles.rowBetween, { marginBottom: 6 }]}>
            <Text style={styles.cardH3}>🎭 1-Day Temporary Admin &amp; Impersonation</Text>
            <Tag label={activeDelegation ? 'Proxy Active (24h)' : 'Inactive'} tone={activeDelegation ? 'Low' : 'Medium'} />
          </View>
          <Text style={[styles.muted, { marginBottom: 10 }]}>
            If you are away for a day, assign a trusted coordinator as Acting Temporary Admin and select only the sections they are allowed to view. Temporary Admin is strictly Read-Only and can download the CSV file without changing any settings or assignments.
          </Text>

          {activeDelegation ? (
            <View style={{ padding: 10, borderRadius: 12, backgroundColor: '#eef2ff', marginBottom: 12 }}>
              <Text style={styles.bold}>
                Active Proxy: {activeDelegation.staffName}
              </Text>
              <Text style={styles.muted}>
                Valid until {new Date(activeDelegation.expiresAt).toLocaleString()} · Sections: {activeDelegation.allowedFeatures.join(', ')}
              </Text>
            </View>
          ) : null}

          <Text style={[styles.bold, { marginBottom: 6 }]}>1. Assign Coordinator for 1 Day</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {data.staff.map((s) => {
                const active = (selectedProxy?.id || '') === s.id;
                return (
                  <TouchableOpacity
                    key={s.id}
                    onPress={() => setProxyStaffId(s.id)}
                    style={[
                      styles.chip,
                      active && { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
                    ]}
                  >
                    <Text style={[styles.chipTxt, active && { color: '#fff' }]}>
                      {s.n} ({data.wings[s.m]?.n || s.m})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <Text style={[styles.bold, { marginBottom: 6 }]}>2. Enable Viewable Sections for Temp Admin</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {delegatableFeatures.map((f) => {
              const checked = proxyFeatures.includes(f.key);
              return (
                <TouchableOpacity
                  key={f.key}
                  onPress={() =>
                    setProxyFeatures((prev) =>
                      prev.includes(f.key) ? prev.filter((x) => x !== f.key) : [...prev, f.key]
                    )
                  }
                  style={[
                    styles.chip,
                    checked && { backgroundColor: COLORS.inkDark, borderColor: COLORS.inkDark },
                  ]}
                >
                  <Text style={[styles.chipTxt, checked && { color: '#fff' }]}>
                    {checked ? '☑ ' : '☐ '}
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <AppButton
              title="✓ Assign 1-Day Temp Admin"
              small
              onPress={async () => {
                if (!selectedProxy) return;
                await adminSetDelegation({
                  active: true,
                  staffId: selectedProxy.id,
                  allowedFeatures: proxyFeatures.length ? proxyFeatures : ['overview', 'reports'],
                  days: 1,
                });
              }}
            />
            <AppButton
              title="🎭 Impersonate Temp View"
              small
              variant="ghost"
              onPress={() => {
                const firstAllowed = proxyFeatures[0] || activeDelegation?.allowedFeatures?.[0] || 'overview';
                setImpersonatingTempAdmin(true);
                setAdminPane(firstAllowed);
                showToast('Switched to Temp Admin View (Read-Only + CSV)');
              }}
            />
            {activeDelegation ? (
              <AppButton
                title="✕ Revoke Proxy"
                small
                variant="red"
                onPress={() => adminSetDelegation({ active: false })}
              />
            ) : null}
          </View>
        </Card>

        <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.green }}>
          <Text style={styles.cardH3}>🧪 Admin Testing &amp; Diagnostics</Text>
          <Text style={[styles.muted, { marginTop: 4, marginBottom: 10 }]}>
            Verify live server sync, coordinator leave verification status, and read-only proxy permissions.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <AppButton
              title="🔄 Test Live Server Sync"
              small
              variant="ghost"
              onPress={async () => {
                const ok = await refreshBootstrap();
                showToast(ok ? '✓ Live Cloud Sync OK' : 'Offline — Local cache active');
              }}
            />
            <AppButton
              title="📋 Manage Coordinator Leaves"
              small
              variant="ghost"
              onPress={() => setAdminPane('team')}
            />
            <AppButton
              title="📥 Open Reports & Export CSV"
              small
              onPress={() => setAdminPane('reports')}
            />
          </View>
        </Card>
      </View>
    );
  };

  const prompts = [
    'High priority summary',
    'How does anonymous chat work?',
    'How does 5-layer media verification work?',
    'How does leave verification work?',
    'Which block has most reports?',
    'Coordinator leave status',
  ];

  const effectivePane = navItems.some((i) => i.key === adminPane) ? adminPane : navItems[0]?.key || 'overview';
  const activePaneObj = navItems.find((i) => i.key === effectivePane) || navItems[0] || allNavItems[0];

  const handleRefresh = async () => {
    setRefreshing(true);
    const ok = await refreshBootstrap();
    setRefreshing(false);
    showToast(ok ? 'Synced latest reports & alerts' : 'Offline — showing saved data');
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
          paddingBottom: Math.max(88, insets.bottom + 76) + kbHeight,
        }}
      >
        <View style={styles.adminTopBar}>
          <TouchableOpacity onPress={() => setMenuOpen(true)} style={styles.iconBtn} accessibilityLabel="Navigation Menu">
            <Text style={styles.iconBtnTxt}>☰</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.adminTopEyebrow}>ADMINISTRATION · {data.college.code}</Text>
            <Text style={styles.adminTopSection} numberOfLines={1}>
              {activePaneObj.icon} {activePaneObj.label}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setNotifOpen(true)} style={styles.iconBtn} accessibilityLabel="Notifications">
            <Text style={styles.iconBtnTxt}>🔔</Text>
            {unreadNotifs > 0 ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeTxt}>{unreadNotifs > 9 ? '9+' : unreadNotifs}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
          <AppButton title="Log out ↗" small variant="ghost" onPress={logout} />
        </View>

        <GradientBox colors={['#211d58', '#3d35b9', '#7c3aed']} borderRadius={22} style={styles.hero}>
          <Text style={styles.heroEyebrow}>ADMINISTRATION · CAMPUSGUARD</Text>
          <Text style={styles.heroTitle}>{data.college.name}</Text>
          <Text style={styles.heroSub}>
            College code {data.college.code} · Campus safety &amp; operations command centre
          </Text>
        </GradientBox>

        {isReadOnlyTempAdmin ? (
          <Card style={{ borderLeftWidth: 5, borderLeftColor: COLORS.amber, backgroundColor: '#fffbeb', marginBottom: 12 }}>
            <View style={[styles.rowBetween, { gap: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.bold}>
                  {impersonatingTempAdmin ? '🎭 Impersonate Mode (Temp Admin Preview)' : '🛡️ 1-Day Acting Temp Admin'}
                </Text>
                <Text style={styles.muted}>
                  Read-only access enabled for selected sections + .CSV download. Changes are locked.
                </Text>
              </View>
              <AppButton
                title="Exit"
                small
                variant="red"
                onPress={() => {
                  if (impersonatingTempAdmin) {
                    setImpersonatingTempAdmin(false);
                    setAdminPane('testing');
                  } else if (onExitTempAdmin) {
                    onExitTempAdmin();
                  } else {
                    logout();
                  }
                }}
              />
            </View>
          </Card>
        ) : null}

        {effectivePane === 'overview' && <AdminOverviewPanel />}
        {effectivePane === 'campus' && <AdminCampusStatsPanel />}
        {effectivePane === 'reports' && <AdminReportsPanel readOnly={isReadOnlyTempAdmin} />}
        {effectivePane === 'history' && <ActivityHistoryView viewerRole="admin" />}
        {effectivePane === 'team' && !isReadOnlyTempAdmin && <AdminTeamPanel />}
        {effectivePane === 'testing' && !isReadOnlyTempAdmin && renderTestingPanel()}
        {effectivePane === 'ops' && renderOps()}
        {effectivePane === 'smartlib' && <SmartLibManagerPanel readOnly={isReadOnlyTempAdmin} />}
        {effectivePane === 'settings' && (
          <SettingsContentPanel onOpenHistory={() => setAdminPane('history')} />
        )}
        {effectivePane === 'insights' && renderInsights()}
        {effectivePane === 'alerts' && renderWhatsApp()}
        {effectivePane === 'comms' && !isReadOnlyTempAdmin && renderComms()}
      </ScrollView>

      {!chatOpen && !isReadOnlyTempAdmin ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => setChatOpen(true)}
          style={[styles.aiFab, { bottom: Math.max(20, insets.bottom + 14) }]}
        >
          <Text style={{ color: '#ffffff', fontFamily: FONTS.sansSemiBold, fontSize: 13.5 }}>🤖 Ask Admin AI</Text>
        </TouchableOpacity>
      ) : null}

      <Modal visible={chatOpen} transparent animationType="slide" onRequestClose={() => setChatOpen(false)}>
        <View style={[styles.chatModalBg, { paddingBottom: Math.max(12, kbHeight + 8) }]}>
          <View style={styles.chatBox}>
            <View style={styles.chatHd}>
              <Text style={{ color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 15 }}>🤖 CampusGuard Admin AI</Text>
              <TouchableOpacity onPress={() => setChatOpen(false)}>
                <Text style={{ color: '#ffffff', fontSize: 18 }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.chatMsgs}>
              {adminChatMsgs.map((m, idx) => (
                <View key={idx} style={m.f === 'ai' ? styles.mAi : styles.mUsr}>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: m.f === 'ai' ? COLORS.ink : '#fff' }}>
                    {m.t}
                  </Text>
                </View>
              ))}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {prompts.map((p) => (
                  <TouchableOpacity key={p} onPress={() => askAdminAi(p)} style={styles.promptChip}>
                    <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 11.5, color: COLORS.ink }}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <View style={styles.chatInRow}>
              <TextInput
                style={styles.chatIn}
                value={chatInput}
                onChangeText={setChatInput}
                placeholder="Ask about reports, blocks, stats..."
                placeholderTextColor="#9ca3af"
              />
              <AppButton
                title="Send"
                small
                onPress={() => {
                  if (!chatInput.trim()) return;
                  askAdminAi(chatInput);
                  setChatInput('');
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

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
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.drawerKicker}>ADMINISTRATION · CAMPUSGUARD</Text>
                <Text style={styles.drawerName} numberOfLines={2}>{data.college.name}</Text>
              </View>
              <TouchableOpacity onPress={() => setMenuOpen(false)} style={[styles.iconBtn, { width: 34, height: 34 }]}>
                <Text style={{ fontSize: 15, color: COLORS.ink }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.drawerCollege}>College Code: {data.college.code}</Text>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              {navItems.map((item) => {
                const active = adminPane === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.drawerLink, active && styles.drawerLinkActive]}
                    onPress={() => {
                      setAdminPane(item.key);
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
  hero: {
    padding: 20,
    marginBottom: 16,
  },
  heroEyebrow: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: '#c7c5ff',
  },
  heroTitle: {
    fontFamily: FONTS.display,
    fontSize: 24,
    color: '#ffffff',
    marginTop: 4,
    marginBottom: 4,
  },
  heroSub: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: '#d9d8ff',
  },
  logoutBtn: {
    marginTop: 14,
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  logoutBtnTxt: {
    fontFamily: FONTS.sansBold,
    fontSize: 13.5,
    color: '#4338ca',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bold: {
    fontFamily: FONTS.sansBold,
    color: COLORS.ink,
  },
  muted: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: COLORS.muted,
  },
  cardH3: {
    fontFamily: FONTS.sansBold,
    fontSize: 15.5,
    color: COLORS.ink,
  },
  trow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f0',
  },
  escItem: {
    backgroundColor: COLORS.amberNoteBg,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.red,
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  kpiCard: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 15,
    marginBottom: 2,
  },
  kpiVal: {
    fontFamily: FONTS.display,
    fontSize: 28,
    color: COLORS.ink,
  },
  waBubble: {
    backgroundColor: '#dcf8c6',
    borderRadius: 14,
    padding: 12,
    marginVertical: 10,
  },
  waBubbleTxt: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: '#0b2e13',
    lineHeight: 19,
  },
  textarea: {
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    padding: 12,
    minHeight: 86,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: COLORS.ink,
    marginVertical: 10,
  },
  aiFab: {
    position: 'absolute',
    right: 14,
    backgroundColor: COLORS.inkDark,
    borderRadius: 99,
    paddingHorizontal: 17,
    paddingVertical: 12,
    elevation: 10,
    zIndex: 30,
  },
  chatModalBg: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
    padding: 12,
  },
  chatBox: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    overflow: 'hidden',
    maxHeight: '78%',
    borderWidth: 1,
    borderColor: '#dcdcd5',
  },
  chatHd: {
    backgroundColor: COLORS.inkDark,
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chatMsgs: {
    backgroundColor: COLORS.surfaceMuted,
    padding: 12,
    maxHeight: 340,
  },
  mAi: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.lineAlt,
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    alignSelf: 'flex-start',
    maxWidth: '90%',
  },
  mUsr: {
    backgroundColor: COLORS.inkDark,
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    alignSelf: 'flex-end',
    maxWidth: '85%',
  },
  promptChip: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    backgroundColor: '#ffffff',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  chatInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.lineAlt,
    backgroundColor: '#ffffff',
  },
  chatIn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  adminTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  adminTopEyebrow: {
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
    letterSpacing: 1,
    color: COLORS.muted,
  },
  adminTopSection: {
    fontFamily: FONTS.display,
    fontSize: 20,
    color: COLORS.ink,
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  drawerKicker: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1.1,
    color: COLORS.primary,
    marginBottom: 3,
  },
  drawerName: {
    fontFamily: FONTS.sansBold,
    fontSize: 15,
    color: COLORS.ink,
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
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: COLORS.lineAlt,
    backgroundColor: COLORS.card,
  },
  chipTxt: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.ink,
  },
  drawerFoot: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.lineAlt,
  },
});
