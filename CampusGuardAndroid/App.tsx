import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from './src/constants/theme';
import { COLLEGE_NAME } from './src/constants/campusData';
import { AppProvider, useApp } from './src/context/AppContext';
import { GradientBox, ImagePreviewModal, ToastBanner } from './src/components/UI';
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
  } = useApp();

  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const scrollRef = useRef<any>(null);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      Animated.timing(splashOpacity, {
        toValue: 0,
        duration: 380,
        useNativeDriver: true,
      }).start(() => setSplashDone(true));
    }, 800);
    return () => clearTimeout(t);
  }, [ready, splashOpacity]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [studentScreen, role]);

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
      case 'profile':
        return <StudentProfileScreen {...props} />;
      case 'home':
      default:
        return <StudentHomeScreen {...props} />;
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />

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
            contentContainerStyle={{
              padding: 14,
              paddingTop: Math.max(14, insets.top + 8),
              paddingBottom: Math.max(115, insets.bottom + 98),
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

      {!splashDone ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: splashOpacity, zIndex: 200 }]}>
          <GradientBox colors={['#211d58', '#4f46e5', '#7c3aed']} style={styles.splash}>
            <View style={styles.splashLogo}>
              <Text style={{ fontSize: 44 }}>🛡️</Text>
            </View>
            <Text style={styles.splashTitle}>CampusGuard</Text>
            <Text style={styles.splashSub}>{COLLEGE_NAME}</Text>
          </GradientBox>
        </Animated.View>
      ) : null}
    </View>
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
});
