import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS } from '../../constants/theme';
import { QuestionPaper } from '../../types';
import { useApp } from '../../context/AppContext';
import { copyText } from '../../native/CampusNative';
import { StudentHeader } from '../../components/StudentChrome';
import { AppButton, Card, GradientBox, SectionLabel, Tag, useKeyboardHeight } from '../../components/UI';

const DEPTS = ['All', 'CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'General'];

export const QuestionPapersScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    setStudentScreen,
    uploadQuestionPaper,
    downloadQuestionPaper,
    flagPaperSpam,
  } = useApp();

  const [deptFilter, setDeptFilter] = useState('All');
  const kbHeight = useKeyboardHeight();
  const [search, setSearch] = useState('');
  const [selectedPaper, setSelectedPaper] = useState<QuestionPaper | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);

  const [subjectCode, setSubjectCode] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [semester, setSemester] = useState('Sem 5');
  const [examYear, setExamYear] = useState('2025');
  const [examType, setExamType] = useState('End-Sem');
  const [summaryTopics, setSummaryTopics] = useState('');
  const [questionsText, setQuestionsText] = useState('');
  const [uploading, setUploading] = useState(false);

  const papers = data.questionPapers || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return papers.filter((p) => {
      if (deptFilter !== 'All' && p.department.toUpperCase() !== deptFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subjectCode.toLowerCase().includes(q) ||
        p.subjectName.toLowerCase().includes(q) ||
        p.summaryTopics.toLowerCase().includes(q)
      );
    });
  }, [papers, deptFilter, search]);

  const openPaper = (paper: QuestionPaper) => {
    setSelectedPaper(paper);
    downloadQuestionPaper(paper.id);
  };

  const handleSharePaper = async (paper: QuestionPaper) => {
    const body = `${paper.title} (${paper.department} · ${paper.semester} · ${paper.examYear})\nKey Topics: ${paper.summaryTopics}\n\n${paper.questions
      .map((q, idx) => `${idx + 1}. ${q}`)
      .join('\n')}`;
    try {
      await Share.share({ message: body, title: paper.title });
    } catch {
      copyText(paper.subjectCode, body);
    }
  };

  const handleUpload = async () => {
    if (!subjectCode.trim() || !subjectName.trim() || !questionsText.trim()) return;
    setUploading(true);
    const ok = await uploadQuestionPaper({
      subjectCode: subjectCode.trim().toUpperCase(),
      subjectName: subjectName.trim(),
      department: department.trim() || 'CSE',
      semester: semester.trim() || 'Sem 5',
      examYear: examYear.trim() || '2025',
      examType: examType.trim() || 'End-Sem',
      summaryTopics: summaryTopics.trim() || 'Core syllabus units & numericals',
      questionsText: questionsText.trim(),
    });
    setUploading(false);
    if (ok) {
      setShowUploadModal(false);
      setSubjectCode('');
      setSubjectName('');
      setSummaryTopics('');
      setQuestionsText('');
    }
  };

  return (
    <View>
      <StudentHeader
        title="Previous Question Papers"
        subtitle="Academic Archive · Semester Exam Prep"
        onOpenMenu={onOpenMenu}
        onToggleNotif={onToggleNotif}
      />
      <View style={styles.scroll}>
        <GradientBox colors={[COLORS.heroDark, COLORS.heroMid]} borderRadius={20} style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>PYQ Exam Bank</Text>
              <Text style={styles.heroSub}>
                Access verified previous-year semester & mid-term papers, or contribute yours for juniors.
              </Text>
            </View>
            <Text style={styles.heroEmoji}>📚</Text>
          </View>
          <View style={styles.heroBottom}>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeTxt}>{papers.length} Papers Ready</Text>
            </View>
            <TouchableOpacity
              style={styles.uploadHeroBtn}
              onPress={() => setShowUploadModal(true)}
              activeOpacity={0.85}
            >
              <Text style={styles.uploadHeroBtnTxt}>+ Upload Paper</Text>
            </TouchableOpacity>
          </View>
        </GradientBox>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.deptRow}>
          {DEPTS.map((d) => {
            const active = deptFilter === d;
            return (
              <TouchableOpacity
                key={d}
                onPress={() => setDeptFilter(d)}
                style={[styles.deptChip, active && styles.deptChipActive]}
              >
                <Text style={[styles.deptChipTxt, active && styles.deptChipTxtActive]}>{d}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TextInput
          style={styles.searchInput}
          placeholder="Search subject code, topic, or title (e.g. CS501, DBMS)..."
          placeholderTextColor={COLORS.muted}
          value={search}
          onChangeText={setSearch}
        />

        <SectionLabel text={`Question Papers (${filtered.length})`} />

        {filtered.length === 0 ? (
          <Card>
            <Text style={styles.emptyTxt}>
              No papers matched your filter. Try selecting “All” or upload a paper!
            </Text>
          </Card>
        ) : (
          filtered.map((paper) => (
            <Card key={paper.id} style={styles.paperCard}>
              <View style={styles.paperTop}>
                <Tag label={`${paper.department} · ${paper.semester}`} />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {(paper.spamReports || 0) > 0 ? (
                    <Tag label={`🚩 ${paper.spamReports} Flag`} tone="High" />
                  ) : null}
                  <Tag label={`${paper.examType} ${paper.examYear}`} tone="Resolved" />
                </View>
              </View>
              <Text style={styles.paperTitle}>{paper.title}</Text>
              <Text style={styles.paperTopics} numberOfLines={2}>
                Topics: {paper.summaryTopics}
              </Text>
              <View style={styles.paperMetaRow}>
                <Text style={styles.paperMetaTxt}>
                  By {paper.uploadedBy} · ⬇ {paper.downloads} views · {paper.questions.length} Qs
                </Text>
              </View>
              <View style={styles.paperBtnRow}>
                <AppButton
                  title="Open Paper"
                  small
                  onPress={() => openPaper(paper)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  title="Share"
                  small
                  variant="ghost"
                  onPress={() => handleSharePaper(paper)}
                />
                <AppButton
                  title="🚩 Spam"
                  small
                  variant="ghost"
                  onPress={() => flagPaperSpam(paper.id)}
                />
              </View>
            </Card>
          ))
        )}
      </View>

      {/* Full Question Paper Reader Modal */}
      <Modal
        visible={Boolean(selectedPaper)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPaper(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle} numberOfLines={2}>
                  {selectedPaper?.title}
                </Text>
                <Text style={styles.readerSub}>
                  {selectedPaper?.department} · {selectedPaper?.semester} · {selectedPaper?.examType}{' '}
                  {selectedPaper?.examYear}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedPaper(null)}>
                <Text style={styles.closeTxt}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              <View style={styles.topicBanner}>
                <Text style={styles.topicBannerLbl}>Syllabus Coverage</Text>
                <Text style={styles.topicBannerVal}>{selectedPaper?.summaryTopics}</Text>
              </View>
              {(selectedPaper?.questions || []).map((q, idx) => (
                <View key={idx} style={styles.qRow}>
                  <Text style={styles.qNum}>Q{idx + 1}.</Text>
                  <Text style={styles.qText}>{q}</Text>
                </View>
              ))}
            </ScrollView>
            <View style={styles.readerActions}>
              <AppButton
                title="Copy / Share Paper"
                small
                onPress={() => {
                  if (selectedPaper) handleSharePaper(selectedPaper);
                }}
                style={{ flex: 1 }}
              />
              <AppButton
                title="Close"
                small
                variant="ghost"
                onPress={() => setSelectedPaper(null)}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Upload Question Paper Modal */}
      <Modal
        visible={showUploadModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowUploadModal(false)}
      >
        <View style={[styles.modalBackdrop, { paddingBottom: kbHeight }]}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Contribute Question Paper</Text>
              <TouchableOpacity onPress={() => setShowUploadModal(false)}>
                <Text style={styles.closeTxt}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLbl}>Subject Code *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="CS501"
                    placeholderTextColor={COLORS.muted}
                    value={subjectCode}
                    onChangeText={setSubjectCode}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLbl}>Department</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="CSE"
                    placeholderTextColor={COLORS.muted}
                    value={department}
                    onChangeText={setDepartment}
                  />
                </View>
              </View>

              <Text style={styles.fieldLbl}>Subject Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Operating Systems"
                placeholderTextColor={COLORS.muted}
                value={subjectName}
                onChangeText={setSubjectName}
              />

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLbl}>Semester</Text>
                  <TextInput
                    style={styles.input}
                    value={semester}
                    onChangeText={setSemester}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLbl}>Year</Text>
                  <TextInput
                    style={styles.input}
                    value={examYear}
                    onChangeText={setExamYear}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLbl}>Exam Type</Text>
                  <TextInput
                    style={styles.input}
                    value={examType}
                    onChangeText={setExamType}
                  />
                </View>
              </View>

              <Text style={styles.fieldLbl}>Key Units / Topics</Text>
              <TextInput
                style={styles.input}
                placeholder="Deadlocks, Paging, Virtual Memory..."
                placeholderTextColor={COLORS.muted}
                value={summaryTopics}
                onChangeText={setSummaryTopics}
              />

              <Text style={styles.fieldLbl}>Questions (one per line) *</Text>
              <TextInput
                style={[styles.input, { minHeight: 110, textAlignVertical: 'top' }]}
                multiline
                placeholder={"Compare paging vs segmentation with hardware diagram.\nExplain Banker's algorithm with an example."}
                placeholderTextColor={COLORS.muted}
                value={questionsText}
                onChangeText={setQuestionsText}
              />

              <AppButton
                title={uploading ? 'Uploading...' : 'Publish to PYQ Bank'}
                disabled={uploading || !subjectCode.trim() || !subjectName.trim() || !questionsText.trim()}
                onPress={handleUpload}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: 14, gap: 12 },
  heroCard: { padding: 16 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroTitle: { color: '#ffffff', fontFamily: FONTS.display, fontSize: 19 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontFamily: FONTS.sans, fontSize: 12.5, marginTop: 4, lineHeight: 18 },
  heroEmoji: { fontSize: 38 },
  heroBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  countBadge: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  countBadgeTxt: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 12.5 },
  uploadHeroBtn: { backgroundColor: '#ffffff', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  uploadHeroBtnTxt: { color: COLORS.primary, fontFamily: FONTS.sansBold, fontSize: 13 },
  deptRow: { gap: 8, paddingVertical: 2 },
  deptChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  deptChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  deptChipTxt: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.ink },
  deptChipTxtActive: { color: '#ffffff' },
  searchInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  paperCard: { gap: 7 },
  paperTop: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  paperTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink },
  paperTopics: { fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted, lineHeight: 18 },
  paperMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  paperMetaTxt: { fontFamily: FONTS.sansMedium, fontSize: 11.5, color: COLORS.mutedAlt },
  paperBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  emptyTxt: { fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.muted, textAlign: 'center', paddingVertical: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    maxHeight: '88%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  modalTitle: { fontFamily: FONTS.display, fontSize: 17.5, color: COLORS.ink },
  readerSub: { fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.muted, marginTop: 2 },
  closeTxt: { fontSize: 20, color: COLORS.muted, padding: 4 },
  topicBanner: { backgroundColor: COLORS.bgSoft, borderRadius: 12, padding: 10, marginBottom: 10 },
  topicBannerLbl: { fontFamily: FONTS.sansBold, fontSize: 11.5, color: COLORS.primary, textTransform: 'uppercase' },
  topicBannerVal: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: COLORS.ink, marginTop: 2 },
  qRow: { flexDirection: 'row', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.line },
  qNum: { fontFamily: FONTS.sansBold, fontSize: 13, color: COLORS.primary, width: 28 },
  qText: { fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkDark, flex: 1, lineHeight: 20 },
  readerActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  fieldLbl: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.ink, marginBottom: 5, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    backgroundColor: '#f8fafc',
  },
  twoColRow: { flexDirection: 'row', gap: 8 },
});
