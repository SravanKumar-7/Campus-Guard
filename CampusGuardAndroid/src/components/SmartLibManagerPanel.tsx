import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../constants/theme';
import { QuestionPaper } from '../types';
import { useApp } from '../context/AppContext';
import { pickSmartLibDocument } from '../native/CampusNative';
import {
  SMARTLIB_BRANCHES,
  SMARTLIB_SEMESTERS,
  SMARTLIB_UPLOAD_BRANCHES,
  SMARTLIB_UPLOAD_DOC_TYPES,
  SMARTLIB_UPLOAD_SEMESTERS,
  SmartLibViewerModal,
  formatFileSize,
  getDocTypeStyle,
} from './SmartLibViewerModal';
import { AppButton, Card, SectionLabel, Tag, useKeyboardHeight, useThemeUI } from './UI';

export const SmartLibManagerPanel: React.FC<{ readOnly?: boolean }> = ({ readOnly = false }) => {
  const {
    data,
    uploadQuestionPaper,
    deleteQuestionPaper,
    downloadQuestionPaper,
  } = useApp();

  const kbHeight = useKeyboardHeight();
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [branchFilter, setBranchFilter] = useState('All');
  const [semFilter, setSemFilter] = useState('All');
  const [showUpload, setShowUpload] = useState(false);

  const [subjectCode, setSubjectCode] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [department, setDepartment] = useState<string>('CSE');
  const [semester, setSemester] = useState<string>('Sem 5');
  const [docType, setDocType] = useState<string>('PQP');
  const [examYear, setExamYear] = useState('2025');
  const [summaryTopics, setSummaryTopics] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [pickedFile, setPickedFile] = useState<{
    name: string;
    mimeType: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<QuestionPaper | null>(null);

  const docs = data.questionPapers || [];

  const filtered = useMemo(() => {
    return docs.filter((d) => {
      if (branchFilter !== 'All' && d.department.toUpperCase() !== branchFilter.toUpperCase()) {
        return false;
      }
      if (semFilter !== 'All' && d.semester.toLowerCase() !== semFilter.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [docs, branchFilter, semFilter]);

  const handlePickFile = async () => {
    try {
      const picked = await pickSmartLibDocument();
      if (picked) {
        setPickedFile(picked);
      }
    } catch (e) {
      Alert.alert('File Pick Failed', e instanceof Error ? e.message : 'Unable to attach file.');
    }
  };

  const handleUpload = async () => {
    if (!subjectCode.trim() || !subjectName.trim()) {
      Alert.alert('Missing Details', 'Enter Subject Code and Subject Name.');
      return;
    }
    if (!pickedFile && !fileUrl.trim()) {
      Alert.alert('Missing File', 'Attach a PDF / PPT / Document from your phone or paste a document URL.');
      return;
    }
    setUploading(true);
    const ok = await uploadQuestionPaper({
      subjectCode: subjectCode.trim().toUpperCase(),
      subjectName: subjectName.trim(),
      department,
      semester,
      examYear: examYear.trim() || '2025',
      examType: docType,
      docType,
      fileName: pickedFile?.name || `${subjectCode.trim().toUpperCase()}_${semester.replace(/\s+/g, '')}.pdf`,
      mimeType: pickedFile?.mimeType || 'application/pdf',
      fileSize: pickedFile?.size || 0,
      fileUrl: fileUrl.trim() || undefined,
      fileData: pickedFile?.dataUrl,
      summaryTopics: summaryTopics.trim() || `${subjectName.trim()} (${docType})`,
    });
    setUploading(false);
    if (ok) {
      setShowUpload(false);
      setSubjectCode('');
      setSubjectName('');
      setSummaryTopics('');
      setFileUrl('');
      setPickedFile(null);
      Alert.alert('Published to SmartLib', 'Material is now available to students in that Branch & Semester.');
    } else {
      Alert.alert('Upload Failed', 'Unable to upload SmartLib material. Please check your connection.');
    }
  };

  const confirmDelete = (doc: QuestionPaper) => {
    Alert.alert('Delete Material?', `Remove "${doc.title}" from SmartLib?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteQuestionPaper(doc.id),
      },
    ]);
  };

  return (
    <View>
      <Card style={styles.headerCard}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.eb}>STAFF &amp; ADMIN DOCUMENT HUB</Text>
            <Text style={styles.title}>📚 SmartLib Materials Manager</Text>
            <Text style={styles.sub}>
              Upload PQP, Model Papers, Notes PDFs, PPT slides, and Lab Manuals per Branch &amp; Semester. Students can view &amp; download directly inside the app.
            </Text>
          </View>
          {!readOnly ? <AppButton title="+ Upload" small onPress={() => setShowUpload(true)} /> : <Tag label="View & Download Only" />}
        </View>
      </Card>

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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        {SMARTLIB_SEMESTERS.map((s) => {
          const active = semFilter === s;
          return (
            <TouchableOpacity
              key={s}
              style={[styles.chip, active && styles.chipActiveAlt]}
              onPress={() => setSemFilter(s)}
            >
              <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{s}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <SectionLabel text={`${filtered.length} SmartLib Materials`} />

      {filtered.length === 0 ? (
        <Card>
          <Text style={styles.muted}>No documents for {branchFilter} · {semFilter} yet. Tap "+ Upload" to publish one.</Text>
        </Card>
      ) : (
        filtered.map((doc) => {
          const badge = getDocTypeStyle(doc.docType);
          return (
            <Card key={doc.id} style={{ marginBottom: 10 }}>
              <View style={styles.rowWrap}>
                <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.typeBadgeTxt, { color: badge.color }]}>
                    {badge.icon} {badge.label}
                  </Text>
                </View>
                <Tag label={`${doc.department} · ${doc.semester}`} />
                <Tag label={doc.examYear} />
              </View>
              <Text style={styles.docTitle}>{doc.title}</Text>
              <Text style={styles.muted}>
                {doc.fileName || `${doc.subjectCode}.pdf`} · {formatFileSize(doc.fileSize)} · ⬇ {doc.downloads}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <AppButton
                  title="👁 Preview PDF / Doc"
                  small
                  style={{ flex: 1 }}
                  onPress={() => setPreviewDoc(doc)}
                />
                {!readOnly ? (
                  <AppButton
                    title="🗑️ Delete"
                    small
                    variant="ghost"
                    onPress={() => confirmDelete(doc)}
                  />
                ) : null}
              </View>
            </Card>
          );
        })
      )}

      <Modal visible={showUpload} transparent animationType="slide" onRequestClose={() => setShowUpload(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { marginBottom: Math.max(0, kbHeight * 0.25) }]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={[styles.rowBetween, { marginBottom: 10 }]}>
                <Text style={styles.modalTitle}>📤 Upload SmartLib Material</Text>
                <TouchableOpacity onPress={() => setShowUpload(false)}>
                  <Text style={{ fontSize: 18, color: COLORS.muted }}>✕</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.pickerBox} onPress={handlePickFile}>
                <Text style={styles.pickerTitle}>
                  {pickedFile ? `✅ ${pickedFile.name}` : '📎 Pick PDF, PPT, Doc, or Image File'}
                </Text>
                <Text style={styles.pickerSub}>
                  {pickedFile
                    ? `${pickedFile.mimeType} · ${formatFileSize(pickedFile.size)} (Tap to replace)`
                    : 'Choose study material from phone storage (up to 4 MB)'}
                </Text>
              </TouchableOpacity>

              <Text style={styles.fieldLabel}>Material Type</Text>
              <View style={styles.rowWrap}>
                {SMARTLIB_UPLOAD_DOC_TYPES.map((dt) => (
                  <TouchableOpacity
                    key={dt}
                    style={[styles.miniChip, docType === dt && styles.miniChipActive]}
                    onPress={() => setDocType(dt)}
                  >
                    <Text style={[styles.miniChipTxt, docType === dt && styles.miniChipTxtActive]}>{dt}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Branch</Text>
              <View style={styles.rowWrap}>
                {SMARTLIB_UPLOAD_BRANCHES.map((b) => (
                  <TouchableOpacity
                    key={b}
                    style={[styles.miniChip, department === b && styles.miniChipActive]}
                    onPress={() => setDepartment(b)}
                  >
                    <Text style={[styles.miniChipTxt, department === b && styles.miniChipTxtActive]}>{b}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Semester</Text>
              <View style={styles.rowWrap}>
                {SMARTLIB_UPLOAD_SEMESTERS.map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.miniChip, semester === s && styles.miniChipActive]}
                    onPress={() => setSemester(s)}
                  >
                    <Text style={[styles.miniChipTxt, semester === s && styles.miniChipTxtActive]}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput
                  value={subjectCode}
                  onChangeText={setSubjectCode}
                  placeholder="Code (e.g. CS501)"
                  placeholderTextColor={COLORS.muted}
                  style={[styles.input, { flex: 1 }]}
                />
                <TextInput
                  value={examYear}
                  onChangeText={setExamYear}
                  placeholder="Year (2025)"
                  placeholderTextColor={COLORS.muted}
                  style={[styles.input, { width: 100 }]}
                />
              </View>

              <TextInput
                value={subjectName}
                onChangeText={setSubjectName}
                placeholder="Subject / Material Name (e.g. Operating Systems Unit 1-3)"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              <TextInput
                value={summaryTopics}
                onChangeText={setSummaryTopics}
                placeholder="Key chapters or topics covered (optional)"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              <TextInput
                value={fileUrl}
                onChangeText={setFileUrl}
                placeholder="Or paste HTTPS document link (optional if file attached)"
                placeholderTextColor={COLORS.muted}
                autoCapitalize="none"
                style={styles.input}
              />

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <AppButton title="Cancel" variant="ghost" style={{ flex: 1 }} onPress={() => setShowUpload(false)} />
                <AppButton
                  title={uploading ? 'Publishing...' : 'Publish Material'}
                  disabled={uploading}
                  style={{ flex: 1 }}
                  onPress={handleUpload}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <SmartLibViewerModal
        paper={previewDoc}
        visible={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        onDownloaded={(id) => downloadQuestionPaper(id)}
      />
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  headerCard: { marginBottom: 12, borderLeftWidth: 5, borderLeftColor: '#0f766e' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  eb: { fontFamily: FONTS.sansBold, fontSize: 10.5, letterSpacing: 1, color: '#0f766e' },
  title: { fontFamily: FONTS.sansBold, fontSize: 17, color: COLORS.ink, marginTop: 2 },
  sub: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.muted, marginTop: 4, lineHeight: 17 },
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
  muted: { fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted },
  typeBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  typeBadgeTxt: { fontFamily: FONTS.sansBold, fontSize: 11.5 },
  docTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: COLORS.ink, marginBottom: 4 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    maxHeight: '90%',
  },
  modalTitle: { fontFamily: FONTS.sansBold, fontSize: 17, color: COLORS.ink },
  pickerBox: {
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    backgroundColor: '#eef2ff',
    padding: 14,
    marginBottom: 12,
  },
  pickerTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.primary },
  pickerSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.inkDark, marginTop: 3 },
  fieldLabel: { fontFamily: FONTS.sansBold, fontSize: 11.5, color: COLORS.muted, marginBottom: 6, marginTop: 4 },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#d7def0',
    backgroundColor: '#f8fafc',
  },
  miniChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  miniChipTxt: { fontFamily: FONTS.sansSemiBold, fontSize: 11.5, color: COLORS.inkDark },
  miniChipTxtActive: { color: '#ffffff' },
  input: {
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#dfe4f2',
    backgroundColor: '#fafbff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    marginBottom: 8,
  },
});
