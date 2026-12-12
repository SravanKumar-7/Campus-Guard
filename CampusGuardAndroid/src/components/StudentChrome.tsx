import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '../constants/theme';
import { formatTime } from '../constants/campusData';
import { StudentScreen, StudentUser } from '../types';
import { useApp } from '../context/AppContext';
import { AppButton, Avatar, GradientBox, Tag, useThemeUI } from './UI';

export const StudentHeader: React.FC<{
  title: string;
  subtitle?: string;
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ title, subtitle, onOpenMenu, onToggleNotif }) => {
  const { data, setStudentScreen, setSelectedMod, setLastCreatedReportId } = useApp();
  const { colors } = useThemeUI();
  const user = (data.user as StudentUser) || { name: 'Student', photo: null };
  const unread = data.notifications.filter((n) => n.unread).length;

  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <TouchableOpacity
          onPress={onOpenMenu}
          style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.line }]}
          accessibilityLabel="Navigation Menu"
        >
          <Text style={[styles.iconBtnTxt, { color: colors.ink }]}>☰</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setStudentScreen('profile')} activeOpacity={0.8}>
          <Avatar name={user.name} photo={user.photo} size="sm" />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          {subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]} numberOfLines={1}>{subtitle}</Text> : null}
          <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      </View>

      <View style={styles.headerRight}>
        <AppButton
          title="+ Report"
          small
          onPress={() => {
            setSelectedMod('green');
            setLastCreatedReportId(null);
            setStudentScreen('form');
          }}
          style={{ marginRight: 6 }}
        />
        <TouchableOpacity
          onPress={onToggleNotif}
          style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.line }]}
          accessibilityLabel="Notifications"
        >
          <Text style={[styles.iconBtnTxt, { color: colors.ink }]}>🔔</Text>
          {unread > 0 ? (
            <View style={styles.nbadge}>
              <Text style={styles.nbadgeTxt}>{unread}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>
    </View>
  );
};

export const NotificationsModal: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { data, markNotificationRead } = useApp();
  const { colors } = useThemeUI();
  const unread = data.notifications.filter((n) => n.unread).length;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity activeOpacity={1} onPress={onClose} style={styles.modalOverlay}>
        <TouchableOpacity activeOpacity={1} style={[styles.notifCard, { backgroundColor: colors.card, borderColor: colors.line }]} onPress={() => {}}>
          <View style={styles.notifHead}>
            <Text style={[styles.notifTitle, { color: colors.ink }]}>🔔 Notifications ({unread} unread)</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {unread > 0 ? (
                <AppButton title="Mark all read" small variant="ghost" onPress={() => markNotificationRead()} />
              ) : null}
              <AppButton title="✕" small variant="ghost" onPress={onClose} />
            </View>
          </View>
          <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
            {data.notifications.map((n) => (
              <TouchableOpacity
                key={n.id}
                activeOpacity={0.85}
                onPress={() => markNotificationRead(n.id)}
                style={[
                  styles.nitem,
                  { backgroundColor: colors.surfaceMuted, borderLeftColor: colors.inkDark },
                  n.unread && { backgroundColor: colors.amberNoteBg, borderLeftColor: colors.red },
                ]}
              >
                <View style={styles.nitemTop}>
                  <Tag label={n.type} />
                  <Text style={[styles.ntime, { color: colors.muted }]}>{formatTime(n.time)}</Text>
                </View>
                <Text style={[styles.ntitle, { color: colors.ink }]}>{n.title}</Text>
                <Text style={[styles.nbody, { color: colors.muted }]}>{n.body}</Text>
                <View style={{ alignItems: 'flex-end', marginTop: 8 }}>
                  <AppButton
                    title="Okay"
                    small
                    variant={n.unread ? 'primary' : 'ghost'}
                    onPress={() => markNotificationRead(n.id)}
                  />
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

export const StudentDrawerModal: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { data, studentScreen, setStudentScreen, setSelectedMod, setLastCreatedReportId, logout } = useApp();
  const { colors } = useThemeUI();
  const insets = useSafeAreaInsets();
  const user = (data.user as StudentUser) || { name: 'Student', year: '', college: data.college.name, photo: null };

  const links: Array<{ key: StudentScreen | 'quickReport'; icon: string; label: string }> = [
    { key: 'home', icon: '🏠', label: 'Home' },
    { key: 'quickReport', icon: '📝', label: 'Report an Issue' },
    { key: 'mine', icon: '📋', label: 'My Reports' },
    { key: 'rides', icon: '🚗', label: 'Car & Bike Pool' },
    { key: 'papers', icon: '📚', label: 'SmartLib' },
    { key: 'history', icon: '🕒', label: 'Activity History' },
    { key: 'sos', icon: '🚨', label: 'Emergency SOS' },
    { key: 'walk', icon: '🚶', label: 'Safe Walk' },
    { key: 'call', icon: '📞', label: 'Safe Call' },
    { key: 'aid', icon: '🩹', label: 'First Aid Guide' },
    { key: 'care', icon: '📞', label: 'Helplines' },
    { key: 'profile', icon: '👤', label: 'Student Profile' },
    { key: 'settings', icon: '⚙️', label: 'Settings' },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.drawerBg}>
        <View
          style={[
            styles.drawerPanel,
            {
              backgroundColor: colors.card,
              paddingTop: Math.max(20, insets.top + 12),
              paddingBottom: Math.max(16, insets.bottom + 8),
            },
          ]}
        >
          <View style={styles.drawerTop}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Avatar name={user.name} photo={user.photo} size="sm" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.drawerName, { color: colors.ink }]} numberOfLines={1}>{user.name}</Text>
                <Text style={[styles.drawerYear, { color: colors.muted }]}>{user.year || 'Student'}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.iconBtn, { width: 34, height: 34, backgroundColor: colors.surfaceMuted, borderColor: colors.line }]}>
              <Text style={{ fontSize: 15, color: colors.ink }}>✕</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.drawerCollege, { color: colors.muted, borderBottomColor: colors.line }]}>{user.college || data.college.name}</Text>

          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {links.map((item) => {
              const active = studentScreen === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.drawerLink, active && { backgroundColor: colors.bgSoft }]}
                  onPress={() => {
                    onClose();
                    if (item.key === 'quickReport') {
                      setSelectedMod('green');
                      setLastCreatedReportId(null);
                      setStudentScreen('form');
                    } else {
                      setLastCreatedReportId(null);
                      setStudentScreen(item.key);
                    }
                  }}
                >
                  <Text style={{ fontSize: 17 }}>{item.icon}</Text>
                  <Text style={[styles.drawerLinkTxt, { color: active ? colors.primary : colors.ink }]}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.drawerFoot}>
            <TouchableOpacity
              style={styles.drawerLink}
              onPress={() => {
                onClose();
                logout();
              }}
            >
              <Text style={{ fontSize: 17 }}>🚪</Text>
              <Text style={[styles.drawerLinkTxt, { color: COLORS.red }]}>Log Out</Text>
            </TouchableOpacity>
          </View>
        </View>
        <TouchableOpacity style={{ flex: 1 }} onPress={onClose} />
      </View>
    </Modal>
  );
};

