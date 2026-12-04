import React, { useEffect, useState } from 'react';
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
import { COLORS, FONTS } from '../constants/theme';
import { CollegeInfo } from '../types';
import { useApp } from '../context/AppContext';
import { getApiBaseUrl, setApiBaseUrl } from '../services/api';
import { AppButton, Card, GradientBox, SectionLabel, Tag } from '../components/UI';

const DEMO_SID_BY_COLLEGE: Record<string, string> = {
  CAMPUS01: 'VITS-2201',
  CAMPUS02: 'VFSTR-2201',
  CAMPUS03: 'JNTUH-2201',
  CAMPUS04: 'OUCE-2201',
  CAMPUS05: 'CBIT-2201',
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
  } = useApp();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<'land' | 'form'>('land');
  const [tab, setTab] = useState<'student' | 'coord' | 'college'>('student');

  // College selector modal
  const [collegePickerOpen, setCollegePickerOpen] = useState(false);
  const [collegeSearch, setCollegeSearch] = useState('');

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
    if (!selectedCollege.enabled) {
      showToast(`Login services are not enabled yet for ${selectedCollege.name}. Please choose an active campus.`);
      setCollegePickerOpen(true);
      return;
    }
    setTab(target);
    setOtpSent(false);
    setDebugOtpHint(null);
    setStep('form');
  };

  const renderCollegePickerModal = () => {
    const q = collegeSearch.trim().toLowerCase();
    const filtered = colleges.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
    );

    return (
      <Modal
        visible={collegePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCollegePickerOpen(false)}
      >
        <View style={styles.modalBg}>
          <Card style={{ width: '100%', maxHeight: '82%' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16.5, color: COLORS.ink }}>
                🏛️ Select Your College
              </Text>
              <AppButton title="✕" small variant="ghost" onPress={() => setCollegePickerOpen(false)} />
            </View>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted, marginBottom: 10 }}>
              Choose your campus to verify enabled login services (Student, Coordinator &amp; Admin).
            </Text>
            <TextInput
              style={styles.input}
              value={collegeSearch}
              onChangeText={setCollegeSearch}
              placeholder="Search by college name, city or code..."
              placeholderTextColor="#9ca3af"
            />
            <ScrollView showsVerticalScrollIndicator={false}>
              {filtered.map((c) => {
                const isSel = c.code === selectedCollege.code;
                return (
                  <TouchableOpacity
                    key={c.code}
                    activeOpacity={0.85}
                    onPress={() => handleChooseCollege(c)}
                    style={[
                      styles.collegeItem,
                      isSel && styles.collegeItemActive,
                      !c.enabled && { opacity: 0.72 },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink, flex: 1 }}>
                        {c.name}
                      </Text>
                      <Tag
                        label={c.enabled ? '● Enabled' : '○ Onboarding'}
                        tone={c.enabled ? 'Low' : 'Medium'}
                      />
                    </View>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                      Code: <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.ink }}>{c.code}</Text>
                      {c.city ? ` · ${c.city}` : ''}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                      <Tag label={`Student ${c.services.student ? '✓' : '✕'}`} tone={c.services.student ? 'Low' : 'default'} />
                      <Tag label={`Coordinator ${c.services.coordinator ? '✓' : '✕'}`} tone={c.services.coordinator ? 'Low' : 'default'} />
                      <Tag label={`Admin ${c.services.admin ? '✓' : '✕'}`} tone={c.services.admin ? 'Low' : 'default'} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Card>
        </View>
      </Modal>
    );
  };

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
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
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
        </Card>
      </View>
    </Modal>
  );

  if (step === 'form') {
    const demoSid = DEMO_SID_BY_COLLEGE[selectedCollege.code] || 'VITS-2201';
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={{
          padding: 16,
          paddingTop: Math.max(16, insets.top + 10),
          paddingBottom: Math.max(32, insets.bottom + 18),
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

        {/* College selector bar */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setCollegePickerOpen(true)}
          style={styles.selectedCollegeBar}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, color: COLORS.primary, letterSpacing: 0.8 }}>
              SELECTED INSTITUTION ({selectedCollege.code})
            </Text>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink, marginTop: 2 }} numberOfLines={1}>
              {selectedCollege.name}
            </Text>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: selectedCollege.enabled ? COLORS.green : COLORS.amber, marginTop: 2 }}>
              {selectedCollege.enabled
                ? '● Student, Coordinator & Admin services enabled'
                : '○ Login services currently disabled (Onboarding)'}
            </Text>
          </View>
          <Tag label="Switch ▾" />
        </TouchableOpacity>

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
              placeholder="Enter your Coordinator ID (e.g. SEC01)"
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
                    Demo Student Credentials ({selectedCollege.code})
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                    Mobile: 9063405925 · ID: {demoSid} · Demo OTP: 1234
                  </Text>
                </View>
                <AppButton
                  title="Auto-Fill"
                  small
                  variant="ghost"
                  onPress={() => {
                    setCode(selectedCollege.code);
                    setMobile('9063405925');
                    setSid(demoSid);
                    setOtpSent(false);
                    setOtp('');
                    showToast('Demo student details filled. Tap Send OTP.');
                  }}
                />
              </View>
            </Card>
            <Text style={styles.footerCollege}>
              College: <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.ink }}>{selectedCollege.name}</Text>
            </Text>
          </View>
        )}

        {renderCollegePickerModal()}
        {renderServerModal()}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={{
        padding: 14,
        paddingTop: Math.max(14, insets.top + 8),
        paddingBottom: Math.max(30, insets.bottom + 18),
      }}
    >
      <View style={styles.ltop}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <Text style={{ fontSize: 24 }}>🛡️</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.ink }}>CampusGuard</Text>
            <Tag label={selectedCollege.name} style={{ marginTop: 4 }} />
          </View>
        </View>
        <TouchableOpacity onPress={() => setServerModal(true)} style={styles.gearBtn}>
          <Text style={{ fontSize: 16 }}>⚙️</Text>
        </TouchableOpacity>
      </View>

      {/* Multi-College Directory Card */}
      <Card style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 11, letterSpacing: 1, color: COLORS.primary }}>
              MULTI-CAMPUS DIRECTORY · {colleges.filter((c) => c.enabled).length} ACTIVE COLLEGES
            </Text>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink, marginTop: 2 }}>
              Select Your College First
            </Text>
          </View>
          <AppButton title="Browse All" small variant="ghost" onPress={() => setCollegePickerOpen(true)} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {colleges.map((c) => {
            const on = c.code === selectedCollege.code;
            return (
              <TouchableOpacity
                key={c.code}
                activeOpacity={0.85}
                onPress={() => handleChooseCollege(c)}
                style={[styles.collegeChipCard, on && styles.collegeChipCardOn]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.collegeChipCode, on && { color: '#ffffff' }]}>{c.code}</Text>
                  <Text style={{ fontSize: 10, fontFamily: FONTS.sansBold, color: c.enabled ? (on ? '#bbf7d0' : COLORS.green) : '#fbbf24' }}>
                    {c.enabled ? '● ACTIVE' : '○ SOON'}
                  </Text>
                </View>
                <Text style={[styles.collegeChipName, on && { color: '#ffffff' }]} numberOfLines={2}>
                  {c.name}
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 10.5, color: on ? 'rgba(255,255,255,0.78)' : COLORS.muted, marginTop: 3 }} numberOfLines={1}>
                  {c.city}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.serviceStatusRow}>
          <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.ink }}>
            {selectedCollege.enabled
              ? `✓ Login services enabled for ${selectedCollege.code}:`
              : `⚠️ Onboarding in progress for ${selectedCollege.code}`}
          </Text>
          {selectedCollege.enabled ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              <Tag label="Student OTP ✓" tone="Low" />
              <Tag label="Coordinator ✓" tone="Low" />
              <Tag label="Admin Portal ✓" tone="Low" />
            </View>
          ) : null}
        </View>
      </Card>

      <GradientBox colors={['#0b1220', '#1e293b']} borderRadius={24} style={styles.hero}>
        <View style={styles.eyebrow}>
          <Text style={styles.eyebrowTxt}>🏛️ {selectedCollege.name} · Official Safety & Sustainability System</Text>
        </View>
        <Text style={styles.heroH1}>
          Every campus concern reported in 30 seconds, routed by AI, and resolved with accountability.
        </Text>
        <Text style={styles.heroSub}>
          A unified platform for students, response coordinators, and administration at {selectedCollege.name} to handle safety, wellbeing, medical emergencies, and green campus upkeep.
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
            ['Direct Call', 'Verified coordinator contact & WhatsApp'],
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
        ['1. Report in 30s', 'Choose a category, block, and issue. Attach a photo or toggle anonymous reporting anytime.'],
        ['2. AI Priority Triage', 'AI evaluates urgency (High, Medium, Low) and detects English, Telugu, and Hindi keywords.'],
        ['3. Balanced Routing', 'Cases route automatically to the least-busy coordinator in the relevant campus wing.'],
        ['4. Track & Resolve', 'Coordinators receive structured WhatsApp alerts and send live updates back to the student.'],
      ].map(([title, desc], idx) => (
        <Card key={idx}>
          <View style={styles.stepNum}>
            <Text style={styles.stepNumTxt}>{idx + 1}</Text>
          </View>
          <Text style={styles.stepTitle}>{title}</Text>
          <Text style={styles.stepDesc}>{desc}</Text>
        </Card>
      ))}

      <SectionLabel text={`Active Response Wings at ${selectedCollege.name}`} />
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

      {renderCollegePickerModal()}
      {renderServerModal()}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  ltop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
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
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collegeChipCard: {
    width: 176,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 14,
    padding: 11,
    backgroundColor: '#fafbff',
  },
  collegeChipCardOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  collegeChipCode: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    color: COLORS.primary,
  },
  collegeChipName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.ink,
    marginTop: 4,
    lineHeight: 16.5,
  },
  serviceStatusRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#eff1f9',
  },
  selectedCollegeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dfe3f5',
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  collegeItem: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#ffffff',
  },
  collegeItemActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#f5f6ff',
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
    borderColor: '#e3e8f2',
    borderRadius: 12,
    backgroundColor: '#ffffff',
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
