import React, { useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import { formatPhone, formatTime } from '../../constants/campusData';
import { StudentUser } from '../../types';
import { useApp } from '../../context/AppContext';
import { dialNumber, openMapsLocation } from '../../native/CampusNative';
import { AppButton, Card, GradientBox, useThemeUI } from '../../components/UI';
import { requestSosPermissions } from '../../native/CampusNative';
import { StudentHeader } from '../../components/StudentChrome';

export const SosScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    lastSos,
    liveLocation,
    toggleLiveLocation,
    triggerSos,
    resendSosLocation,
    resolveSos,
    addContact,
    deleteContact,
  } = useApp();

  const user = (data.user as StudentUser) || { name: 'Student' };
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [name, setName] = useState('');
  const [rel, setRel] = useState('Parent');
  const [phone, setPhone] = useState('');
  const [holding, setHolding] = useState(false);

  const holdAnim = useRef(new Animated.Value(0)).current;
  const holdTimer = useRef<any>(null);

  const startHold = () => {
    setHolding(true);
    holdAnim.setValue(0);
    Animated.timing(holdAnim, {
      toValue: 1,
      duration: 1500,
      useNativeDriver: false,
    }).start();
    holdTimer.current = setTimeout(() => {
      setHolding(false);
      holdAnim.setValue(0);
      triggerSos('S');
    }, 1500);
  };

  const cancelHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    setHolding(false);
    holdAnim.stopAnimation();
    holdAnim.setValue(0);
  };

  const fillHeight = holdAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const relOptions = ['Parent', 'Mother', 'Father', 'Friend', 'Faculty', 'Guardian'];

  return (
    <View>
      <StudentHeader
        title="Emergency assistance"
        subtitle="CAMPUS SAFETY CENTRE"
        onOpenMenu={onOpenMenu}
        onToggleNotif={onToggleNotif}
      />

      <GradientBox colors={['#25235d', '#4c42bd', '#6c42d9']} borderRadius={24} style={styles.introCard}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <View style={styles.livePill}>
            <View style={styles.liveDot} />
            <Text style={styles.livePillTxt}>SAFETY SUPPORT</Text>
          </View>
          <Text style={styles.introH1}>Help is one tap away.</Text>
          <Text style={styles.introP}>
            Use SOS to create an emergency record, share your live GPS location, and alert campus security & trusted contacts.
          </Text>
        </View>
        <View style={styles.shieldBox}>
          <Text style={{ fontSize: 28, color: '#ffffff' }}>✚</Text>
        </View>
      </GradientBox>

      <View style={styles.emGrid}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => dialNumber('112')}
          style={[styles.callCard, styles.callCardPrimary]}
        >
          <View style={styles.callIcon}>
            <Text style={{ fontSize: 18, color: '#d32f4d' }}>☎</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.callTitle}>Call 112</Text>
            <Text style={styles.callSub} numberOfLines={2}>National emergency response</Text>
          </View>
          <Text style={{ color: '#a2abc0' }}>↗</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.85} onPress={() => dialNumber('108')} style={styles.callCard}>
          <View style={styles.callIcon}>
            <Text style={{ fontSize: 18, color: '#d32f4d' }}>✚</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.callTitle}>Ambulance 108</Text>
            <Text style={styles.callSub} numberOfLines={2}>Medical emergency</Text>
          </View>
          <Text style={{ color: '#a2abc0' }}>↗</Text>
        </TouchableOpacity>
      </View>

      <Card style={{ borderRadius: 22 }}>
        <View style={styles.cardHead}>
          <View>
            <Text style={styles.stepEyebrow}>01 · EMERGENCY ALERT</Text>
            <Text style={styles.cardTitle}>CampusGuard SOS</Text>
          </View>
          <View style={styles.readyBadge}>
            <Text style={styles.readyBadgeTxt}>● READY</Text>
          </View>
        </View>
        <Text style={styles.mutedDesc}>
          Press and hold for 1.5 seconds to create an SOS alert. If you are in immediate danger, call 112 directly.
        </Text>

        <View style={styles.orbitWrap}>
          <View style={[styles.orbit, styles.orbitOne]} />
          <View style={[styles.orbit, styles.orbitTwo]} />
          <TouchableOpacity
            activeOpacity={1}
            onPressIn={startHold}
            onPressOut={cancelHold}
            style={[styles.holdBtn, holding && styles.holdBtnActive]}
          >
            <GradientBox
              colors={['#ff8290', '#ed4964', '#c91f46']}
              borderRadius={66}
              style={styles.holdBtnInner}
            >
              <Animated.View style={[styles.holdFill, { height: fillHeight }]} />
              <Text style={styles.sosWord}>SOS</Text>
              <Text style={styles.sosSub}>PRESS &amp; HOLD</Text>
            </GradientBox>
          </TouchableOpacity>
        </View>

        <Text style={styles.holdHint}>◷ Keep holding until the ring completes</Text>

        <TouchableOpacity onPress={() => triggerSos('S')} style={styles.secondaryTrigger} activeOpacity={0.8}>
          <Text style={styles.secondaryTriggerTxt}>⚡ Trigger SOS now</Text>
        </TouchableOpacity>

        <View style={styles.noticeBox}>
          <Text style={styles.noticeTxt}>
            <Text style={{ fontFamily: FONTS.sansBold, color: '#515e7b' }}>Instant Live GPS &amp; All-Contact SMS: </Text>
            Sends immediately using your latest GPS lock and dispatches emergency SMS to all trusted contacts simultaneously (grant SMS &amp; Location permission once below for zero-tap sending).
          </Text>
          <AppButton
            title="⚡ Enable Instant Auto-SMS & GPS"
            small
            variant="ghost"
            style={{ marginTop: 8 }}
            onPress={() => requestSosPermissions()}
          />
        </View>
      </Card>

      <Card style={styles.locCard}>
        <View style={styles.locIcon}>
          <Text style={{ fontSize: 20, color: '#6255dc' }}>⌖</Text>
        </View>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink }}>Live location sharing</Text>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
            Allow location access to attach GPS coordinates to an SOS alert.
          </Text>
          <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 11, color: '#8490a7', marginTop: 4 }}>
            {liveLocation ? '● Live sharing enabled · updates every 5 seconds' : '○ Location sharing is off'}
          </Text>
        </View>
        <Switch
          value={liveLocation}
          onValueChange={toggleLiveLocation}
          trackColor={{ false: '#dce1ed', true: '#6559df' }}
          thumbColor="#ffffff"
        />
      </Card>

      {lastSos ? (
        <Card style={styles.activeSosCard}>
          <View style={styles.activeSosHead}>
            <View style={styles.activePulse} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: '#a92240' }}>Active SOS record</Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: '#8992a7' }}>
                Created {formatTime(lastSos.time)}
              </Text>
            </View>
            <View style={styles.activeTag}>
              <Text style={styles.activeTagTxt}>ACTIVE</Text>
            </View>
          </View>
          <Text style={styles.activeDesc}>
            Alert record for <Text style={{ fontFamily: FONTS.sansBold }}>{user.name}</Text>. Listed contacts:{' '}
            {(lastSos.to || []).join(', ') || 'None'}.
          </Text>
          <TouchableOpacity onPress={() => openMapsLocation(lastSos.lat, lastSos.lng)}>
            <Text style={styles.mapLink}>
              ⌖ View recorded location on map ({lastSos.lat.toFixed(4)}, {lastSos.lng.toFixed(4)}) ↗
            </Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            <AppButton
              title="📤 Send Location SMS to All"
              small
              style={{ flexGrow: 1, minWidth: 160 }}
              onPress={resendSosLocation}
            />
            <AppButton
              title="I am safe · Close alert"
              small
              variant="red"
              style={{ flexGrow: 1, minWidth: 150 }}
              onPress={() => resolveSos(lastSos.id)}
            />
          </View>
        </Card>
      ) : null}

      <Card style={{ borderRadius: 22 }}>
        <View style={styles.cardHead}>
          <View>
            <Text style={styles.stepEyebrow}>02 · YOUR SUPPORT NETWORK</Text>
            <Text style={styles.cardTitle}>Trusted contacts</Text>
          </View>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeTxt}>{data.contacts.length}/6</Text>
          </View>
        </View>
        <Text style={styles.mutedDesc}>Add people you trust and keep their numbers up to date.</Text>

        <View style={{ marginTop: 10 }}>
          {data.contacts.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 24 }}>♧</Text>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13, color: '#46516e' }}>No trusted contacts yet</Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted }}>
                Add a parent, friend or faculty member below.
              </Text>
            </View>
          ) : (
            data.contacts.map((c, idx) => (
              <View key={c.id ?? idx} style={styles.contactRow}>
                <View style={styles.contactAvatar}>
                  <Text style={styles.contactAvatarTxt}>{(c.name || '?')[0].toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactName} numberOfLines={1}>{c.name}</Text>
                  <Text style={styles.contactMeta} numberOfLines={1}>
                    {c.rel} · {formatPhone(c.ph)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => dialNumber(c.ph)} style={styles.contactAction}>
                  <Text style={{ color: '#5b54d6', fontSize: 14 }}>☎</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteContact(idx, c.id)} style={styles.contactRemove}>
                  <Text style={{ color: '#a3aabd', fontSize: 18 }}>×</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>

        <View style={styles.addForm}>
          <Text style={styles.formLabel}>Add a trusted contact</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Full name"
            placeholderTextColor="#9ca3af"
          />
          <View style={styles.relChips}>
            {relOptions.map((opt) => (
              <TouchableOpacity
                key={opt}
                onPress={() => setRel(opt)}
                style={[styles.relChip, rel === opt && styles.relChipOn]}
              >
                <Text style={[styles.relChipTxt, rel === opt && { color: '#fff' }]}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="10-digit mobile number"
            placeholderTextColor="#9ca3af"
            keyboardType="number-pad"
            maxLength={10}
          />
          <AppButton
            title="＋ Add trusted contact"
            disabled={data.contacts.length >= 6}
            onPress={async () => {
              const ok = await addContact(name, phone, rel);
              if (ok) {
                setName('');
                setPhone('');
              }
            }}
          />
        </View>
      </Card>

      <Text style={styles.footerNote}>
        If there is immediate danger, do not wait for an in-app alert. Call{' '}
        <Text onPress={() => dialNumber('112')} style={{ color: '#5548d8', fontFamily: FONTS.sansBold }}>
          112
        </Text>{' '}
        or ask someone nearby to contact emergency services.
      </Text>
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  introCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    marginBottom: 14,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#55e0ad',
  },
  livePillTxt: {
    color: '#e8e8ff',
    fontFamily: FONTS.sansBold,
    fontSize: 9.5,
    letterSpacing: 1.2,
  },
  introH1: {
    fontFamily: FONTS.display,
    fontSize: 25,
    color: '#ffffff',
    marginTop: 12,
    marginBottom: 6,
  },
  introP: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.8)',
  },
  shieldBox: {
    width: 58,
    height: 58,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-8deg' }],
  },
  emGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  callCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#e5e9f3',
    backgroundColor: '#ffffff',
  },
  callCardPrimary: {
    borderColor: '#f4cbd3',
    backgroundColor: '#fff8f9',
  },
  callIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#fff0f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 13,
    color: '#202b48',
  },
  callSub: {
    fontFamily: FONTS.sans,
    fontSize: 10,
    color: '#7c879e',
    marginTop: 2,
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepEyebrow: {
    fontFamily: FONTS.sansBold,
    fontSize: 9.5,
    letterSpacing: 1.4,
    color: '#8791aa',
  },
  cardTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 17,
    color: '#202b48',
    marginTop: 3,
  },
  readyBadge: {
    backgroundColor: COLORS.greenSoftBg,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  readyBadgeTxt: {
    fontFamily: FONTS.sansBold,
    fontSize: 9.5,
    color: '#09835e',
    letterSpacing: 0.9,
  },
  mutedDesc: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: '#77829a',
    marginTop: 8,
  },
  orbitWrap: {
    height: 204,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  orbit: {
    position: 'absolute',
    borderRadius: 100,
    borderWidth: 1,
    borderColor: 'rgba(224,57,82,0.16)',
  },
  orbitOne: {
    width: 186,
    height: 186,
  },
  orbitTwo: {
    width: 158,
    height: 158,
    borderStyle: 'dashed',
    borderColor: 'rgba(224,57,82,0.28)',
  },
  holdBtn: {
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 6,
    borderColor: '#ffffff',
    elevation: 10,
    shadowColor: '#cf2549',
    shadowOpacity: 0.3,
    shadowRadius: 16,
  },
  holdBtnActive: {
    transform: [{ scale: 0.96 }],
  },
  holdBtnInner: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  holdFill: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(105,9,31,0.38)',
  },
  sosWord: {
    fontFamily: FONTS.display,
    fontSize: 34,
    color: '#ffffff',
  },
  sosSub: {
    fontFamily: FONTS.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.88)',
  },
  holdHint: {
    textAlign: 'center',
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: '#929bb0',
  },
  secondaryTrigger: {
    borderWidth: 1,
    borderColor: '#e8eaf2',
    borderRadius: 13,
    backgroundColor: '#fafbfe',
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 13,
  },
  secondaryTriggerTxt: {
    fontFamily: FONTS.sansBold,
    fontSize: 12.5,
    color: '#495570',
  },
  noticeBox: {
    backgroundColor: '#f5f6fb',
    borderRadius: 11,
    padding: 11,
    marginTop: 12,
  },
  noticeTxt: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    lineHeight: 16.5,
    color: '#79839a',
  },
  locCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  locIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#eff1ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeSosCard: {
    borderColor: '#f0cbd2',
  },
  activeSosHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  activePulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#55e0ad',
  },
  activeTag: {
    backgroundColor: COLORS.redSoftBg,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  activeTagTxt: {
    fontFamily: FONTS.sansBold,
    fontSize: 9.5,
    color: '#c22b49',
  },
  activeDesc: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: '#707b92',
    marginTop: 10,
    marginBottom: 6,
  },
  mapLink: {
    fontFamily: FONTS.sansBold,
    fontSize: 12.5,
    color: '#5146d9',
  },
  countBadge: {
    backgroundColor: '#f0efff',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  countBadgeTxt: {
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
    color: '#6559d9',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 4,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f2f7',
  },
  contactAvatar: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#f0efff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactAvatarTxt: {
    fontFamily: FONTS.sansBold,
    fontSize: 13.5,
    color: '#6559d9',
  },
  contactName: {
    fontFamily: FONTS.sansBold,
    fontSize: 13,
    color: '#2c3653',
  },
  contactMeta: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: '#8993a9',
    marginTop: 1,
  },
  contactAction: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e7eaf2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactRemove: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e7eaf2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addForm: {
    borderTopWidth: 1,
    borderTopColor: '#edf0f6',
    paddingTop: 14,
    marginTop: 8,
  },
  formLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 12,
    color: '#4b5672',
    marginBottom: 8,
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
    marginBottom: 8,
    backgroundColor: '#ffffff',
  },
  relChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  relChip: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#ffffff',
  },
  relChipOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  relChipTxt: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.ink,
  },
  footerNote: {
    textAlign: 'center',
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: '#8a94a9',
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
});
