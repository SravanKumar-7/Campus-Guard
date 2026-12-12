import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Image, Modal, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from './src/constants/theme';
import { COLLEGE_NAME } from './src/constants/campusData';
import { AppProvider, useApp } from './src/context/AppContext';
import { dialNumber } from './src/native/CampusNative';
import { AppButton, GradientBox, ImagePreviewModal, Tag, ToastBanner, useAutoScrollFocusedInput, useKeyboardHeight } from './src/components/UI';
import {
  NotificationsModal,
  StudentBottomNav,
  StudentDrawerModal,
} from './src/components/StudentChrome';
import { LandingAuthScreen } from './src/screens/LandingAuthScreen';
import { StudentHomeScreen } from './src/screens/student/StudentHomeScreen';
import { ReportFormScreen } from './src/screens/student/ReportFormAndConfirmationScreen';
import { MyReportsScreen } from './src/screens/student/MyReportsScreen';
import { SosScreen } from './src/screens/student/SosScreen';
import { SafeCallOverlay, SafeCallScreen, SafeWalkScreen } from './src/screens/student/SafeWalkAndCallScreens';
import {
  FirstAidScreen,
  HelplinesScreen,
  StudentProfileScreen,
} from './src/screens/student/AidHelplineProfileScreens';
import { RidePoolScreen } from './src/screens/student/RidePoolScreen';
import { QuestionPapersScreen } from './src/screens/student/QuestionPapersScreen';
import { StudentHistoryScreen } from './src/components/ActivityHistoryView';
import { StudentSettingsScreen } from './src/components/SettingsScreen';
import { CoordinatorDashboardScreen } from './src/screens/admin/CoordinatorDashboardScreen';
import { AdminDashboardScreen } from './src/screens/admin/AdminDashboardScreen';

