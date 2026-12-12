import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import { QuestionPaper, StudentUser } from '../../types';
import { useApp } from '../../context/AppContext';
import { SUPABASE_PUBLISHABLE_KEY } from '../../services/api';
import { saveDocumentToDownloadsNative } from '../../native/CampusNative';
import { StudentHeader } from '../../components/StudentChrome';
import {
  SMARTLIB_BRANCHES,
  SMARTLIB_DOC_TYPES,
  SMARTLIB_SEMESTERS,
  SmartLibViewerModal,
  formatFileSize,
  getDocTypeStyle,
  inferBranchFromDepartment,
  inferSemesterFromYear,
} from '../../components/SmartLibViewerModal';
import { Card, GradientBox, SectionLabel, Tag, useThemeUI } from '../../components/UI';

export const QuestionPapersScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    downloadQuestionPaper,
    flagPaperSpam,
  } = useApp();
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const user: StudentUser | null =
    data.user && 'department' in data.user ? (data.user as StudentUser) : null;

  const defaultBranch = inferBranchFromDepartment(user?.department);
  const defaultSem = inferSemesterFromYear(user?.year);

  const [branchFilter, setBranchFilter] = useState<string>(defaultBranch);
  const [semFilter, setSemFilter] = useState<string>(defaultSem);
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [showSearch, setShowSearch] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<QuestionPaper | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    setBranchFilter(inferBranchFromDepartment(user?.department));
    setSemFilter(inferSemesterFromYear(user?.year));
  }, [user?.department, user?.year]);

  const docs = data.questionPapers || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((doc) => {
      if (branchFilter !== 'All' && doc.department.toUpperCase() !== branchFilter.toUpperCase()) {
        return false;
      }
      if (semFilter !== 'All' && doc.semester.toLowerCase() !== semFilter.toLowerCase()) {
        return false;
      }
      if (typeFilter !== 'All' && (doc.docType || 'Material PDF') !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.subjectCode.toLowerCase().includes(q) ||
        doc.subjectName.toLowerCase().includes(q) ||
        (doc.fileName || '').toLowerCase().includes(q) ||
        doc.summaryTopics.toLowerCase().includes(q)
      );
    });
  }, [docs, branchFilter, semFilter, typeFilter, search]);

  const myBranchCount = useMemo(
    () =>
      docs.filter(
        (d) =>
          (defaultBranch === 'All' || d.department.toUpperCase() === defaultBranch.toUpperCase()) &&
          (defaultSem === 'All' || d.semester.toLowerCase() === defaultSem.toLowerCase())
      ).length,
    [docs, defaultBranch, defaultSem]
  );

  const handleQuickDownload = async (doc: QuestionPaper) => {
    const source = doc.fileData || doc.fileUrl;
    if (!source) {
      setSelectedDoc(doc);
      return;
    }
    setDownloadingId(doc.id);
    try {
      const name = doc.fileName || `${doc.subjectCode || 'SmartLib'}.pdf`;
      const res = await saveDocumentToDownloadsNative(
        name,
        doc.mimeType || 'application/pdf',
        source,
        SUPABASE_PUBLISHABLE_KEY
      );
      await downloadQuestionPaper(doc.id);
      Alert.alert('Saved to Phone', `${res.fileName} downloaded to ${res.folder}.`);
    } catch (e) {
      Alert.alert('Download failed', e instanceof Error ? e.message : 'Unable to save document.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <StudentHeader
        title="SmartLib"
        subtitle="Branch & Sem Materials"
        onOpenMenu={onOpenMenu}
        onToggleNotif={onToggleNotif}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <GradientBox colors={['#1e1b4b', '#312e81', '#0f766e']} borderRadius={22} style={styles.hero}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeTxt}>📚 SMARTLIB · NO-SEARCH HUB</Text>
          </View>
          <Text style={styles.heroTitle}>Your Branch &amp; Semester Library</Text>
          <Text style={styles.heroSub}>
            Auto-matched to {user?.department || 'your branch'} ({user?.year || 'your year'}). Open PDFs right inside the app or save materials offline.
          </Text>
          <View style={styles.heroStatsRow}>
            <View style={styles.statPill}>
              <Text style={styles.statTxt}>{myBranchCount} For Your Sem</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statTxt}>{docs.length} Total Files</Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowSearch((prev) => !prev)}
              style={[styles.statPill, { backgroundColor: 'rgba(255,255,255,0.22)' }]}
            >
              <Text style={styles.statTxt}>{showSearch ? 'Hide Search' : '🔍 Optional Filter'}</Text>
            </TouchableOpacity>
          </View>
        </GradientBox>

        {showSearch ? (
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Filter by subject code or file name..."
            placeholderTextColor={COLORS.muted}
            style={styles.searchBox}
          />
        ) : null}

        <View style={styles.filterHeaderRow}>
          <Text style={styles.filterLabel}>Branch</Text>
          {branchFilter !== 'All' || semFilter !== 'All' || typeFilter !== 'All' ? (
            <TouchableOpacity
              onPress={() => {
                setBranchFilter('All');
                setSemFilter('All');
                setTypeFilter('All');
                setSearch('');
              }}
            >
              <Text style={styles.resetLink}>Show All ({docs.length})</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => {
                setBranchFilter(defaultBranch);
                setSemFilter(defaultSem);
              }}
            >
              <Text style={styles.resetLink}>Reset to My Sem</Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {SMARTLIB_BRANCHES.map((b) => {
            const active = branchFilter === b;
            return (
              <TouchableOpacity
                key={b}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setBranchFilter(b)}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{b}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={styles.filterLabel}>Semester</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {SMARTLIB_SEMESTERS.map((s) => {
            const active = semFilter === s;
            return (
              <TouchableOpacity
                key={s}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSemFilter(s)}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{s}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={styles.filterLabel}>Material Type</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {SMARTLIB_DOC_TYPES.map((t) => {
            const active = typeFilter === t;
            return (
              <TouchableOpacity
                key={t}
                style={[styles.chip, active && styles.chipActiveAlt]}
                onPress={() => setTypeFilter(t)}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{t}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <SectionLabel text={`${filtered.length} Available Documents`} />

        {filtered.length === 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
            <Text style={{ fontSize: 32, marginBottom: 8 }}>📂</Text>
            <Text style={styles.emptyTitle}>No documents match {branchFilter} · {semFilter}</Text>
            <Text style={styles.emptySub}>
              Tap another Semester chip above or "Show All" to browse materials across branches. Only coordinators &amp; admins upload official materials.
            </Text>
          </Card>
        ) : (
          filtered.map((doc) => {
            const badge = getDocTypeStyle(doc.docType);
            const busy = downloadingId === doc.id;
            return (
              <Card key={doc.id} style={styles.docCard}>
                <View style={styles.cardTop}>
                  <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.typeBadgeTxt, { color: badge.color }]}>
                      {badge.icon} {badge.label}
                    </Text>
                  </View>
                  <Tag label={`${doc.department} · ${doc.semester}`} />
                  <Tag label={doc.examYear} />
                </View>

                <Text style={styles.docTitle}>{doc.title}</Text>
                <Text style={styles.docMeta}>
                  {doc.subjectCode} · {doc.subjectName} · {formatFileSize(doc.fileSize)}
                </Text>

                {doc.fileName ? (
                  <View style={styles.fileRow}>
                    <Text style={styles.fileNameTxt} numberOfLines={1}>
                      📎 {doc.fileName}
                    </Text>
                    <Text style={styles.dlCountTxt}>⬇ {doc.downloads}</Text>
                  </View>
                ) : null}

                {doc.summaryTopics ? (
                  <Text style={styles.topicsTxt} numberOfLines={2}>
                    Covers: {doc.summaryTopics}
                  </Text>
                ) : null}

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.viewBtn}
                    onPress={() => setSelectedDoc(doc)}
                  >
                    <Text style={styles.viewBtnTxt}>👁 View in App</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.dlBtn, busy && { opacity: 0.6 }]}
                    disabled={busy}
                    onPress={() => handleQuickDownload(doc)}
                  >
                    <Text style={styles.dlBtnTxt}>{busy ? 'Saving...' : '⬇ Download'}</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.uploaderNote}>
                  Verified by {doc.uploadedBy} ({doc.uploaderSid})
                </Text>
              </Card>
            );
          })
        )}
      </ScrollView>

      <SmartLibViewerModal
        paper={selectedDoc}
        visible={Boolean(selectedDoc)}
        onClose={() => setSelectedDoc(null)}
        onDownloaded={(id) => {
          downloadQuestionPaper(id);
        }}
        onFlagSpam={(id) => flagPaperSpam(id)}
        allowFlag
      />
    </View>
  );
};

export const SmartLibScreen = QuestionPapersScreen;

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 34 },
  hero: { padding: 18, marginBottom: 14 },
  heroBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginBottom: 8,
  },
  heroBadgeTxt: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 10.5, letterSpacing: 0.6 },
  heroTitle: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 21 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, marginTop: 4 },
  heroStatsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  statPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  statTxt: { color: '#ffffff', fontFamily: FONTS.sansSemiBold, fontSize: 11.5 },
  searchBox: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#dfe4f2',
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: COLORS.ink,
    marginBottom: 10,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  filterLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 11.5,
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 6,
    marginTop: 4,
  },
  resetLink: {
    fontFamily: FONTS.sansBold,
    fontSize: 12,
    color: COLORS.primary,
  },
  chipsRow: { flexDirection: 'row', gap: 8, paddingBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#dfe4f2',
    backgroundColor: '#ffffff',
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipActiveAlt: { backgroundColor: '#0f766e', borderColor: '#0f766e' },
  chipTxt: { fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.inkDark },
  chipTxtActive: { color: '#ffffff' },
  emptyTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink, textAlign: 'center' },
  emptySub: { fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  docCard: { marginBottom: 12 },
  cardTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 8 },
  typeBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  typeBadgeTxt: { fontFamily: FONTS.sansBold, fontSize: 11.5 },
  docTitle: { fontFamily: FONTS.sansBold, fontSize: 15.5, color: COLORS.ink },
  docMeta: { fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.muted, marginTop: 3 },
  fileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
  },
  fileNameTxt: { flex: 1, fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.inkDark, marginRight: 8 },
  dlCountTxt: { fontFamily: FONTS.sansBold, fontSize: 11.5, color: COLORS.primary },
  topicsTxt: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.inkDark, marginTop: 7 },
  cardActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  viewBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    paddingVertical: 10,
    alignItems: 'center',
  },
  viewBtnTxt: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 13 },
  dlBtn: {
    flex: 1,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#6ee7b7',
    borderRadius: 11,
    paddingVertical: 10,
    alignItems: 'center',
  },
  dlBtnTxt: { color: '#047857', fontFamily: FONTS.sansBold, fontSize: 13 },
  uploaderNote: { fontFamily: FONTS.sans, fontSize: 11, color: COLORS.muted, marginTop: 8 },
});
