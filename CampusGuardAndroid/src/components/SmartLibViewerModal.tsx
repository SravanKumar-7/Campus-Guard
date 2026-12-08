import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS } from '../constants/theme';
import { QuestionPaper } from '../types';
import { SUPABASE_PUBLISHABLE_KEY } from '../services/api';
import {
  renderPdfPageNative,
  saveDocumentToDownloadsNative,
} from '../native/CampusNative';
import { AppButton, Tag } from './UI';

export const SMARTLIB_BRANCHES = ['All', 'CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'General'] as const;
export const SMARTLIB_UPLOAD_BRANCHES = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'General'] as const;
export const SMARTLIB_SEMESTERS = [
  'All',
  'Sem 1',
  'Sem 2',
  'Sem 3',
  'Sem 4',
  'Sem 5',
  'Sem 6',
  'Sem 7',
  'Sem 8',
] as const;
export const SMARTLIB_UPLOAD_SEMESTERS = [
  'Sem 1',
  'Sem 2',
  'Sem 3',
  'Sem 4',
  'Sem 5',
  'Sem 6',
  'Sem 7',
  'Sem 8',
] as const;
export const SMARTLIB_DOC_TYPES = ['All', 'PQP', 'Model Paper', 'Material PDF', 'PPT', 'Lab Manual'] as const;
export const SMARTLIB_UPLOAD_DOC_TYPES = ['PQP', 'Model Paper', 'Material PDF', 'PPT', 'Lab Manual'] as const;

export function inferBranchFromDepartment(department?: string): string {
  const raw = (department || '').trim().toUpperCase();
  if (!raw) return 'All';
  if (raw.includes('CSE') || raw.includes('COMPUTER')) return 'CSE';
  if (raw.includes('ECE') || raw.includes('ELECTRONICS & COMM') || raw.includes('ELECTRONICS AND COMM')) return 'ECE';
  if (raw.includes('EEE') || raw.includes('ELECTRICAL')) return 'EEE';
  if (raw.includes('MECH')) return 'MECH';
  if (raw.includes('CIVIL')) return 'CIVIL';
  if (raw === 'IT' || raw.includes('INFORMATION')) return 'IT';
  const match = SMARTLIB_UPLOAD_BRANCHES.find((b) => raw === b);
  return match || 'All';
}

export function inferSemesterFromYear(year?: string): string {
  const raw = (year || '').trim().toLowerCase();
  if (!raw) return 'All';
  if (raw.startsWith('sem')) {
    const num = raw.replace(/\D/g, '');
    return num ? `Sem ${num}` : 'All';
  }
  if (raw.includes('1st') || raw === '1') return 'Sem 1';
  if (raw.includes('2nd') || raw === '2') return 'Sem 4';
  if (raw.includes('3rd') || raw === '3') return 'Sem 5';
  if (raw.includes('4th') || raw === '4') return 'Sem 7';
  return 'All';
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Document';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isPdfDocument(paper: QuestionPaper): boolean {
  const mime = (paper.mimeType || '').toLowerCase();
  const name = (paper.fileName || '').toLowerCase();
  const data = (paper.fileData || '').toLowerCase();
  return mime.includes('pdf') || name.endsWith('.pdf') || data.startsWith('data:application/pdf');
}

export function isImageDocument(paper: QuestionPaper): boolean {
  const mime = (paper.mimeType || '').toLowerCase();
  const name = (paper.fileName || '').toLowerCase();
  const data = (paper.fileData || '').toLowerCase();
  return (
    mime.startsWith('image/') ||
    data.startsWith('data:image/') ||
    /\.(png|jpe?g|webp)$/.test(name)
  );
}

export function getDocTypeStyle(docType?: string): {
  icon: string;
  label: string;
  color: string;
  bg: string;
} {
  switch (docType) {
    case 'PQP':
      return { icon: '📝', label: 'PQP', color: '#4338ca', bg: '#eef2ff' };
    case 'Model Paper':
      return { icon: '📄', label: 'Model Paper', color: '#0369a1', bg: '#e0f2fe' };
    case 'PPT':
      return { icon: '📊', label: 'PPT Slides', color: '#b45309', bg: '#fef3c7' };
    case 'Lab Manual':
      return { icon: '🧪', label: 'Lab Manual', color: '#047857', bg: '#d1fae5' };
    default:
      return { icon: '📘', label: docType || 'Material PDF', color: '#6d28d9', bg: '#f3e8ff' };
  }
}