const RootShell: React.FC = () => {
  const {
    ready,
    role,
    studentScreen,
    setStudentScreen,
    coordPane,
    setCoordPane,
    adminPane,
    setAdminPane,
    callState,
    toastMsg,
    previewPhoto,
    setPreviewPhoto,
    activeEmergencyPopup,
    dismissEmergencyPopup,
    refreshBootstrap,
    showToast,
    availableUpdate,
    applyingUpdate,
    dismissAppUpdate,
    applyAvailableUpdate,
    darkMode,
    themeColors,
  } = useApp();

  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<any>(null);
  const currentScrollYRef = useRef<number>(0);
  const scrollOffsetsRef = useRef<Record<string, number>>({});
  const prevRoleRef = useRef<string | null>(role);
  const scrollFocusedIntoView = useAutoScrollFocusedInput(scrollRef, currentScrollYRef, kbHeight);

  useEffect(() => {
    if (!ready) return;
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim, ready]);

  useEffect(() => {
    if (prevRoleRef.current !== role) {
      prevRoleRef.current = role;
      scrollOffsetsRef.current = {};
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    if (studentScreen === 'form') {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    const targetY = scrollOffsetsRef.current[studentScreen] || 0;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: targetY, animated: false });
    }, 24);
    return () => clearTimeout(timer);
  }, [studentScreen, role]);

  const handleRefresh = async () => {
    setRefreshing(true);
    const ok = await refreshBootstrap();
    setRefreshing(false);
    showToast(ok ? 'Synced live updates' : 'Offline — showing local data');
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpen) {
        setMenuOpen(false);
        return true;
      }
      if (notifOpen) {
        setNotifOpen(false);
        return true;
      }
      if (previewPhoto) {
        setPreviewPhoto(null);
        return true;
      }
      if (role === 'student' && studentScreen !== 'home') {
        setStudentScreen('home');
        return true;
      }
      if (role === 'coordinator' && coordPane !== 'inbox') {
        setCoordPane('inbox');
        return true;
      }
      if (role === 'admin' && adminPane !== 'overview') {
        setAdminPane('overview');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [
    menuOpen,
    notifOpen,
    previewPhoto,
    role,
    studentScreen,
    coordPane,
    adminPane,
    setPreviewPhoto,
    setStudentScreen,
    setCoordPane,
    setAdminPane,
  ]);

  const renderStudentContent = () => {
    const props = {
      onOpenMenu: () => setMenuOpen(true),
      onToggleNotif: () => setNotifOpen((v) => !v),
    };
    switch (studentScreen) {
      case 'form':
        return <ReportFormScreen />;
      case 'mine':
        return <MyReportsScreen {...props} />;
      case 'sos':
        return <SosScreen {...props} />;
      case 'walk':
        return <SafeWalkScreen {...props} />;
      case 'call':
        return <SafeCallScreen {...props} />;
      case 'aid':
        return <FirstAidScreen {...props} />;
      case 'care':
        return <HelplinesScreen {...props} />;
      case 'rides':
        return <RidePoolScreen {...props} />;
      case 'papers':
        return <QuestionPapersScreen {...props} />;
      case 'history':
        return <StudentHistoryScreen {...props} />;
      case 'settings':
        return <StudentSettingsScreen {...props} />;
      case 'profile':
        return <StudentProfileScreen {...props} />;
      case 'home':
      default:
        return <StudentHomeScreen {...props} />;
    }
  };

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: '#211D58' }} />;
  }

  return (
    <Animated.View style={[styles.root, { backgroundColor: themeColors.bg, opacity: fadeAnim }]}>
      <StatusBar barStyle={darkMode ? 'light-content' : 'dark-content'} />

      {!role ? (
        <LandingAuthScreen />
      ) : role === 'coordinator' ? (
        <CoordinatorDashboardScreen />
      ) : role === 'admin' ? (
        <AdminDashboardScreen />
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            scrollEventThrottle={16}
            onScroll={(e) => {
              const y = e.nativeEvent.contentOffset.y;
              currentScrollYRef.current = y;
              if (studentScreen !== 'form') {
                scrollOffsetsRef.current[studentScreen] = y;
              }
            }}
            onTouchEnd={() => {
              if (kbHeight > 0) setTimeout(scrollFocusedIntoView, 140);
            }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[themeColors.primary]} />}
            contentContainerStyle={{
              padding: 14,
              paddingTop: Math.max(14, insets.top + 8),
              paddingBottom: Math.max(115, insets.bottom + 98) + kbHeight,
            }}
            keyboardShouldPersistTaps="handled"
          >
            {renderStudentContent()}
          </ScrollView>

          {callState !== 'ring' && callState !== 'talk' ? <StudentBottomNav /> : null}
          <StudentDrawerModal visible={menuOpen} onClose={() => setMenuOpen(false)} />
          <NotificationsModal visible={notifOpen} onClose={() => setNotifOpen(false)} />
          <SafeCallOverlay />
        </View>
      )}

      <ToastBanner message={toastMsg} />
      <ImagePreviewModal uri={previewPhoto} onClose={() => setPreviewPhoto(null)} />

      <Modal
        visible={Boolean(availableUpdate)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (availableUpdate && !availableUpdate.forceUpdate && !applyingUpdate) dismissAppUpdate();
        }}
      >
        <View style={styles.emergBackdrop}>
          <View style={[styles.emergCard, { borderColor: COLORS.primary }]}>
            <GradientBox colors={[COLORS.heroDark, COLORS.primary]} borderRadius={16} style={styles.emergHeader}>
              <Text style={styles.emergBadge}>
                {availableUpdate?.kind === 'ota' ? '⚡ INSTANT LIVE UPDATE READY' : '🆕 APP UPDATE AVAILABLE'}
              </Text>
              <Text style={styles.emergTitle}>CampusGuard v{availableUpdate?.versionName}</Text>
              <Text style={styles.emergLoc}>
                {availableUpdate?.kind === 'ota'
                  ? 'Applies directly inside the app — no APK reinstall needed'
                  : 'Tap below to download and install the new version'}
              </Text>
            </GradientBox>
            <View style={styles.emergBody}>
              {availableUpdate?.notes ? <Text style={styles.emergDesc}>{availableUpdate.notes}</Text> : null}
              <AppButton
                title={
                  applyingUpdate
                    ? 'Applying Update...'
                    : availableUpdate?.kind === 'ota'
                      ? '⚡ Apply Update Now'
                      : 'Download & Install Update'
                }
                disabled={applyingUpdate}
                onPress={applyAvailableUpdate}
              />
              {!availableUpdate?.forceUpdate && !applyingUpdate ? (
                <AppButton title="Later" variant="ghost" onPress={dismissAppUpdate} />
              ) : null}
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(activeEmergencyPopup)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (activeEmergencyPopup) dismissEmergencyPopup(activeEmergencyPopup.id);
        }}
      >
        <View style={styles.emergBackdrop}>
          <View style={styles.emergCard}>
            <GradientBox colors={[COLORS.red, '#dc2626']} borderRadius={16} style={styles.emergHeader}>
              <Text style={styles.emergBadge}>🚨 CAMPUS EMERGENCY ALERT</Text>
              <Text style={styles.emergTitle}>{activeEmergencyPopup?.title}</Text>
              <Text style={styles.emergLoc}>📍 {activeEmergencyPopup?.loc}</Text>
            </GradientBox>
            <View style={styles.emergBody}>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Tag label={`${activeEmergencyPopup?.reportCount || 1} Crowd Reports`} tone="High" />
                <Tag
                  label={
                    activeEmergencyPopup?.verifiedBy === 'AI_EVIDENCE_ENGINE'
                      ? `🤖 AI Verified Real (${activeEmergencyPopup.aiConfidence}%)`
                      : '🛡️ Admin Approved'
                  }
                  tone="Low"
                />
              </View>
              <Text style={styles.emergDesc}>{activeEmergencyPopup?.description}</Text>
              {activeEmergencyPopup?.aiReason ? (
                <Text style={styles.emergReason}>{activeEmergencyPopup.aiReason}</Text>
              ) : null}
              {activeEmergencyPopup?.mediaUrl && !activeEmergencyPopup.mediaUrl.startsWith('data:video') ? (
                <Image
                  source={{ uri: activeEmergencyPopup.mediaUrl }}
                  style={styles.emergImg}
                  resizeMode="cover"
                />
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                <AppButton title="📞 Call 112" small variant="red" onPress={() => dialNumber('112')} style={{ flex: 1 }} />
                <AppButton title="🚑 108" small variant="dark" onPress={() => dialNumber('108')} style={{ flex: 1 }} />
              </View>
              <AppButton
                title="Acknowledge Alert"
                variant="ghost"
                onPress={() => activeEmergencyPopup && dismissEmergencyPopup(activeEmergencyPopup.id)}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  splashLogo: {
    width: 86,
    height: 86,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  splashTitle: {
    fontFamily: FONTS.display,
    fontSize: 32,
    color: '#ffffff',
  },
  splashSub: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: '#d9d8ff',
    marginTop: 4,
    textAlign: 'center',
  },
  emergBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    padding: 18,
  },
  emergCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 10,
    borderWidth: 2,
    borderColor: '#fca5a5',
  },
  emergHeader: {
    padding: 14,
  },
  emergBadge: {
    fontFamily: FONTS.sansBold,
    fontSize: 11.5,
    color: '#fee2e2',
    letterSpacing: 0.7,
  },
  emergTitle: {
    fontFamily: FONTS.display,
    fontSize: 20,
    color: '#ffffff',
    marginTop: 4,
  },
  emergLoc: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: '#fff1f2',
    marginTop: 2,
  },
  emergBody: {
    padding: 10,
    gap: 8,
  },
  emergDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.inkDark,
    lineHeight: 19,
  },
  emergReason: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.green,
    backgroundColor: COLORS.greenBg,
    borderRadius: 10,
    padding: 8,
  },
  emergImg: {
    width: '100%',
    height: 150,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
  },
});
