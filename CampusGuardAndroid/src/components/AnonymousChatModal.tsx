import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../constants/theme';
import { Report } from '../types';
import { useApp } from '../context/AppContext';
import { useKeyboardHeight, useThemeUI } from './UI';

export const AnonymousChatModal: React.FC<{
  visible: boolean;
  report: Report | null;
  viewerRole: 'student' | 'coordinator';
  readOnly?: boolean;
  onClose: () => void;
}> = ({ visible, report, viewerRole, readOnly = false, onClose }) => {
  const { data, staffId, sendReportChat, refreshBootstrap } = useApp();
  const { darkMode } = useThemeUI();
  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();
  const scrollRef = useRef<any>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // Pull fresh messages every 3.5s while chat window is open (WhatsApp-like live updates)
  useEffect(() => {
    if (!visible || !report || readOnly || report.status === 'Resolved') return;
    const t = setInterval(() => {
      refreshBootstrap();
    }, 3500);
    return () => clearInterval(t);
  }, [readOnly, refreshBootstrap, report, visible]);

  useEffect(() => {
    if (visible) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 120);
    }
  }, [visible, report?.chat?.length]);

  if (!report) return null;

  const liveReport = data.reports.find((r) => r.id === report.id) || report;
  const assignedIds = liveReport.assignedIds?.length
    ? liveReport.assignedIds
    : liveReport.to && liveReport.to !== 'none'
      ? [liveReport.to]
      : [];
  const assignedStaff = assignedIds
    .map((id) => data.staff.find((s) => s.id === id))
    .filter(Boolean) as typeof data.staff;

  const isClosed = readOnly || liveReport.status === 'Resolved';
  const groupNames = ['Anonymous (Student)', ...assignedStaff.map((s) => s.n)].join(', ');
  const meCoord = data.staff.find((s) => s.id === staffId);

  const headerBg = darkMode ? '#1f2c34' : '#075e54';
  const wallBg = darkMode ? '#0b141a' : '#efeae2';
  const mineBg = darkMode ? '#005c4b' : '#dcf8c6';
  const otherBg = darkMode ? '#202c33' : '#ffffff';
  const txtMain = darkMode ? '#e9edef' : '#111b21';
  const txtSub = darkMode ? '#8696a0' : '#667781';

  const senderColor = (senderId?: string, role?: string) => {
    if (role === 'student' || senderId === 'anonymous') return '#a855f7';
    if (!senderId) return '#0284c7';
    const palette = ['#0284c7', '#be185d', '#0f766e', '#d97706'];
    let h = 0;
    for (let i = 0; i < senderId.length; i++) h += senderId.charCodeAt(i);
    return palette[h % palette.length];
  };

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean || sending || isClosed) return;
    setSending(true);
    await sendReportChat(liveReport.id, clean);
    setDraft('');
    setSending(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: wallBg, paddingBottom: Math.max(0, kbHeight) }]}>
        {/* WhatsApp Top Bar */}
        <View style={[styles.header, { backgroundColor: headerBg, paddingTop: Math.max(14, insets.top + 8) }]}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Text style={styles.backTxt}>←</Text>
          </TouchableOpacity>
          <View style={styles.avatar}>
            <Text style={{ fontSize: 18 }}>{assignedStaff.length > 1 ? '👥' : '🕶️'}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title} numberOfLines={1}>
              {viewerRole === 'student'
                ? `${assignedStaff[0]?.n || 'Subhadra Shakti'} · ${liveReport.id}`
                : `Anonymous · ${liveReport.id}`}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {groupNames}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: isClosed ? '#334155' : '#128c7e' }]}>
            <Text style={styles.statusTxt}>{isClosed ? 'Solved · Closed' : 'Live Group'}</Text>
          </View>
        </View>

        {/* Conversation Feed */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 12, paddingBottom: 18 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.systemPill, { backgroundColor: darkMode ? '#182229' : '#fff5c4' }]}>
            <Text style={[styles.systemTxt, { color: darkMode ? '#ffd279' : '#54656f' }]}>
              🕶️ Anonymous Group Chat ({assignedStaff.length + 1} members: {groupNames}). Student identity stays hidden. Messages are saved in History once resolved.
            </Text>
          </View>

          {(liveReport.chat || []).length === 0 ? (
            <View style={{ alignItems: 'center', marginTop: 40, paddingHorizontal: 20 }}>
              <Text style={{ fontSize: 34, marginBottom: 8 }}>💬</Text>
              <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: txtSub, textAlign: 'center' }}>
                No messages yet. Start the anonymous {assignedStaff.length > 1 ? '3-person group ' : ''}conversation below.
              </Text>
            </View>
          ) : (
            (liveReport.chat || []).map((m, idx) => {
              const isMine =
                viewerRole === 'student'
                  ? m.senderRole === 'student' || m.f === 'You' || m.f === 'Anonymous'
                  : m.senderId
                    ? m.senderId === staffId
                    : m.f === 'Coordinator' || m.f === meCoord?.n;

              const displaySender =
                m.senderRole === 'student' || m.f === 'You' || m.f === 'Anonymous'
                  ? 'Anonymous'
                  : m.senderName || m.f || 'Coordinator';

              const clock = m.time
                ? new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : '';

              return (
                <View
                  key={idx}
                  style={[
                    styles.bubbleWrap,
                    { alignItems: isMine ? 'flex-end' : 'flex-start' },
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      {
                        backgroundColor: isMine ? mineBg : otherBg,
                        borderTopRightRadius: isMine ? 2 : 14,
                        borderTopLeftRadius: isMine ? 14 : 2,
                      },
                    ]}
                  >
                    {!isMine ? (
                      <Text
                        style={[
                          styles.senderTag,
                          { color: senderColor(m.senderId, m.senderRole) },
                        ]}
                      >
                        {displaySender}
                      </Text>
                    ) : null}
                    <Text style={[styles.msgText, { color: txtMain }]}>{m.t}</Text>
                    <View style={styles.metaRow}>
                      <Text style={[styles.timeTxt, { color: txtSub }]}>{clock}</Text>
                      {isMine ? (
                        <Text style={{ fontSize: 11, color: '#53bdeb', marginLeft: 4 }}>✓✓</Text>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Composer or Disabled History Banner */}
        {isClosed ? (
          <View
            style={[
              styles.closedBar,
              {
                backgroundColor: darkMode ? '#1f2c34' : '#ffffff',
                paddingBottom: Math.max(12, insets.bottom + 8),
              },
            ]}
          >
            <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: txtSub, textAlign: 'center' }}>
              ✅ Report is Resolved — messaging is disabled. Chat stays saved here for viewing only.
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.composerRow,
              { paddingBottom: Math.max(10, insets.bottom + 8) },
            ]}
          >
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: darkMode ? '#2a3942' : '#ffffff',
                  color: txtMain,
                },
              ]}
              value={draft}
              onChangeText={setDraft}
              placeholder={
                viewerRole === 'student'
                  ? 'Message assigned coordinator(s) as Anonymous...'
                  : 'Message Anonymous student & group...'
              }
              placeholderTextColor={txtSub}
              multiline
            />
            <TouchableOpacity
              onPress={handleSend}
              disabled={!draft.trim() || sending}
              style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.5 }]}
            >
              <Text style={styles.sendTxt}>➤</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 10,
    elevation: 4,
  },
  backBtn: { paddingRight: 4 },
  backTxt: { color: '#ffffff', fontSize: 22, fontFamily: FONTS.sansBold },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 15.5 },
  subtitle: { color: '#d1fae5', fontFamily: FONTS.sans, fontSize: 11.5, marginTop: 1 },
  statusBadge: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4 },
  statusTxt: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 10.5 },
  systemPill: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 12,
    maxWidth: '94%',
  },
  systemTxt: { fontFamily: FONTS.sans, fontSize: 11.5, textAlign: 'center', lineHeight: 16 },
  bubbleWrap: { marginBottom: 8 },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    elevation: 1,
  },
  senderTag: { fontFamily: FONTS.sansBold, fontSize: 11.5, marginBottom: 2 },
  msgText: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 19 },
  metaRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 3 },
  timeTxt: { fontFamily: FONTS.sans, fontSize: 10.5 },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 6,
  },
  input: {
    flex: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    maxHeight: 100,
    elevation: 1,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#00a884',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  sendTxt: { color: '#ffffff', fontSize: 18, fontFamily: FONTS.sansBold },
  closedBar: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,163,184,0.25)',
  },
});
