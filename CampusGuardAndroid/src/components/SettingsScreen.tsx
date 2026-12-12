import React, { useEffect, useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { FONTS } from '../constants/theme';
import { APP_VERSION_CODE, APP_VERSION_NAME } from '../constants/campusData';
import { useApp } from '../context/AppContext';
import {
  getOtaInfo,
  requestNotificationPermission,
  requestSosPermissions,
  showLocalNotification,
} from '../native/CampusNative';
import { StudentHeader } from './StudentChrome';
import { AppButton, Card, GradientBox, SectionLabel, SwitchRow, Tag, useThemeUI } from './UI';

export const SettingsContentPanel: React.FC<{
  onOpenHistory?: () => void;
  onOpenProfile?: () => void;
}> = ({ onOpenHistory, onOpenProfile }) => {
  const {
    role,
    online,
    data,
    otaVersion,
    darkMode,
    toggleDarkMode,
    liveLocation,
    toggleLiveLocation,
    anonDefault,
    toggleAnonDefault,
    callAlertFriends,
    toggleCallAlertFriends,
    checkAppUpdate,
    refreshBootstrap,
    clearLocalCache,
    logout,
    showToast,
  } = useApp();

  const { colors } = useThemeUI();
  const [binaryCode, setBinaryCode] = useState(APP_VERSION_CODE);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    getOtaInfo()
      .then((info) => {
        if (info.binaryVersionCode > 0) setBinaryCode(info.binaryVersionCode);
      })
      .catch(() => {});
  }, []);

  const handlePermissions = async () => {
    const [sosRes, notifOk] = await Promise.all([
      requestSosPermissions(),
      requestNotificationPermission(),
    ]);
    showToast(
      `Permissions — GPS: ${sosRes.location ? 'On' : 'Off'}, SMS: ${sosRes.sms ? 'On' : 'Off'}, Alerts: ${
        notifOk ? 'On' : 'Off'
      }`
    );
  };

  return (
    <View>
      <GradientBox colors={[colors.heroDark, colors.primary]} borderRadius={22} style={styles.hero}>
        <Text style={styles.heroEyebrow}>CAMPUSGUARD SETTINGS</Text>
        <Text style={styles.heroTitle}>App Preferences &amp; Info</Text>
        <Text style={styles.heroSub}>
          Switch between Light &amp; Dark theme, manage live safety alerts, check cloud updates, and view app version info.
        </Text>
      </GradientBox>

      <SectionLabel text="Appearance & Theme" />
      <Card>
        <View style={styles.themeGrid}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => toggleDarkMode(false)}
            style={[
              styles.themeTile,
              {
                borderColor: !darkMode ? colors.primary : colors.line,
                backgroundColor: !darkMode ? colors.bgSoft : colors.surfaceMuted,
              },
            ]}
          >
            <Text style={{ fontSize: 22 }}>☀️</Text>
            <Text style={[styles.themeTileTxt, { color: colors.ink }]}>Light Mode</Text>
            {!darkMode ? <Tag label="Active" tone="Low" /> : null}
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => toggleDarkMode(true)}
            style={[
              styles.themeTile,
              {
                borderColor: darkMode ? colors.primary : colors.line,
                backgroundColor: darkMode ? colors.bgSoft : colors.surfaceMuted,
              },
            ]}
          >
            <Text style={{ fontSize: 22 }}>🌙</Text>
            <Text style={[styles.themeTileTxt, { color: colors.ink }]}>Dark Mode</Text>
            {darkMode ? <Tag label="Active" tone="Low" /> : null}
          </TouchableOpacity>
        </View>

        <SwitchRow
          title="Dark Mode"
          subtitle="Use dark surfaces across dashboards, forms, SmartLib, and History"
          value={darkMode}
          onValueChange={(v) => toggleDarkMode(v)}
        />
      </Card>

      <SectionLabel text="Safety, Location & Notifications" />
      <Card>
        {role === 'student' ? (
          <>
            <SwitchRow
              title="Live Location Sharing"
              subtitle="Keeps a pinned notification active while sharing live location; pauses & alerts you if internet drops"
              value={liveLocation}
              onValueChange={toggleLiveLocation}
            />
            <SwitchRow
              title="Anonymous Default (Subhadra Shakti)"
              subtitle="Hide your identity by default when reporting inside Subhadra Shakti"
              value={anonDefault}
              onValueChange={toggleAnonDefault}
            />
            <SwitchRow
              title="Safe Call Trusted Alert"
              subtitle="Automatically alert trusted contacts when Safe Call is triggered"
              value={callAlertFriends}
              onValueChange={toggleCallAlertFriends}
            />
          </>
        ) : null}

        <View style={styles.btnStack}>
          <AppButton
            title="⚡ Grant GPS, SMS & Notification Permissions"
            small
            variant="ghost"
            onPress={handlePermissions}
          />
          <AppButton
            title="🔔 Send Test Notification"
            small
            variant="ghost"
            onPress={() => {
              showLocalNotification(
                '🔔 CampusGuard Alerts Ready',
                'Push notifications and file download alerts are working cleanly on this phone.',
                false
              );
              showToast('Test notification sent');
            }}
          />
        </View>
      </Card>

      <SectionLabel text="Version Information & Updates" />
      <Card>
        {[
          ['App Version', `v${APP_VERSION_NAME} (Build ${binaryCode})`],
          ['Cloud Live Update', otaVersion > 0 ? `OTA #${otaVersion} Active` : 'Built-in Release'],
          ['Sync Status', online ? 'Connected to CampusGuard Cloud' : 'Offline Cache Mode'],
          ['Institution', `${data.college.name} (${data.college.code})`],
          ['Role', role ? role.toUpperCase() : 'Guest'],
        ].map(([k, v], idx, arr) => (
          <View
            key={k}
            style={[
              styles.infoRow,
              { borderBottomColor: colors.line },
              idx === arr.length - 1 && { borderBottomWidth: 0 },
            ]}
          >
            <Text style={[styles.infoKey, { color: colors.muted }]}>{k}</Text>
            <Text style={[styles.infoVal, { color: colors.ink }]} numberOfLines={1}>
              {v}
            </Text>
          </View>
        ))}

        <View style={styles.rowBtns}>
          <AppButton
            title="🔄 Check Update"
            small
            style={{ flex: 1 }}
            onPress={() => checkAppUpdate(true)}
          />
          {role ? (
            <AppButton
              title={syncing ? 'Syncing...' : '☁️ Sync Now'}
              small
              variant="ghost"
              style={{ flex: 1 }}
              disabled={syncing}
              onPress={async () => {
                setSyncing(true);
                const ok = await refreshBootstrap();
                setSyncing(false);
                showToast(ok ? 'Synced with cloud database' : 'Offline — could not reach server');
              }}
            />
          ) : null}
        </View>
      </Card>

      <SectionLabel text="Quick Shortcuts & Data" />
      <Card>
        <View style={styles.btnStack}>
          {onOpenHistory ? (
            <AppButton title="🕒 Open Full Activity History" small variant="ghost" onPress={onOpenHistory} />
          ) : null}
          {onOpenProfile ? (
            <AppButton title="👤 Open My Profile" small variant="ghost" onPress={onOpenProfile} />
          ) : null}
          <AppButton
            title="🗑️ Clear Offline Cache"
            small
            variant="ghost"
            onPress={() => {
              Alert.alert('Clear Offline Cache?', 'Saved offline reports will refresh from cloud on next sync.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', onPress: () => clearLocalCache() },
              ]);
            }}
          />
          {role ? (
            <AppButton
              title="🚪 Log Out"
              small
              variant="red"
              onPress={logout}
            />
          ) : null}
        </View>
      </Card>
    </View>
  );
};