export const StudentBottomNav: React.FC = () => {
  const { studentScreen, setStudentScreen, setLastCreatedReportId } = useApp();
  const { colors } = useThemeUI();
  const insets = useSafeAreaInsets();

  const items: Array<{ key: StudentScreen; icon: string; label: string; isSos?: boolean }> = [
    { key: 'home', icon: '🏠', label: 'Home' },
    { key: 'mine', icon: '📋', label: 'Reports' },
    { key: 'sos', icon: '🚨', label: 'SOS', isSos: true },
    { key: 'profile', icon: '👤', label: 'Profile' },
    { key: 'care', icon: '📞', label: 'Helpline' },
  ];

  return (
    <View style={[styles.navOuter, { bottom: Math.max(10, insets.bottom + 6) }]}>
      <View style={[styles.navBar, { backgroundColor: colors.card, borderColor: colors.line }]}>
        {items.map((item) => {
          const active = studentScreen === item.key;
          if (item.isSos) {
            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.85}
                onPress={() => {
                  setLastCreatedReportId(null);
                  setStudentScreen('sos');
                }}
                style={{ flex: 1 }}
              >
                <GradientBox
                  colors={[COLORS.redBright, COLORS.redDark]}
                  borderRadius={14}
                  style={[styles.sosNavBtn, active && styles.sosNavActive]}
                >
                  <Text style={{ fontSize: 17 }}>🚨</Text>
                  <Text style={styles.sosNavTxt}>SOS</Text>
                </GradientBox>
              </TouchableOpacity>
            );
          }
          return (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.75}
              onPress={() => {
                setLastCreatedReportId(null);
                setStudentScreen(item.key);
              }}
              style={styles.navBtn}
            >
              <Text style={[styles.navIcon, { opacity: active ? 1 : 0.65 }]}>{item.icon}</Text>
              <Text style={[styles.navLabel, active && styles.navLabelActive]} numberOfLines={1}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subtitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.muted,
  },
  title: {
    fontFamily: FONTS.display,
    fontSize: 20,
    color: COLORS.ink,
    lineHeight: 24,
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
  nbadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: COLORS.red,
    minWidth: 18,
    height: 18,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  nbadgeTxt: {
    color: '#ffffff',
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  notifCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  notifHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  notifTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  nitem: {
    padding: 11,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.inkDark,
  },
  nitemUnread: {
    backgroundColor: COLORS.amberNoteBg,
    borderLeftColor: COLORS.red,
  },
  nitemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ntime: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: COLORS.muted,
  },
  ntitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 13.5,
    color: COLORS.ink,
    marginTop: 5,
  },
  nbody: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: COLORS.muted,
    marginTop: 2,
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
  drawerYear: {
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
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  drawerFoot: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.lineAlt,
  },
  navOuter: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 20,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 22,
    paddingVertical: 7,
    paddingHorizontal: 8,
    gap: 4,
    elevation: 12,
    shadowColor: '#1f2d5a',
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  navBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 12,
  },
  navIcon: {
    fontSize: 18,
    includeFontPadding: false,
  },
  navLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
    includeFontPadding: false,
  },
  navLabelActive: {
    color: COLORS.primary,
  },
  sosNavBtn: {
    width: '100%',
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  sosNavActive: {
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  sosNavTxt: {
    color: '#ffffff',
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    marginTop: 1,
    includeFontPadding: false,
  },
});
