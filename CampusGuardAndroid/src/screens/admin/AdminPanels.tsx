import React, { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import { CAMPUSES, COLLEGE_NAME, LOCS, campusOf, formatPhone, formatTime } from '../../constants/campusData';
import { useApp } from '../../context/AppContext';
import { copyText, saveCsvFileToDownloads, shareCsvText, showLocalNotification } from '../../native/CampusNative';
import { AppButton, Card, GradientBox, SectionLabel, Tag, useThemeUI } from '../../components/UI';

const useAdminPanelStyles = () => {
  const { colors } = useThemeUI();
  return React.useMemo(() => makeStyles(colors), [colors]);
};

export const AdminOverviewPanel: React.FC = () => {
  const { data } = useApp();
  const styles = useAdminPanelStyles();
  const R = data.reports;
  const open = R.filter((r) => r.status !== 'Resolved');
  const res = R.filter((r) => r.status === 'Resolved');
  const hi = open.filter((r) => r.p === 'High');
  const actSos = data.sos.filter((s) => s.status === 'Active').length;
  const resRate = R.length ? Math.round((res.length / R.length) * 100) : 0;

  const campusStats = Object.entries(CAMPUSES)
    .map(([cname, blocks]) => {
      const cr = R.filter((r) => blocks.includes(r.loc));
      const cd = cr.filter((r) => r.status === 'Resolved').length;
      const cp = cr.length - cd;
      const chi = cr.filter((r) => r.p === 'High' && r.status !== 'Resolved').length;
      const score = cr.length ? Math.max(40, Math.round(100 - cp * 7 - chi * 10)) : 98;
      return { cname, blocks, total: cr.length, resolved: cd, pending: cp, high: chi, score };
    })
    .sort((a, b) => b.total - a.total);

  const blockStats = LOCS.map((loc) => {
    const br = R.filter((r) => r.loc === loc);
    const bd = br.filter((r) => r.status === 'Resolved').length;
    return { loc, campus: campusOf(loc), total: br.length, resolved: bd, pending: br.length - bd };
  }).sort((a, b) => b.total - a.total);

  const maxBlock = Math.max(1, ...blockStats.map((b) => b.total));
  const maxCampus = Math.max(1, ...campusStats.map((c) => c.total));
  const wingEntries = Object.entries(data.wings);
  const maxMod = Math.max(1, ...wingEntries.map(([k]) => R.filter((r) => r.mod === k).length));

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    const next = new Date(d);
    next.setMonth(next.getMonth() + 1);
    const rows = R.filter((r) => r.time >= d.getTime() && r.time < next.getTime());
    return {
      m: d.toLocaleString('en', { month: 'short' }),
      rec: rows.length,
      res: rows.filter((r) => r.status === 'Resolved').length,
    };
  });
  const maxM = Math.max(1, ...months.map((x) => x.rec));
  const nm = (id: string) => data.staff.find((s) => s.id === id)?.n || 'Unassigned';

  return (
    <View>
      <View style={styles.kpiGrid}>
        {[
          [R.length, 'Total Reports Received', COLORS.inkDark],
          [res.length, `Issues Resolved (${resRate}%)`, COLORS.green],
          [open.length, 'Pending Reports', COLORS.amber],
          [hi.length, 'High Priority Open', COLORS.red],
          [actSos, 'Active SOS Alerts', COLORS.red],
        ].map(([val, lbl, col]) => (
          <Card key={String(lbl)} style={styles.kpiCard}>
            <Text style={[styles.kpiVal, { color: String(col) }]}>{val}</Text>
            <Text style={styles.muted}>{lbl}</Text>
          </Card>
        ))}
      </View>

      <Card>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardH3}>🏛️ Campus-Wise Safety &amp; Monitoring</Text>
            <Text style={styles.muted}>
              Highest reporting campus: <Text style={styles.bold}>{campusStats[0]?.cname}</Text> (
              {campusStats[0]?.total} reports) · Highest block:{' '}
              <Text style={styles.bold}>{blockStats[0]?.loc}</Text> ({blockStats[0]?.total} reports)
            </Text>
          </View>
        </View>

        <View style={{ gap: 10, marginVertical: 12 }}>
          {campusStats.map((c) => (
            <View key={c.cname} style={styles.campusCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.bold}>{c.cname}</Text>
                <Tag
                  label={`Safety Score: ${c.score}%`}
                  tone={c.score >= 80 ? 'Low' : c.score >= 65 ? 'Medium' : 'High'}
                />
              </View>
              <Text style={[styles.muted, { fontSize: 12, marginVertical: 4 }]}>
                Blocks: {c.blocks.join(', ')}
              </Text>
              <View style={styles.rowBetween}>
                <Text style={styles.statMini}>
                  Received: <Text style={styles.bold}>{c.total}</Text>
                </Text>
                <Text style={[styles.statMini, { color: COLORS.green }]}>
                  Resolved: <Text style={styles.bold}>{c.resolved}</Text>
                </Text>
                <Text style={[styles.statMini, { color: COLORS.amber }]}>
                  Pending: <Text style={styles.bold}>{c.pending}</Text>
                </Text>
              </View>
              <View style={styles.pbar}>
                <View
                  style={[
                    styles.pbarFill,
                    { width: `${c.total ? Math.round((c.resolved / c.total) * 100) : 100}%` },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>

        <Text style={[styles.cardH3, { marginBottom: 8 }]}>📍 Block-Wise Monitoring &amp; Safety Status</Text>
        <View style={styles.blockGrid}>
          {blockStats.map((b) => (
            <View key={b.loc} style={styles.blkCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.bold}>{b.loc}</Text>
                <Tag
                  label={b.pending >= 3 ? 'High Attention' : b.pending >= 1 ? `${b.pending} Pending` : 'Clear'}
                  tone={b.pending >= 3 ? 'High' : b.pending >= 1 ? 'Medium' : 'Low'}
                />
              </View>
              <Text style={[styles.muted, { fontSize: 11.5 }]}>{b.campus}</Text>
              <Text style={[styles.muted, { fontSize: 12, marginTop: 6 }]}>
                Total: <Text style={styles.bold}>{b.total}</Text> · Resolved:{' '}
                <Text style={styles.bold}>{b.resolved}</Text> · Pending:{' '}
                <Text style={styles.bold}>{b.pending}</Text>
              </Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={styles.cardH3}>📈 Monthly Report Performance &amp; Resolution Trend</Text>
        <Text style={[styles.muted, { marginBottom: 8 }]}>Received vs Resolved reports across recent months</Text>
        <Svg viewBox="0 0 460 135" width="100%" height={140}>
          {months.map((x, i) => {
            const gx = i * 74 + 16;
            const h1 = Math.round((x.rec / maxM) * 84);
            const h2 = Math.round((x.res / maxM) * 84);
            return (
              <React.Fragment key={x.m + i}>
                <Rect x={gx} y={102 - h1} width={22} height={Math.max(2, h1)} rx={5} fill="#0f172a" />
                <Rect x={gx + 25} y={102 - h2} width={22} height={Math.max(2, h2)} rx={5} fill="#16a34a" />
                <SvgText x={gx + 11} y={96 - h1} fontSize="11" textAnchor="middle" fill="#0f172a" fontWeight="700">
                  {x.rec}
                </SvgText>
                <SvgText x={gx + 36} y={96 - h2} fontSize="11" textAnchor="middle" fill="#166534" fontWeight="700">
                  {x.res}
                </SvgText>
                <SvgText x={gx + 23} y={122} fontSize="11" textAnchor="middle" fill="#6b7280">
                  {x.m}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
          <Text style={styles.muted}>⬛ Received</Text>
          <Text style={styles.muted}>🟩 Resolved</Text>
        </View>
      </Card>

      <Card>
        <Text style={styles.cardH3}>📊 Campus &amp; Wing Comparison</Text>
        <Text style={[styles.muted, { marginTop: 6, marginBottom: 4 }]}>Campus-wise report volume</Text>
        {campusStats.map((c) => (
          <View key={c.cname} style={styles.barRow}>
            <Text style={styles.barLbl} numberOfLines={1}>{c.cname}</Text>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${(c.total / maxCampus) * 100}%`, backgroundColor: '#0f172a' }]} />
            </View>
            <Text style={styles.barVal}>{c.total}</Text>
          </View>
        ))}

        <Text style={[styles.muted, { marginTop: 12, marginBottom: 4 }]}>Wing-wise distribution</Text>
        {wingEntries.map(([k, m]) => {
          const cnt = R.filter((r) => r.mod === k).length;
          return (
            <View key={k} style={styles.barRow}>
              <Text style={styles.barLbl} numberOfLines={1}>
                {m.ic} {m.n}
              </Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(cnt / maxMod) * 100}%`, backgroundColor: m.c }]} />
              </View>
              <Text style={styles.barVal}>{cnt}</Text>
            </View>
          );
        })}
      </Card>

      <Card>
        <Text style={styles.cardH3}>📊 Block-Wise Graphical Analysis</Text>
        <Text style={[styles.muted, { marginBottom: 8 }]}>Total reports per block</Text>
        {blockStats.map((b) => {
          const barCol = b.pending >= 3 ? COLORS.red : b.pending >= 1 ? '#d97706' : COLORS.green;
          return (
            <View key={b.loc} style={styles.barRow}>
              <Text style={styles.barLbl} numberOfLines={1}>{b.loc}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(b.total / maxBlock) * 100}%`, backgroundColor: barCol }]} />
              </View>
              <Text style={styles.barVal}>{b.total}</Text>
            </View>
          );
        })}
      </Card>

      <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.inkDark }}>
        <Text style={styles.cardH3}>🤖 AI Executive Summary — {COLLEGE_NAME}</Text>
        <Text style={[styles.bold, { marginTop: 10, marginBottom: 4 }]}>🚨 High-Priority &amp; Important Incidents</Text>
        {hi.length === 0 ? (
          <Text style={styles.muted}>• No high-priority incidents currently open.</Text>
        ) : (
          hi.slice(0, 4).map((r) => (
            <Text key={r.id} style={styles.bulletTxt}>
              • <Text style={styles.bold}>{r.type}</Text> at {r.loc} ({r.id}) — assigned to {nm(r.to)}
            </Text>
          ))
        )}
        <Text style={[styles.bold, { marginTop: 10, marginBottom: 4 }]}>⚡ Pending Actions &amp; Recommendations</Text>
        <Text style={styles.bulletTxt}>
          • <Text style={styles.bold}>Hotspot Focus:</Text> {blockStats[0]?.loc} ({campusOf(blockStats[0]?.loc || '')}) leads with {blockStats[0]?.total} reports ({blockStats[0]?.pending} pending).
        </Text>
        <Text style={styles.bulletTxt}>
          • <Text style={styles.bold}>Pending Queue:</Text> {open.length} total cases awaiting closure;{' '}
          {R.filter((r) => r.escalated && r.status !== 'Resolved').length} escalated incident(s) require immediate admin follow-up.
        </Text>
        <Text style={styles.bulletTxt}>
          • <Text style={styles.bold}>Recommendation:</Text> Deploy evening security check near Ground &amp; Main gate and complete preventive plumbing audit in Hostel B.
        </Text>
      </Card>
    </View>
  );
};

export const AdminCampusStatsPanel: React.FC = () => {
  const { data, setBlockFilter, setAdminPane } = useApp();
  const styles = useAdminPanelStyles();
  const R = data.reports;
  const campuses = Object.entries(CAMPUSES).map(([name, blocks]) => {
    const rows = R.filter((r) => blocks.includes(r.loc));
    const solved = rows.filter((r) => r.status === 'Resolved').length;
    return {
      name,
      blocks,
      total: rows.length,
      solved,
      open: rows.length - solved,
      high: rows.filter((r) => r.p === 'High' && r.status !== 'Resolved').length,
    };
  });
  const max = Math.max(1, ...campuses.map((c) => c.total));
  const maxLoc = Math.max(1, ...LOCS.map((x) => R.filter((r) => r.loc === x).length));

  return (
    <View>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrowDark}>CAMPUS PERFORMANCE</Text>
          <Text style={styles.sectionTitle}>Campus statistics</Text>
          <Text style={styles.muted}>A location-level view of reports, resolution and priority.</Text>
        </View>
        <Tag label={`${R.length} total reports`} />
      </View>

      <View style={{ gap: 12, marginVertical: 14 }}>
        {campuses.map((c, i) => (
          <Card key={c.name} style={{ marginBottom: 0 }}>
            <View style={styles.rowBetween}>
              <View style={styles.symbolBox}>
                <Text style={{ fontSize: 20 }}>{['🏛️', '🌳', '🏠'][i] || '📍'}</Text>
              </View>
              <Tag label={`${c.high} high priority`} tone={c.high ? 'High' : 'Low'} />
            </View>
            <Text style={[styles.cardH3, { marginTop: 12 }]}>{c.name}</Text>
            <Text style={styles.campusTotal}>
              {c.total}
              <Text style={{ fontSize: 13, color: '#7a80a0', fontFamily: FONTS.sans }}> reports</Text>
            </Text>
            <View style={styles.track}>
              <View style={[styles.trackFill, { width: `${(c.total / max) * 100}%` }]} />
            </View>
            <View style={[styles.rowBetween, { marginTop: 10 }]}>
              <Text style={styles.muted}>
                <Text style={styles.bold}>{c.solved}</Text> resolved
              </Text>
              <Text style={styles.muted}>
                <Text style={styles.bold}>{c.open}</Text> open
              </Text>
            </View>
            <Text style={[styles.muted, { marginTop: 10 }]}>{c.blocks.join(' · ')}</Text>
          </Card>
        ))}
      </View>

      <Card>
        <Text style={styles.cardH3}>Block-level report distribution</Text>
        <Text style={[styles.muted, { marginBottom: 10 }]}>Select a block to view its reports.</Text>
        {LOCS.map((loc) => {
          const rows = R.filter((r) => r.loc === loc);
          const solved = rows.filter((r) => r.status === 'Resolved').length;
          return (
            <TouchableOpacity
              key={loc}
              style={styles.blockStatRow}
              onPress={() => {
                setBlockFilter(loc);
                setAdminPane('reports');
              }}
            >
              <View style={{ width: 96 }}>
                <Text style={styles.bold}>{loc}</Text>
                <Text style={[styles.muted, { fontSize: 11 }]}>{campusOf(loc)}</Text>
              </View>
              <View style={[styles.track, { flex: 1 }]}>
                <View style={[styles.trackFill, { width: `${(rows.length / maxLoc) * 100}%` }]} />
              </View>
              <Text style={[styles.bold, { width: 26, textAlign: 'right' }]}>{rows.length}</Text>
              <Text style={[styles.muted, { width: 68, textAlign: 'right', fontSize: 11.5 }]}>{solved} resolved</Text>
            </TouchableOpacity>
          );
        })}
      </Card>
    </View>
  );
};

export const AdminReportsPanel: React.FC<{ readOnly?: boolean }> = ({ readOnly = false }) => {
  const {
    data,
    blockFilter,
    setBlockFilter,
    adminPatchReport,
    markReportSpam,
    exportCsv,
    setPreviewPhoto,
    showToast,
  } = useApp();
  const styles = useAdminPanelStyles();

  const [wingFilter, setWingFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'inprogress' | 'Received' | 'In review' | 'Resolved'>('all');
  const [csvText, setCsvText] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<{ reportId: string; mode: 'staff' | 'status' } | null>(null);
  const [draftAssignedIds, setDraftAssignedIds] = useState<string[]>([]);

  const spamCount = data.reports.filter((r) => r.isSpam).length;
  const nonSpam = data.reports.filter((r) => !r.isSpam);
  const solvedCount = nonSpam.filter((r) => r.status === 'Resolved').length;
  const inProgressCount = nonSpam.filter((r) => r.status !== 'Resolved').length;

  const rows = data.reports
    .filter((r) => {
      if (wingFilter === 'spam') return Boolean(r.isSpam);
      if (r.isSpam) return false;
      if (wingFilter !== 'all' && r.mod !== wingFilter) return false;
      if (blockFilter && r.loc !== blockFilter) return false;
      if (statusFilter === 'inprogress' && r.status === 'Resolved') return false;
      if (['Received', 'In review', 'Resolved'].includes(statusFilter) && r.status !== statusFilter) return false;
      return true;
    })
    .sort((a, b) => b.time - a.time);

  const nm = (id: string) => data.staff.find((s) => s.id === id)?.n || 'Unassigned';

  const [savedCsvNotice, setSavedCsvNotice] = useState<string | null>(null);

  const handleSaveCsvFile = async (csvContent: string) => {
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `CampusGuard_Reports_${data.college.code || 'ALL'}_${stamp}.csv`;
    try {
      const res = await saveCsvFileToDownloads(filename, csvContent);
      const msg = `Saved ${res.fileName} to ${res.folder}`;
      setSavedCsvNotice(msg);
      showToast(msg);
      showLocalNotification(
        '✅ CSV File Downloaded',
        `Saved ${res.fileName} to your ${res.folder} folder.`,
        false
      );
      Alert.alert('CSV File Exported', `${msg}. Open your Files app → Downloads → CampusGuard to view or share the .csv file.`);
    } catch (err: any) {
      const errMsg = String(err?.message || '');
      if (errMsg.includes('latest CampusGuard APK')) {
        await shareCsvText(csvContent);
        setSavedCsvNotice('Shared CSV (install latest APK once to save directly to Downloads)');
        showToast('Opened Share sheet (reinstall APK once to save to Downloads)');
      } else {
        Alert.alert('Save Failed', errMsg || 'Unable to save CSV file to Downloads.');
      }
    }
  };

  return (
    <View>
      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.cardH3}>All Campus Reports ({rows.length})</Text>
          <AppButton
            title="⬇ Export .CSV File"
            small
            variant="ghost"
            onPress={async () => {
              const csv = await exportCsv();
              setCsvText(csv);
              await handleSaveCsvFile(csv);
            }}
          />
        </View>

        {blockFilter ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <Tag label={`Block: ${blockFilter}`} />
            <TouchableOpacity onPress={() => setBlockFilter(null)}>
              <Text style={{ color: COLORS.red, fontFamily: FONTS.sansBold, fontSize: 13 }}>Clear ×</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(
              [
                ['all', `All (${nonSpam.length})`],
                ['inprogress', `In Progress (${inProgressCount})`],
                ['Received', `Received (${nonSpam.filter((r) => r.status === 'Received').length})`],
                ['In review', `In Review (${nonSpam.filter((r) => r.status === 'In review').length})`],
                ['Resolved', `Solved (${solvedCount})`],
              ] as const
            ).map(([st, lbl]) => (
              <TouchableOpacity
                key={st}
                onPress={() => {
                  setStatusFilter(st);
                  if (wingFilter === 'spam') setWingFilter('all');
                }}
                style={[styles.chip, statusFilter === st && wingFilter !== 'spam' && styles.chipOn]}
              >
                <Text style={[styles.chipTxt, statusFilter === st && wingFilter !== 'spam' && { color: '#fff' }]}>
                  {lbl}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              onPress={() => setWingFilter('all')}
              style={[styles.chip, wingFilter === 'all' && styles.chipOn]}
            >
              <Text style={[styles.chipTxt, wingFilter === 'all' && { color: '#fff' }]}>All Wings</Text>
            </TouchableOpacity>
            {Object.entries(data.wings).map(([k, m]) => (
              <TouchableOpacity
                key={k}
                onPress={() => setWingFilter(k)}
                style={[styles.chip, wingFilter === k && styles.chipOn]}
              >
                <Text style={[styles.chipTxt, wingFilter === k && { color: '#fff' }]}>
                  {m.ic} {m.n}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => setWingFilter('spam')}
              style={[styles.chip, wingFilter === 'spam' && styles.chipOn]}
            >
              <Text style={[styles.chipTxt, wingFilter === 'spam' && { color: '#fff' }]}>
                🚫 Spam ({spamCount})
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {csvText !== null ? (
          <View style={{ marginTop: 12 }}>
            {savedCsvNotice ? (
              <View style={{ backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 10, padding: 8, marginBottom: 8 }}>
                <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 12, color: '#047857' }}>
                  ✅ {savedCsvNotice}
                </Text>
              </View>
            ) : null}
            <TextInput style={styles.csvBox} multiline value={csvText} editable={false} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <AppButton
                title="⬇ Save .CSV File"
                small
                onPress={() => handleSaveCsvFile(csvText)}
              />
              <AppButton
                title="Copy CSV"
                small
                variant="ghost"
                onPress={async () => {
                  await copyText('CampusGuard Reports CSV', csvText);
                  showToast('CSV copied to clipboard');
                }}
              />
              <AppButton title="Share Text" small variant="ghost" onPress={() => shareCsvText(csvText)} />
              <AppButton title="Close" small variant="ghost" onPress={() => { setCsvText(null); setSavedCsvNotice(null); }} />
            </View>
          </View>
        ) : null}
      </Card>

      {rows.map((r) => {
        const assignedList = r.assignedIds?.length
          ? r.assignedIds
          : r.to && r.to !== 'none'
            ? [r.to]
            : [];
        const assignedLabel = assignedList.length ? assignedList.map(nm).join(', ') : 'Unassigned';
        return (
          <Card key={r.id}>
            <View style={styles.rowBetween}>
              <Text style={styles.bold}>
                {r.id} · {formatTime(r.time)}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {r.isSpam ? <Tag label="🚫 Spam" tone="Escalated" /> : null}
                <Tag label={r.escalated ? 'Escalated' : r.p} tone={r.escalated ? 'Escalated' : r.p} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink }}>{r.type}</Text>
              <Tag label={data.wings[r.mod]?.n || r.mod} />
              {assignedList.length > 1 ? <Tag label={`${assignedList.length} Coordinators`} /> : null}
            </View>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.ink, marginVertical: 6 }}>{r.text}</Text>
            {r.isSpam && r.spamReason ? (
              <Text style={[styles.muted, { color: COLORS.red, marginBottom: 4 }]}>Spam reason: {r.spamReason}</Text>
            ) : null}
            {r.photo ? (
              <View style={{ alignSelf: 'flex-start', marginBottom: 6 }}>
                <AppButton title="🖼️ Photo" small variant="ghost" onPress={() => setPreviewPhoto(r.photo)} />
              </View>
            ) : null}
            <Text style={styles.muted}>
              Location: <Text style={styles.bold}>{r.loc}</Text> ({campusOf(r.loc)})
            </Text>
            <Text style={styles.muted}>
              Reporter: {r.anon ? 'Anonymous' : `${r.by} (${formatPhone(r.mobile)})`}
            </Text>

            {(r.log || []).length > 0 ? (
              <View style={{ marginTop: 8, padding: 9, borderRadius: 10, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0' }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11.5, color: COLORS.ink, marginBottom: 4 }}>
                  Progress &amp; Resolution History ({r.log.length})
                </Text>
                {r.log.map((entry, li) => (
                  <Text key={li} style={{ fontFamily: FONTS.sans, fontSize: 12, color: entry.st === 'Resolved' ? COLORS.green : COLORS.inkDark, marginBottom: 2 }}>
                    • <Text style={{ fontFamily: FONTS.sansBold }}>{entry.st}</Text> ({nm(entry.by)} · {formatTime(entry.time)}): {entry.t}
                  </Text>
                ))}
              </View>
            ) : null}

            {!readOnly ? (
              <>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <TouchableOpacity
                    style={styles.selectBox}
                    onPress={() => {
                      setDraftAssignedIds(assignedList);
                      setPickerTarget({ reportId: r.id, mode: 'staff' });
                    }}
                  >
                    <Text style={styles.selectLbl}>Coordinators ({assignedList.length})</Text>
                    <Text style={styles.selectVal} numberOfLines={1}>{assignedLabel} ▾</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.selectBox}
                    onPress={() => setPickerTarget({ reportId: r.id, mode: 'status' })}
                  >
                    <Text style={styles.selectLbl}>Status</Text>
                    <Text style={styles.selectVal}>{r.status} ▾</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
                  <AppButton
                    title={r.isSpam ? '✓ Not Spam' : '🚫 Mark Spam'}
                    small
                    variant={r.isSpam ? 'ok' : 'ghost'}
                    onPress={() => markReportSpam(r.id, !r.isSpam, r.isSpam ? undefined : 'Marked as spam by Admin')}
                  />
                </View>
              </>
            ) : (
              <View style={{ marginTop: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.muted}>Assigned: <Text style={styles.bold}>{assignedLabel}</Text></Text>
                <Tag label="Read-Only" />
              </View>
            )}
          </Card>
        );
      })}

      <Modal visible={!!pickerTarget} transparent animationType="fade" onRequestClose={() => setPickerTarget(null)}>
        <TouchableOpacity activeOpacity={1} onPress={() => setPickerTarget(null)} style={styles.modalBg}>
          <Card style={{ width: '100%', maxHeight: '75%' }}>
            <Text style={[styles.cardH3, { marginBottom: 10 }]}>
              {pickerTarget?.mode === 'status'
                ? 'Update Report Status'
                : `Assign Coordinators (${draftAssignedIds.length} selected)`}
            </Text>
            <ScrollView>
              {pickerTarget?.mode === 'status' ? (
                ['Received', 'In review', 'Resolved'].map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={styles.pickerItem}
                    onPress={() => {
                      adminPatchReport(pickerTarget.reportId, { status: st });
                      setPickerTarget(null);
                    }}
                  >
                    <Text style={styles.pickerItemTxt}>{st}</Text>
                  </TouchableOpacity>
                ))
              ) : (
                <>
                  {data.staff.map((s) => {
                    const checked = draftAssignedIds.includes(s.id);
                    const wingName = data.wings[s.m]?.n || s.m;
                    return (
                      <TouchableOpacity
                        key={s.id}
                        style={styles.pickerItem}
                        onPress={() =>
                          setDraftAssignedIds((prev) =>
                            prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                          )
                        }
                      >
                        <Text style={[styles.pickerItemTxt, checked && { fontFamily: FONTS.sansBold, color: COLORS.primary }]}>
                          {checked ? '☑ ' : '☐ '}
                          {s.n} · {wingName} ({s.r})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </>
              )}
            </ScrollView>
            {pickerTarget?.mode === 'staff' ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 12 }}>
                <AppButton
                  title="Clear"
                  small
                  variant="ghost"
                  onPress={() => setDraftAssignedIds([])}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <AppButton title="Cancel" small variant="ghost" onPress={() => setPickerTarget(null)} />
                  <AppButton
                    title={`Save Team (${draftAssignedIds.length})`}
                    small
                    onPress={() => {
                      if (pickerTarget) {
                        adminPatchReport(pickerTarget.reportId, { assignedIds: draftAssignedIds });
                      }
                      setPickerTarget(null);
                    }}
                  />
                </View>
              </View>
            ) : null}
          </Card>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

export const AdminTeamPanel: React.FC = () => {
  const { data, rebalanceCases, addCoordinator, removeCoordinator, addWing, setRoutingRule, adminSetCoordinatorLeave } = useApp();
  const styles = useAdminPanelStyles();
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [ph, setPh] = useState('');
  const [mod, setMod] = useState('green');

  const [wingName, setWingName] = useState('');
  const [wingIcon, setWingIcon] = useState('');
  const [wingTypes, setWingTypes] = useState('');

  const [rulePickerKey, setRulePickerKey] = useState<string | null>(null);
  const [leaveStaffId, setLeaveStaffId] = useState<string>('');
  const [leaveDays, setLeaveDays] = useState<number>(1);
  const [leaveReason, setLeaveReason] = useState<string>('Submitted leave letter to Admin office');

  const openCount = (id: string) =>
    data.reports.filter((r) => (r.assignedIds?.includes(id) || r.to === id) && r.status !== 'Resolved' && !r.isSpam).length;
  const wingEntries = Object.entries(data.wings);
  const nm = (id: string) => data.staff.find((s) => s.id === id)?.n || 'AI Auto-Balance';
  const selectedLeaveCoord = data.staff.find((s) => s.id === leaveStaffId) || data.staff[0];
  const leaveList = data.staff.filter((s) => s.onLeave || s.leaveApproved);

  return (
    <View>
      <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.inkDark }}>
        <Text style={styles.cardH3}>⚖️ AI Auto-Assignment &amp; Workload Balancer</Text>
        <Text style={[styles.muted, { marginVertical: 6 }]}>
          New reports automatically route to the active (non-absent) coordinator with the fewest open cases in that wing.
        </Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <AppButton title="Rebalance Open Cases" small onPress={rebalanceCases} />
        </View>
      </Card>

      <Card style={{ borderLeftWidth: 4, borderLeftColor: COLORS.amber }}>
        <View style={[styles.rowBetween, { marginBottom: 6 }]}>
          <Text style={styles.cardH3}>📋 Coordinator Leave Verification List</Text>
          <Tag label={`${leaveList.filter((s) => s.onLeave).length} Absent`} tone={leaveList.some((s) => s.onLeave) ? 'Medium' : 'Low'} />
        </View>
        <Text style={[styles.muted, { marginBottom: 10 }]}>
          Update coordinators from verified leave letters so no coordinator can fake absence. Absent coordinators are skipped from new tasks and their active reports pause with a student Urgent Reassign option.
        </Text>
        {leaveList.length > 0 ? (
          <View style={{ marginBottom: 10 }}>
            {leaveList.map((s) => (
              <View key={s.id} style={styles.teamRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bold}>
                    {s.n} <Tag label={s.onLeave ? '🏖️ Absent Now' : '✓ Letter Verified'} tone={s.onLeave ? 'Medium' : 'Low'} />
                  </Text>
                  <Text style={styles.muted}>
                    {s.leaveReason || 'Approved leave'}
                    {s.leaveUntil ? ` · Until ${new Date(s.leaveUntil).toLocaleDateString()}` : ''}
                  </Text>
                </View>
                <AppButton
                  title="Mark Back / Clear"
                  small
                  variant="ghost"
                  onPress={() => adminSetCoordinatorLeave(s.id, false, false)}
                />
              </View>
            ))}
          </View>
        ) : null}

        <Text style={[styles.bold, { marginBottom: 6 }]}>Select Coordinator</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {data.staff.map((s) => {
              const active = (selectedLeaveCoord?.id || '') === s.id;
              return (
                <TouchableOpacity
                  key={s.id}
                  onPress={() => setLeaveStaffId(s.id)}
                  style={[styles.chip, active && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, active && { color: '#fff' }]}>
                    {s.n} ({data.wings[s.m]?.n || s.m})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <Text style={[styles.bold, { marginBottom: 6 }]}>Leave Duration (auto-resumes after days end)</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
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
          style={styles.input}
          value={leaveReason}
          onChangeText={setLeaveReason}
          placeholder="Leave letter reference / reason"
          placeholderTextColor="#9ca3af"
        />
        {selectedLeaveCoord ? (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <AppButton
              title={`✓ Verify & Mark Absent (${leaveDays}d)`}
              small
              onPress={() =>
                adminSetCoordinatorLeave(selectedLeaveCoord.id, true, true, leaveDays, leaveReason)
              }
            />
            <AppButton
              title="Pre-Approve Leave Letter"
              small
              variant="ghost"
              onPress={() =>
                adminSetCoordinatorLeave(selectedLeaveCoord.id, true, false, leaveDays, leaveReason)
              }
            />
          </View>
        ) : null}
      </Card>

      <SectionLabel text="1. Response Wings & Coordinators" />
      {wingEntries.map(([k, m]) => {
        const team = data.staff.filter((s) => s.m === k);
        return (
          <Card key={k}>
            <View style={[styles.rowBetween, { marginBottom: 8 }]}>
              <Text style={styles.cardH3}>
                {m.ic} {m.n}
              </Text>
              <Tag label={`${team.length} Coordinator(s)`} />
            </View>
            {team.length === 0 ? (
              <Text style={styles.muted}>No coordinators assigned to this wing yet.</Text>
            ) : (
              team.map((s) => (
                <View key={s.id} style={styles.teamRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bold}>
                      {s.n} <Text style={styles.muted}>· {s.r}</Text>
                    </Text>
                    <Text style={styles.muted}>
                      Mobile: {formatPhone(s.ph)} · ID: {s.cid}
                    </Text>
                    {s.onLeave ? (
                      <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 11.5, color: COLORS.amber, marginTop: 2 }}>
                        🏖️ On Leave{s.leaveUntil ? ` until ${new Date(s.leaveUntil).toLocaleDateString()}` : ''}
                      </Text>
                    ) : s.leaveApproved ? (
                      <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 11.5, color: COLORS.green, marginTop: 2 }}>
                        ✓ Leave Letter Verified
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Tag label={`${openCount(s.id)} open`} />
                    <AppButton title="Remove" small variant="ghost" onPress={() => removeCoordinator(s.id)} />
                  </View>
                </View>
              ))
            )}
          </Card>
        );
      })}

      <SectionLabel text="2. Manage Team & Wings" />
      <Card>
        <Text style={[styles.cardH3, { marginBottom: 8 }]}>➕ Add Coordinator</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full Name (e.g. Dr. K. Ramesh)" placeholderTextColor="#9ca3af" />
        <TextInput style={styles.input} value={roleTitle} onChangeText={setRoleTitle} placeholder="Designation / Role" placeholderTextColor="#9ca3af" />
        <TextInput style={styles.input} value={ph} onChangeText={setPh} placeholder="10-digit Mobile Number" placeholderTextColor="#9ca3af" keyboardType="number-pad" maxLength={10} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {wingEntries.map(([k, m]) => (
            <TouchableOpacity key={k} onPress={() => setMod(k)} style={[styles.chip, mod === k && styles.chipOn]}>
              <Text style={[styles.chipTxt, mod === k && { color: '#fff' }]}>{m.n}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <AppButton
          title="Add Coordinator"
          small
          onPress={async () => {
            await addCoordinator(name, roleTitle, ph, mod);
            setName('');
            setRoleTitle('');
            setPh('');
          }}
        />
      </Card>

      <Card>
        <Text style={styles.cardH3}>➕ Add New Response Wing</Text>
        <Text style={[styles.muted, { marginBottom: 8 }]}>
          Create custom wings such as Transport, Hostel Affairs, or Lab Safety.
        </Text>
        <TextInput style={styles.input} value={wingName} onChangeText={setWingName} placeholder="Wing Name" placeholderTextColor="#9ca3af" />
        <TextInput style={styles.input} value={wingIcon} onChangeText={setWingIcon} placeholder="Icon Emoji (e.g. 🚌)" placeholderTextColor="#9ca3af" maxLength={4} />
        <TextInput style={styles.input} value={wingTypes} onChangeText={setWingTypes} placeholder="Issue types (comma separated)" placeholderTextColor="#9ca3af" />
        <AppButton
          title="Create Wing"
          small
          onPress={async () => {
            await addWing(wingName, wingIcon, wingTypes);
            setWingName('');
            setWingIcon('');
            setWingTypes('');
          }}
        />
      </Card>

      <SectionLabel text="3. Routing Rules (Issue → Specific Coordinator)" />
      <Card>
        <Text style={[styles.muted, { marginBottom: 10 }]}>
          Override auto-balancing by pinning specific issue types to a dedicated coordinator.
        </Text>
        {wingEntries.map(([k, m]) =>
          m.types
            .filter((t) => t !== 'Other')
            .map((t) => {
              const rKey = `${k}|${t}`;
              const assigned = data.rules[rKey];
              return (
                <View key={rKey} style={styles.ruleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bold}>
                      {m.ic} {t}
                    </Text>
                    <Text style={styles.muted}>{m.n}</Text>
                  </View>
                  <TouchableOpacity style={styles.ruleBtn} onPress={() => setRulePickerKey(rKey)}>
                    <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.ink }}>
                      {assigned ? nm(assigned) : 'AI Auto-Balance'} ▾
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })
        )}
      </Card>

      <Modal visible={!!rulePickerKey} transparent animationType="fade" onRequestClose={() => setRulePickerKey(null)}>
        <TouchableOpacity activeOpacity={1} onPress={() => setRulePickerKey(null)} style={styles.modalBg}>
          <Card style={{ width: '100%', maxHeight: '70%' }}>
            <Text style={[styles.cardH3, { marginBottom: 10 }]}>Select Routing Target</Text>
            <ScrollView>
              <TouchableOpacity
                style={styles.pickerItem}
                onPress={() => {
                  if (rulePickerKey) setRoutingRule(rulePickerKey, '');
                  setRulePickerKey(null);
                }}
              >
                <Text style={styles.pickerItemTxt}>AI Auto-Balance</Text>
              </TouchableOpacity>
              {data.staff.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={styles.pickerItem}
                  onPress={() => {
                    if (rulePickerKey) setRoutingRule(rulePickerKey, s.id);
                    setRulePickerKey(null);
                  }}
                >
                  <Text style={styles.pickerItemTxt}>
                    {s.n} · {s.r}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Card>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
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
    fontSize: 32,
  },
  campusCard: {
    borderWidth: 1,
    borderColor: COLORS.lineAlt,
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#fafaf9',
  },
  statMini: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  pbar: {
    height: 6,
    borderRadius: 9,
    backgroundColor: COLORS.lineAlt,
    marginTop: 8,
    overflow: 'hidden',
  },
  pbarFill: {
    height: '100%',
    backgroundColor: COLORS.inkDark,
  },
  blockGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  blkCard: {
    flexBasis: '47%',
    flexGrow: 1,
    borderWidth: 1,
    borderColor: COLORS.lineAlt,
    borderRadius: 14,
    padding: 11,
    backgroundColor: '#ffffff',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 5,
  },
  barLbl: {
    width: 112,
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  barTrack: {
    flex: 1,
    height: 11,
    backgroundColor: '#eef0fa',
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 6,
  },
  barVal: {
    width: 28,
    textAlign: 'right',
    fontFamily: FONTS.sansBold,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  bulletTxt: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.ink,
    lineHeight: 19,
    marginBottom: 4,
  },
  eyebrowDark: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.5,
    color: '#655be9',
  },
  sectionTitle: {
    fontFamily: FONTS.display,
    fontSize: 25,
    color: COLORS.ink,
    marginVertical: 2,
  },
  symbolBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#f0efff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  campusTotal: {
    fontFamily: FONTS.display,
    fontSize: 32,
    color: COLORS.ink,
    marginVertical: 6,
  },
  track: {
    height: 8,
    borderRadius: 99,
    backgroundColor: '#edf0fb',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: COLORS.primary,
  },
  blockStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#eef0fa',
  },
  chip: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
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
  csvBox: {
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 12,
    backgroundColor: '#f7f7f5',
    padding: 10,
    maxHeight: 120,
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: COLORS.ink,
    marginBottom: 8,
  },
  selectBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 10,
    padding: 8,
    backgroundColor: '#fafbff',
  },
  selectLbl: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    color: COLORS.muted,
    textTransform: 'uppercase',
  },
  selectVal: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.ink,
    marginTop: 2,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  pickerItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f1ed',
  },
  pickerItemTxt: {
    fontFamily: FONTS.sansMedium,
    fontSize: 14,
    color: COLORS.ink,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f0',
  },
  input: {
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    backgroundColor: '#ffffff',
    marginBottom: 8,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f1ed',
  },
  ruleBtn: {
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#fafbff',
  },
});