export const StudentSettingsScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const { setStudentScreen } = useApp();
  return (
    <View>
      <StudentHeader
        title="Settings"
        subtitle="THEME, SAFETY & APP INFO"
        onOpenMenu={onOpenMenu}
        onToggleNotif={onToggleNotif}
      />
      <SettingsContentPanel
        onOpenHistory={() => setStudentScreen('history')}
        onOpenProfile={() => setStudentScreen('profile')}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  hero: { padding: 18, marginBottom: 6 },
  heroEyebrow: { color: '#c7d2fe', fontFamily: FONTS.sansBold, fontSize: 10.5, letterSpacing: 1 },
  heroTitle: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 20, marginTop: 4 },
  heroSub: { color: '#e2e8f0', fontFamily: FONTS.sans, fontSize: 12.5, marginTop: 4, lineHeight: 18 },
  themeGrid: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  themeTile: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  themeTileTxt: { fontFamily: FONTS.sansBold, fontSize: 13.5 },
  btnStack: { gap: 8, marginTop: 10 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  infoKey: { fontFamily: FONTS.sans, fontSize: 13 },
  infoVal: { fontFamily: FONTS.sansBold, fontSize: 13, flex: 1, textAlign: 'right' },
  rowBtns: { flexDirection: 'row', gap: 10, marginTop: 12 },
});
