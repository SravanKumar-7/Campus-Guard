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
import { COLORS, FONTS, ThemePalette } from '../constants/theme';
import { APP_VERSION_CODE, APP_VERSION_NAME } from '../constants/campusData';
import { CollegeInfo } from '../types';
import { useApp } from '../context/AppContext';
import { getApiBaseUrl, setApiBaseUrl } from '../services/api';
import { AppButton, Card, GradientBox, SectionLabel, Tag, useAutoScrollFocusedInput, useKeyboardHeight } from '../components/UI';

const TEMP_CREDS: Record<
  string,
  {
    studentSid: string;
    studentMobile: string;
    coordId: string;
    coordPass: string;
    adminPass: string;
  }
> = {
  GFIT: {
    studentSid: 'GF101',
    studentMobile: '9000000001',
    coordId: 'GF-C1',
    coordPass: '1234',
    adminPass: '1234',
  },
  HCE: {
    studentSid: 'HC101',
    studentMobile: '8000000001',
    coordId: 'HC-C1',
    coordPass: '1234',
    adminPass: '1234',
  },
};

export const LandingAuthScreen: React.FC = () => {
  const {
    data,
    colleges,
    selectedCollege,
    selectCollege,
    refreshColleges,
    sendStudentOtp,
    verifyStudentOtp,
    loginCoordinator,
    loginAdmin,
    showToast,
    otaVersion,
    checkAppUpdate,
    darkMode,
    toggleDarkMode,
    themeColors,
  } = useApp();
  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();
  const authScrollRef = useRef<any>(null);
  const authScrollYRef = useRef(0);
  const scrollFocusedIntoView = useAutoScrollFocusedInput(authScrollRef, authScrollYRef, kbHeight);
  const styles = React.useMemo(() => makeStyles(themeColors), [themeColors]);

  const [step, setStep] = useState<'land' | 'form'>('land');
  const [tab, setTab] = useState<'student' | 'coord' | 'college'>('student');

  // College dropdown state (inside Login page only)
  const [collegePickerOpen, setCollegePickerOpen] = useState(false);

  // Student fields
  const [code, setCode] = useState(selectedCollege.code);
  const [mobile, setMobile] = useState('');
  const [sid, setSid] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [debugOtpHint, setDebugOtpHint] = useState<string | null>(null);

  // Coordinator fields
  const [kcode, setKcode] = useState(selectedCollege.code);
  const [kid, setKid] = useState('');
  const [kpw, setKpw] = useState('');

  // Admin fields
  const [ccode, setCcode] = useState(selectedCollege.code);
  const [cpass, setCpass] = useState('');

  // Server settings modal
  const [serverModal, setServerModal] = useState(false);
  const [apiUrlInput, setApiUrlInput] = useState(getApiBaseUrl());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setCode(selectedCollege.code);
    setKcode(selectedCollege.code);
    setCcode(selectedCollege.code);
  }, [selectedCollege]);

  const wings = Object.values(data.wings);

  const handleChooseCollege = (c: CollegeInfo) => {
    selectCollege(c);
    setCode(c.code);
    setKcode(c.code);
    setCcode(c.code);
    setOtpSent(false);
    setDebugOtpHint(null);
    setCollegePickerOpen(false);
    if (!c.enabled) {
      showToast(`${c.name}: login services are currently in onboarding`);
    } else {
      showToast(`Selected ${c.name} (${c.code})`);
    }
  };

  const openAuthTab = (target: 'student' | 'coord' | 'college') => {
    setTab(target);
    setOtpSent(false);
    setStep('form');
  };

  const renderCollegeDropdown = () => (
    <View style={{ marginBottom: 12 }}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setCollegePickerOpen((v) => !v)}
        style={styles.selectedCollegeBar}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: COLORS.primary, letterSpacing: 0.8 }}>
            SELECT COLLEGE ({selectedCollege.code})
          </Text>
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink, marginTop: 2 }} numberOfLines={1}>
            {selectedCollege.name}
          </Text>
          {selectedCollege.city ? (
            <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
              {selectedCollege.city} · Isolated Workspace
            </Text>
          ) : null}
        </View>
        <Tag label={collegePickerOpen ? 'Close ▲' : 'Choose ▾'} />
      </TouchableOpacity>

      {collegePickerOpen ? (
        <Card style={{ marginTop: 6, padding: 8, borderColor: COLORS.primary }}>
          {colleges.slice(0, 2).map((c) => {
            const isSel = c.code === selectedCollege.code;
            return (
              <TouchableOpacity
                key={c.code}
                activeOpacity={0.85}
                onPress={() => handleChooseCollege(c)}
                style={[styles.collegeItem, isSel && styles.collegeItemActive, { marginBottom: 6 }]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink, flex: 1 }}>
                    {c.name}
                  </Text>
                  <Tag label={isSel ? `${c.code} ✓` : c.code} tone={isSel ? 'Low' : 'default'} />
                </View>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                  {c.city} · Separate Students, Coordinators &amp; Admin
                </Text>
              </TouchableOpacity>
            );
          })}
        </Card>
      ) : null}
    </View>
  );

  const renderServerModal = () => (
    <Modal visible={serverModal} transparent animationType="fade" onRequestClose={() => setServerModal(false)}>
      <View style={styles.modalBg}>
        <Card style={{ width: '100%' }}>
          <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.ink, marginBottom: 6 }}>
            Backend Server Configuration
          </Text>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: COLORS.muted, marginBottom: 10 }}>
            Set the CampusGuard API URL (http://10.0.2.2:4000/api for Android emulator, http://localhost:4000/api with adb reverse, or your HTTPS server URL).
          </Text>
          <TextInput
            style={styles.input}
            value={apiUrlInput}
            onChangeText={setApiUrlInput}
            placeholder="https://api.yourcampus.edu/api"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: themeColors.muted, marginBottom: 10 }}>
            Installed App Version: v{APP_VERSION_NAME} (Build {APP_VERSION_CODE}{otaVersion > 0 ? ` · Live OTA #${otaVersion}` : ''})
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 10 }}>
            <AppButton
              title={darkMode ? '☀️ Switch to Light Mode' : '🌙 Switch to Dark Mode'}
              small
              variant="ghost"
              onPress={() => toggleDarkMode()}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <AppButton
              title="🔄 Check Update"
              small
              variant="ghost"
              onPress={() => {
                setServerModal(false);
                checkAppUpdate(true);
              }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <AppButton title="Cancel" small variant="ghost" onPress={() => setServerModal(false)} />
              <AppButton
                title="Save URL"
                small
                onPress={async () => {
                  await setApiBaseUrl(apiUrlInput);
                  await refreshColleges();
                  setServerModal(false);
                  showToast('Backend URL updated');
                }}
              />
            </View>
          </View>
        </Card>
      </View>
    </Modal>
  );

  if (step === 'form') {
    const temp = TEMP_CREDS[selectedCollege.code] || TEMP_CREDS.GFIT;
    const demoSid = temp.studentSid;
    return (
      <ScrollView
        ref={authScrollRef}
        style={{ flex: 1, backgroundColor: themeColors.bg }}
        scrollEventThrottle={16}
        onScroll={(e) => {
          authScrollYRef.current = e.nativeEvent.contentOffset.y;
        }}
        onTouchEnd={() => {
          if (kbHeight > 0) setTimeout(scrollFocusedIntoView, 140);
        }}
        contentContainerStyle={{
          padding: 16,
          paddingTop: Math.max(16, insets.top + 10),
          paddingBottom: Math.max(40, insets.bottom + 24) + kbHeight,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <AppButton title="← Back to Campus Overview" small variant="ghost" onPress={() => setStep('land')} />
          <TouchableOpacity onPress={() => setServerModal(true)} style={styles.gearBtn}>
            <Text style={{ fontSize: 16 }}>⚙️</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.authTitle}>CampusGuard</Text>
        <Text style={styles.authCollege}>{selectedCollege.name}</Text>
        <Text style={styles.authDesc}>
          {tab === 'coord'
            ? 'Coordinator Portal — Sign in with campus code and assigned Coordinator ID.'
            : tab === 'college'
              ? 'Administration Portal — Authorized campus monitoring & governance.'
              : 'Student Portal — Report issues safely and access 24/7 campus support.'}
        </Text>

        {renderCollegeDropdown()}

        <View style={styles.tabs}>
          {([
            ['student', 'Student'],
            ['coord', 'Coordinator'],
            ['college', 'Admin'],
          ] as const).map(([val, lbl]) => {
            const on = tab === val;
            return (
              <TouchableOpacity
                key={val}
                onPress={() => {
                  setTab(val);
                  setOtpSent(false);
                }}
                style={[styles.tabBtn, on && styles.tabBtnOn]}
              >
                <Text style={[styles.tabTxt, on && styles.tabTxtOn]}>{lbl}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {tab === 'coord' ? (
          <Card>
            <Text style={styles.label}>College Code</Text>
            <TextInput
              style={styles.input}
              value={kcode}
              onChangeText={setKcode}
              placeholder="Enter college code"
              placeholderTextColor="#9ca3af"
              autoCapitalize="characters"
            />
            <Text style={styles.label}>Coordinator ID</Text>
            <TextInput
              style={styles.input}
              value={kid}
              onChangeText={setKid}
              placeholder="Enter your Coordinator ID (e.g. GF-C1)"
              placeholderTextColor="#9ca3af"
              autoCapitalize="characters"
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={kpw}
              onChangeText={setKpw}
              placeholder="Enter password"
              placeholderTextColor="#9ca3af"
              secureTextEntry
            />
            <AppButton
              title={loading ? 'Signing in...' : 'Open Coordinator Dashboard'}
              disabled={loading || !selectedCollege.enabled || !selectedCollege.services.coordinator}
              onPress={async () => {
                setLoading(true);
                await loginCoordinator(kcode, kid, kpw);
                setLoading(false);
              }}
            />
            <View style={styles.demoHelper}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.ink }}>
                  Temp Test Coordinator ({selectedCollege.code})
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                  Code: {selectedCollege.code} · ID: {temp.coordId} · Pass: {temp.coordPass}
                </Text>
              </View>
              <AppButton
                title="Auto-Fill"
                small
                variant="ghost"
                onPress={() => {
                  setKcode(selectedCollege.code);
                  setKid(temp.coordId);
                  setKpw(temp.coordPass);
                  showToast('Test coordinator details filled.');
                }}
              />
            </View>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: COLORS.muted, marginTop: 10, marginBottom: 6 }}>
              Quick Fill Any Wing Coordinator (Pass: 1234):
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[
                { label: '🌿 Green 1', suffix: 'C1' },
                { label: '🌿 Green 2', suffix: 'C1B' },
                { label: '🛡️ Drug 1', suffix: 'C2' },
                { label: '🛡️ Drug 2', suffix: 'C2B' },
                { label: '🌸 Women 1', suffix: 'C3' },
                { label: '🌸 Women 2', suffix: 'C3B' },
                { label: '💛 Well 1', suffix: 'C4' },
                { label: '💛 Well 2', suffix: 'C4B' },
                { label: '🚑 Med 1', suffix: 'C5' },
                { label: '🚑 Med 2', suffix: 'C5B' },
              ].map((chip) => {
                const pfx = selectedCollege.code === 'HCE' ? 'HC' : 'GF';
                const cidVal = `${pfx}-${chip.suffix}`;
                return (
                  <TouchableOpacity
                    key={cidVal}
                    onPress={() => {
                      setKcode(selectedCollege.code);
                      setKid(cidVal);
                      setKpw('1234');
                      showToast(`Filled ${cidVal}`);
                    }}
                    style={{
                      borderWidth: 1,
                      borderColor: kid === cidVal ? COLORS.primary : '#dcdcd5',
                      backgroundColor: kid === cidVal ? '#eef2ff' : '#ffffff',
                      borderRadius: 8,
                      paddingHorizontal: 8,
                      paddingVertical: 5,
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 11, color: COLORS.ink }}>
                      {chip.label} ({cidVal})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>
        ) : tab === 'college' ? (
          <Card>
            <Text style={styles.label}>Institution Name</Text>
            <TextInput
              style={[styles.input, { backgroundColor: COLORS.surfaceMuted, fontFamily: FONTS.sansSemiBold }]}
              value={selectedCollege.name}
              editable={false}
            />
            <Text style={styles.label}>College Code</Text>
            <TextInput
              style={styles.input}
              value={ccode}
              onChangeText={setCcode}
              placeholder="Enter college code"
              placeholderTextColor="#9ca3af"
              autoCapitalize="characters"
            />
            <Text style={styles.label}>Admin Password</Text>
            <TextInput
              style={styles.input}
              value={cpass}
              onChangeText={setCpass}
              placeholder="Enter password"
              placeholderTextColor="#9ca3af"
              secureTextEntry
            />
            <AppButton
              title={loading ? 'Signing in...' : 'Open Administration Dashboard'}
              disabled={loading || !selectedCollege.enabled || !selectedCollege.services.admin}
              onPress={async () => {
                setLoading(true);
                await loginAdmin(ccode, cpass);
                setLoading(false);
              }}
            />
            <View style={styles.demoHelper}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.ink }}>
                  Temp Test Admin ({selectedCollege.code})
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                  Code: {selectedCollege.code} · Password: {temp.adminPass}
                </Text>
              </View>
              <AppButton
                title="Auto-Fill"
                small
                variant="ghost"
                onPress={() => {
                  setCcode(selectedCollege.code);
                  setCpass(temp.adminPass);
                  showToast('Test admin details filled.');
                }}
              />
            </View>
          </Card>
        ) : (
          <View>
            <Card>
              <Text style={styles.label}>College Code</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={setCode}
                placeholder="Enter college code"
                placeholderTextColor="#9ca3af"
                autoCapitalize="characters"
              />
              <Text style={styles.label}>Mobile Number</Text>
              <TextInput
                style={styles.input}
                value={mobile}
                onChangeText={setMobile}
                placeholder="10-digit mobile number"
                placeholderTextColor="#9ca3af"
                keyboardType="number-pad"
                maxLength={10}
              />
              <Text style={styles.label}>College ID</Text>
              <TextInput
                style={styles.input}
                value={sid}
                onChangeText={setSid}
                placeholder={`Enter college ID (e.g. ${demoSid})`}
                placeholderTextColor="#9ca3af"
                autoCapitalize="characters"
              />
              {otpSent ? (
                <>
                  <Text style={styles.label}>Enter OTP</Text>
                  <TextInput
                    style={styles.input}
                    value={otp}
                    onChangeText={setOtp}
                    placeholder="4-digit OTP (or 1234)"
                    placeholderTextColor="#9ca3af"
                    keyboardType="number-pad"
                    maxLength={4}
                  />
                  {debugOtpHint ? (
                    <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.primary, marginTop: -6, marginBottom: 10 }}>
                      Demo Verification Code: {debugOtpHint} (or 1234)
                    </Text>
                  ) : null}
                  <AppButton
                    title={loading ? 'Verifying...' : 'Verify & Enter Portal'}
                    disabled={loading}
                    onPress={async () => {
                      setLoading(true);
                      await verifyStudentOtp(code, mobile, sid, otp);
                      setLoading(false);
                    }}
                  />
                </>
              ) : (
                <AppButton
                  title={loading ? 'Sending...' : 'Send OTP'}
                  disabled={loading || !selectedCollege.enabled || !selectedCollege.services.student}
                  onPress={async () => {
                    setLoading(true);
                    const res = await sendStudentOtp(code, mobile, sid);
                    setLoading(false);
                    if (res.ok) {
                      setOtpSent(true);
                      setDebugOtpHint(res.debugOtp || '1234');
                    }
                  }}
                />
              )}

              <View style={styles.demoHelper}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.ink }}>
                    Temp Test Student ({selectedCollege.code})
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                    Mobile: {temp.studentMobile} · ID: {demoSid} · OTP: 1234
                  </Text>
                </View>
                <AppButton
                  title="Auto-Fill"
                  small
                  variant="ghost"
                  onPress={() => {
                    setCode(selectedCollege.code);
                    setMobile(temp.studentMobile);
                    setSid(demoSid);
                    setOtpSent(false);
                    setOtp('');
                    showToast('Test student details filled. Tap Send OTP.');
                  }}
                />
              </View>
            </Card>
            <Text style={styles.footerCollege}>
              College: <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.ink }}>{selectedCollege.name}</Text>
            </Text>
          </View>
        )}

        {renderServerModal()}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: themeColors.bg }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 14,
        paddingTop: Math.max(14, insets.top + 8),
        paddingBottom: Math.max(36, insets.bottom + 20) + kbHeight,
      }}
    >
      <View style={styles.ltop}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <Text style={{ fontSize: 24 }}>🛡️</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.ink }}>CampusGuard</Text>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted }}>
              Official Safety, SmartLib &amp; Sustainability System
            </Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => setServerModal(true)} style={styles.gearBtn}>
          <Text style={{ fontSize: 16 }}>⚙️</Text>
        </TouchableOpacity>
      </View>

      <GradientBox colors={['#0b1220', '#1e293b']} borderRadius={24} style={styles.hero}>
        <View style={styles.eyebrow}>
          <Text style={styles.eyebrowTxt}>🏛️ CampusGuard · Safety, SmartLib &amp; Green Campus</Text>
        </View>
        <Text style={styles.heroH1}>
          Every campus concern reported in 30 seconds, routed by AI, and resolved with accountability.
        </Text>
        <Text style={styles.heroSub}>
          A unified platform for students, response coordinators, and administration to handle safety, wellbeing, SmartLib materials, carpooling, and green campus upkeep.
        </Text>

        <View style={{ gap: 10, marginTop: 20 }}>
          <TouchableOpacity onPress={() => openAuthTab('student')} style={styles.heroWhiteBtn} activeOpacity={0.85}>
            <Text style={styles.heroWhiteBtnTxt}>🎓 Student Login</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openAuthTab('college')} style={styles.heroGhostBtn} activeOpacity={0.85}>
            <Text style={styles.heroGhostBtnTxt}>🏫 Administration Login</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openAuthTab('coord')} style={styles.heroGhostBtn} activeOpacity={0.85}>
            <Text style={styles.heroGhostBtnTxt}>🧑‍💼 Coordinator Login</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.lmetrics}>
          {[
            ['24/7 SOS', 'Live location & trusted alerts'],
            ['AI Triage', 'Automatic priority & workload split'],
            ['5 Wings', 'Security, Women’s Cell, Medical, Wellbeing, Green'],
            ['SmartLib', 'Branch & Sem PDFs, PQP & materials'],
          ].map(([b, s]) => (
            <View key={b} style={styles.metricCell}>
              <Text style={styles.metricB}>{b}</Text>
              <Text style={styles.metricS}>{s}</Text>
            </View>
          ))}
        </View>
      </GradientBox>

      <SectionLabel text="How CampusGuard Works" />
      {[
        ['1. Report in 30s', 'Choose a category, block, and issue. Attach photos or report anonymously inside Subhadra Shakti.'],
        ['2. AI Priority Triage', 'AI evaluates urgency (High, Medium, Low) and detects English, Telugu, and Hindi keywords.'],
        ['3. Balanced Routing', 'Cases route automatically to assigned coordinators in the relevant campus wing.'],
        ['4. Track & Resolve', 'Coordinators send live updates and push instant notifications straight back to the student.'],
      ].map(([title, desc], idx) => (
        <Card key={idx}>
          <View style={styles.stepNum}>
            <Text style={styles.stepNumTxt}>{idx + 1}</Text>
          </View>
          <Text style={styles.stepTitle}>{title}</Text>
          <Text style={styles.stepDesc}>{desc}</Text>
        </Card>
      ))}

      <SectionLabel text="Active Response Wings" />
      {wings.map((m) => (
        <Card key={m.key} style={{ padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[styles.chipIcon, { backgroundColor: `${m.c}1F` }]}>
              <Text style={{ fontSize: 21 }}>{m.ic}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink }}>{m.n}</Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: COLORS.muted }}>{m.s}</Text>
            </View>
          </View>
        </Card>
      ))}

      {renderServerModal()}
    </ScrollView>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  ltop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },
  gearBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCollegeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
  },
  collegeItem: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    backgroundColor: COLORS.card,
  },
  collegeItemActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.bgSoft,
  },
  hero: {
    padding: 22,
    marginBottom: 10,
  },
  eyebrow: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 99,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
  },
  eyebrowTxt: {
    color: '#e2e8f0',
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
  },
  heroH1: {
    fontFamily: FONTS.display,
    fontSize: 28,
    lineHeight: 31,
    color: '#ffffff',
    marginTop: 14,
    marginBottom: 12,
  },
  heroSub: {
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    lineHeight: 21,
    color: '#cbd5e1',
  },
  heroWhiteBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    minHeight: 48,
    paddingVertical: 13,
    paddingHorizontal: 16,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroWhiteBtnTxt: {
    color: COLORS.inkDark,
    fontFamily: FONTS.sansBold,
    fontSize: 14.5,
    includeFontPadding: false,
  },
  heroGhostBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    borderRadius: 12,
    minHeight: 48,
    paddingVertical: 13,
    paddingHorizontal: 16,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroGhostBtnTxt: {
    color: '#ffffff',
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14.5,
    includeFontPadding: false,
  },
  lmetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  metricCell: {
    width: '47%',
  },
  metricB: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: '#ffffff',
  },
  metricS: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2,
  },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.inkDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  stepNumTxt: {
    color: '#ffffff',
    fontFamily: FONTS.sansBold,
    fontSize: 13,
  },
  stepTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 15,
    color: COLORS.ink,
  },
  stepDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.muted,
    marginTop: 5,
    lineHeight: 19,
  },
  chipIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authTitle: {
    fontFamily: FONTS.display,
    fontSize: 32,
    color: COLORS.ink,
  },
  authCollege: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.inkDark,
    marginTop: 2,
  },
  authDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.muted,
    marginTop: 4,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.lineAlt,
    borderRadius: 12,
    padding: 3,
    marginVertical: 14,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabBtnOn: {
    backgroundColor: '#ffffff',
    elevation: 2,
  },
  tabTxt: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.muted,
  },
  tabTxtOn: {
    color: COLORS.inkDark,
  },
  label: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.ink,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 12,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  demoHelper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#eff1f9',
  },
  footerCollege: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.muted,
    marginTop: 4,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
});