export const SmartLibViewerModal: React.FC<{
  paper: QuestionPaper | null;
  visible: boolean;
  onClose: () => void;
  onDownloaded?: (id: string) => void;
  onFlagSpam?: (id: string) => void;
  allowFlag?: boolean;
}> = ({ paper, visible, onClose, onDownloaded, onFlagSpam, allowFlag = false }) => {
  const [pageIndex, setPageIndex] = useState(0);
  const [pageCount, setPageCount] = useState(0);
  const [renderedUri, setRenderedUri] = useState<string | null>(null);
  const [pageDims, setPageDims] = useState<{ width: number; height: number }>({ width: 595, height: 842 });
  const [loadingPage, setLoadingPage] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedPathMsg, setSavedPathMsg] = useState<string | null>(null);

  useEffect(() => {
    setPageIndex(0);
    setPageCount(0);
    setRenderedUri(null);
    setRenderError(null);
    setSavedPathMsg(null);
  }, [paper?.id, visible]);

  useEffect(() => {
    let cancelled = false;
    if (!visible || !paper || !isPdfDocument(paper)) {
      return;
    }
    const source = paper.fileData || paper.fileUrl;
    if (!source) {
      setRenderError('No PDF file attached to this entry yet.');
      return;
    }

    setLoadingPage(true);
    setRenderError(null);
    renderPdfPageNative(source, pageIndex, SUPABASE_PUBLISHABLE_KEY)
      .then((res) => {
        if (cancelled) return;
        setPageCount(res.pageCount);
        setRenderedUri(res.imageDataUrl);
        if (res.width > 0 && res.height > 0) {
          setPageDims({ width: res.width, height: res.height });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setRenderError(err instanceof Error ? err.message : 'Unable to open PDF preview.');
      })
      .finally(() => {
        if (!cancelled) setLoadingPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [paper?.id, paper?.fileData, paper?.fileUrl, visible, pageIndex]);

  if (!paper) return null;

  const source = paper.fileData || paper.fileUrl || '';
  const isPdf = isPdfDocument(paper);
  const isImg = isImageDocument(paper);
  const badge = getDocTypeStyle(paper.docType);
  const aspectRatio = pageDims.width > 0 && pageDims.height > 0 ? pageDims.width / pageDims.height : 0.707;
  const fallbackFileName =
    paper.fileName ||
    `${paper.subjectCode || 'SmartLib'}_${paper.semester || 'Doc'}.${isPdf ? 'pdf' : 'bin'}`.replace(/\s+/g, '_');

  const handleDownload = async () => {
    if (!source) {
      Alert.alert('Unavailable', 'No downloadable file is attached to this item.');
      return;
    }
    setSaving(true);
    try {
      const res = await saveDocumentToDownloadsNative(
        fallbackFileName,
        paper.mimeType || (isPdf ? 'application/pdf' : 'application/octet-stream'),
        source,
        SUPABASE_PUBLISHABLE_KEY
      );
      onDownloaded?.(paper.id);
      const msg = `Saved ${res.fileName} to ${res.folder}`;
      setSavedPathMsg(msg);
      Alert.alert('Downloaded', msg);
    } catch (e) {
      Alert.alert('Download failed', e instanceof Error ? e.message : 'Could not save file to Downloads.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>← Back</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {paper.subjectCode} · {paper.subjectName}
            </Text>
            <Text style={styles.topSub} numberOfLines={1}>
              {badge.icon} {badge.label} · {paper.department} · {paper.semester} · {formatFileSize(paper.fileSize)}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleDownload}
            disabled={saving}
            style={[styles.dlIconBtn, saving && { opacity: 0.6 }]}
          >
            <Text style={styles.dlIconTxt}>{saving ? '⏳' : '⬇ Save'}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.infoBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
              <View style={[styles.typePill, { backgroundColor: badge.bg }]}>
                <Text style={[styles.typePillTxt, { color: badge.color }]}>
                  {badge.icon} {badge.label}
                </Text>
              </View>
              <Tag label={`${paper.department} · ${paper.semester}`} />
              <Tag label={paper.examYear} />
            </View>
            <Text style={styles.docTitle}>{paper.title}</Text>
            <Text style={styles.metaText}>
              File: {fallbackFileName} · Uploaded by {paper.uploadedBy}
            </Text>
            {paper.summaryTopics ? (
              <Text style={styles.topicsText}>Topics: {paper.summaryTopics}</Text>
            ) : null}
            {savedPathMsg ? (
              <View style={styles.savedBanner}>
                <Text style={styles.savedBannerTxt}>✅ {savedPathMsg}</Text>
              </View>
            ) : null}
          </View>

          {isPdf ? (
            <View style={styles.viewerFrame}>
              {pageCount > 0 ? (
                <View style={styles.pageControls}>
                  <TouchableOpacity
                    disabled={pageIndex <= 0 || loadingPage}
                    onPress={() => setPageIndex((p) => Math.max(0, p - 1))}
                    style={[styles.pageBtn, (pageIndex <= 0 || loadingPage) && styles.pageBtnDisabled]}
                  >
                    <Text style={styles.pageBtnTxt}>◀ Prev</Text>
                  </TouchableOpacity>
                  <Text style={styles.pageIndicator}>
                    Page {pageIndex + 1} of {pageCount}
                  </Text>
                  <TouchableOpacity
                    disabled={pageIndex >= pageCount - 1 || loadingPage}
                    onPress={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
                    style={[styles.pageBtn, (pageIndex >= pageCount - 1 || loadingPage) && styles.pageBtnDisabled]}
                  >
                    <Text style={styles.pageBtnTxt}>Next ▶</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {loadingPage ? (
                <View style={styles.loaderBox}>
                  <ActivityIndicator size="large" color={COLORS.primary} />
                  <Text style={styles.loaderTxt}>Rendering PDF page...</Text>
                </View>
              ) : renderError ? (
                <View style={styles.loaderBox}>
                  <Text style={styles.errorTxt}>{renderError}</Text>
                  {paper.fileUrl ? (
                    <AppButton
                      title="Open Document Link"
                      variant="ghost"
                      small
                      style={{ marginTop: 10 }}
                      onPress={() => Linking.openURL(paper.fileUrl!)}
                    />
                  ) : null}
                </View>
              ) : renderedUri ? (
                <View style={styles.pageSheet}>
                  <Image
                    source={{ uri: renderedUri }}
                    style={{ width: '100%', aspectRatio }}
                    resizeMode="contain"
                  />
                </View>
              ) : null}
            </View>
          ) : isImg && source ? (
            <View style={styles.viewerFrame}>
              <Image
                source={{ uri: source }}
                style={{ width: '100%', height: 420, borderRadius: 12, backgroundColor: '#ffffff' }}
                resizeMode="contain"
              />
            </View>
          ) : (
            <View style={styles.docCard}>
              <Text style={{ fontSize: 42, marginBottom: 8 }}>{badge.icon}</Text>
              <Text style={styles.docCardTitle}>{fallbackFileName}</Text>
              <Text style={styles.docCardSub}>
                {paper.mimeType || 'Study File'} · {formatFileSize(paper.fileSize)}
              </Text>
              <Text style={styles.docCardNote}>
                Tap "Download to Phone" below to save this file to your Downloads/CampusGuard folder and open it in your slides or document reader.
              </Text>
              {paper.fileUrl ? (
                <AppButton
                  title="Open External Link ↗"
                  variant="ghost"
                  small
                  style={{ marginTop: 12 }}
                  onPress={() => Linking.openURL(paper.fileUrl!)}
                />
              ) : null}
            </View>
          )}
        </ScrollView>

        <View style={styles.footerBar}>
          <AppButton
            title={saving ? 'Downloading...' : '⬇ Download to Phone'}
            disabled={saving || !source}
            style={{ flex: 1 }}
            onPress={handleDownload}
          />
          {allowFlag && onFlagSpam ? (
            <AppButton
              title="🚩 Flag"
              variant="ghost"
              onPress={() => {
                onFlagSpam(paper.id);
                Alert.alert('Reported', 'Thank you. Document flagged for coordinator review.');
              }}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f4f6fc' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#211d58',
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 14,
  },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  closeBtnTxt: { color: '#ffffff' },
  closeBtnText: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 13 },
  topTitle: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 14.5 },
  topSub: { color: 'rgba(255,255,255,0.8)', fontFamily: FONTS.sans, fontSize: 11.5, marginTop: 2 },
  dlIconBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#10b981',
  },
  dlIconTxt: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 12.5 },
  body: { padding: 14, paddingBottom: 32 },
  infoBanner: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  typePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  typePillTxt: { fontFamily: FONTS.sansBold, fontSize: 11.5 },
  docTitle: { fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.ink, marginTop: 4 },
  metaText: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.muted, marginTop: 4 },
  topicsText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: COLORS.inkDark, marginTop: 6 },
  savedBanner: {
    marginTop: 8,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  savedBannerTxt: { color: '#047857', fontFamily: FONTS.sansSemiBold, fontSize: 12 },
  viewerFrame: {
    backgroundColor: '#e9eef8',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: '#d7e0f0',
  },
  pageControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pageBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  pageBtnDisabled: { backgroundColor: '#cbd5e1' },
  pageBtnTxt: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 12.5 },
  pageIndicator: { fontFamily: FONTS.sansBold, fontSize: 13, color: COLORS.ink },
  pageSheet: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  loaderBox: {
    minHeight: 280,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#ffffff',
    borderRadius: 12,
  },
  loaderTxt: { marginTop: 10, fontFamily: FONTS.sansMedium, fontSize: 13, color: COLORS.muted },
  errorTxt: { fontFamily: FONTS.sansMedium, fontSize: 13, color: COLORS.red, textAlign: 'center' },
  docCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  docCardTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink, textAlign: 'center' },
  docCardSub: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: COLORS.muted, marginTop: 4 },
  docCardNote: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: COLORS.inkDark,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 18,
  },
  footerBar: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
});
