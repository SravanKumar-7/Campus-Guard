import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import {
  COLLEGE_NAME,
  COUNSELLING_SLOTS,
  FIRST_AID_ITEMS,
  NATIONAL_HELPLINES,
  formatPhone,
} from '../../constants/campusData';
import { StudentUser } from '../../types';
import { useApp } from '../../context/AppContext';
import { dialNumber, pickImageAsDataUrl } from '../../native/CampusNative';
import { AppButton, Avatar, Card, GradientBox, SectionLabel, SwitchRow, useThemeUI } from '../../components/UI';
import { StudentHeader } from '../../components/StudentChrome';

const useAidStyles = () => {
  const { colors } = useThemeUI();
  return React.useMemo(() => makeStyles(colors), [colors]);
};

export const FirstAidScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const { data, setSelectedMod, setStudentScreen } = useApp();
  const styles = useAidStyles();
  const [query, setQuery] = useState('');
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const medicalStaff = data.staff.filter((s) => s.m === 'medical');
  const q = query.trim().toLowerCase();
  const filtered = FIRST_AID_ITEMS.filter(
    (item) => !q || `${item.title} ${item.steps.join(' ')}`.toLowerCase().includes(q)
  );

  return (
    <View>
      <StudentHeader title="🩹 First Aid Guide" onOpenMenu={onOpenMenu} onToggleNotif={onToggleNotif} />

      <Card style={{ backgroundColor: COLORS.inkDark, borderColor: COLORS.inkDark }}>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: '#ffffff' }}>
          Medical emergency? Call before reading.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <AppButton title="📞 Ambulance 108" small variant="red" onPress={() => dialNumber('108')} />
          <TouchableOpacity
            onPress={() => dialNumber('112')}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 12,
              paddingHorizontal: 14,
              paddingVertical: 8,
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: COLORS.inkDark, fontFamily: FONTS.sansSemiBold, fontSize: 13 }}>Emergency 112</Text>
          </TouchableOpacity>
        </View>
      </Card>

      <Card>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: COLORS.ink }}>
          🚑 {COLLEGE_NAME} Medical Team
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 }}>
          {medicalStaff.map((s) => (
            <TouchableOpacity key={s.id} onPress={() => dialNumber(s.ph)} style={styles.callPill}>
              <Text style={styles.callPillTxt}>
                📞 {s.n} · {formatPhone(s.ph)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ alignSelf: 'flex-start' }}>
          <AppButton
            title="Report Medical Emergency"
            small
            onPress={() => {
              setSelectedMod('medical');
              setStudentScreen('form');
            }}
          />
        </View>
      </Card>

      <TextInput
        style={styles.searchInput}
        value={query}
        onChangeText={setQuery}
        placeholder="Search: CPR, burn, bleeding, fainting..."
        placeholderTextColor="#9ca3af"
      />

      {filtered.map((item, idx) => {
        const expanded = openIdx === idx;
        return (
          <Card key={item.title} style={{ padding: 0, overflow: 'hidden' }}>
            <TouchableOpacity
              onPress={() => setOpenIdx(expanded ? null : idx)}
              style={styles.faSummary}
              activeOpacity={0.8}
            >
              <View style={styles.faIcon}>
                <Text style={{ fontSize: 22 }}>{item.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink }}>{item.title}</Text>
                <Text
                  style={{
                    fontFamily: item.urgency.includes('108') ? FONTS.sansBold : FONTS.sans,
                    fontSize: 12.5,
                    color: item.urgency.includes('108') ? COLORS.red : COLORS.muted,
                    marginTop: 1,
                  }}
                >
                  {item.urgency}
                </Text>
              </View>
              <Text style={{ fontSize: 18, color: COLORS.muted }}>{expanded ? '−' : '+'}</Text>
            </TouchableOpacity>

            {expanded ? (
              <View style={styles.faBody}>
                {item.steps.map((step, si) => (
                  <Text key={si} style={styles.faStep}>
                    {si + 1}. {step}
                  </Text>
                ))}
                <View style={styles.dontBox}>
                  <Text style={styles.dontTxt}>
                    <Text style={{ fontFamily: FONTS.sansBold }}>Avoid: </Text>
                    {item.avoid}
                  </Text>
                </View>
              </View>
            ) : null}
          </Card>
        );
      })}
    </View>
  );
};

export const HelplinesScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const { data, bookCounselling } = useApp();
  const styles = useAidStyles();

  return (
    <View>
      <StudentHeader title="Help & Helplines" onOpenMenu={onOpenMenu} onToggleNotif={onToggleNotif} />

      <View style={styles.hlGrid}>
        <TouchableOpacity onPress={() => dialNumber('108')} style={styles.cb2} activeOpacity={0.85}>
          <Text style={styles.cb2Big}>108</Text>
          <Text style={styles.cb2Sub}>Ambulance</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => dialNumber('112')} style={styles.cb2} activeOpacity={0.85}>
          <Text style={styles.cb2Big}>112</Text>
          <Text style={styles.cb2Sub}>National Emergency</Text>
        </TouchableOpacity>
      </View>

      <SectionLabel text={`${COLLEGE_NAME} Coordinators`} />
      {Object.entries(data.wings).map(([k, m]) => {
        const members = data.staff.filter((s) => s.m === k);
        return (
          <Card key={k}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <View style={[styles.chipIcon, { backgroundColor: `${m.c}1F` }]}>
                <Text style={{ fontSize: 20 }}>{m.ic}</Text>
              </View>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink }}>{m.n}</Text>
            </View>
            {members.map((s, idx) => (
              <View key={s.id} style={[styles.prRow, idx === 0 && { borderTopWidth: 0 }]}>
                <Avatar name={s.n} size="sm" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink }}>{s.n}</Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted }}>
                    {s.r} · {formatPhone(s.ph)}
                  </Text>
                </View>
                <AppButton title="Call" small onPress={() => dialNumber(s.ph)} />
              </View>
            ))}
          </Card>
        );
      })}

      <SectionLabel text="Confidential Counselling" />
      <Card>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.ink }}>
          💙 Book a Counselling Session
        </Text>
        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: COLORS.muted, marginTop: 2, marginBottom: 10 }}>
          Confidential appointment with student counsellor.
        </Text>
        {data.booking ? (
          <View>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: COLORS.ink, marginBottom: 10 }}>
              Booked: {data.booking}
            </Text>
            <View style={{ alignSelf: 'flex-start' }}>
              <AppButton title="Cancel Slot" small variant="ghost" onPress={() => bookCounselling(null)} />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {COUNSELLING_SLOTS.map((slot) => (
              <TouchableOpacity key={slot} onPress={() => bookCounselling(slot)} style={styles.slotChip}>
                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: COLORS.ink }}>{slot}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </Card>

      <SectionLabel text="National Helplines" />
      <Card>
        {NATIONAL_HELPLINES.map(([name, num], idx) => (
          <View key={num} style={[styles.natRow, idx === NATIONAL_HELPLINES.length - 1 && { borderBottomWidth: 0 }]}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: COLORS.ink, flex: 1 }}>{name}</Text>
            <TouchableOpacity onPress={() => dialNumber(num)}>
              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: COLORS.inkDark }}>{num}</Text>
            </TouchableOpacity>
          </View>
        ))}
      </Card>
    </View>
  );
};

export const StudentProfileScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    anonDefault,
    toggleAnonDefault,
    liveLocation,
    toggleLiveLocation,
    updateStudentProfile,
    logout,
    showToast,
  } = useApp();
  const styles = useAidStyles();

  const user = (data.user as StudentUser) || {
    name: 'Student',
    college: COLLEGE_NAME,
    year: '3rd Year',
    department: 'Computer Science and Engineering',
    email: '',
    mobile: '',
    sid: 'Not Available',
    address: '',
    emergencyContact: '',
    photo: null,
  };

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<StudentUser>(user);

  const myCount = data.reports.filter(
    (r) => r.by === user.name || r.mobile === user.mobile || (user.sid && r.sid === user.sid)
  ).length;

  const departments = [
    'Computer Science and Engineering',
    'Information Technology',
    'Electronics and Communication Engineering',
    'Electrical and Electronics Engineering',
    'Mechanical Engineering',
    'Civil Engineering',
    'Other',
  ];
  const years = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'];

  const handlePhotoUpdate = async () => {
    const uri = await pickImageAsDataUrl('gallery');
    if (uri) {
      await updateStudentProfile({ photo: uri });
      showToast('Profile photo updated');
    }
  };

  const handleSave = async () => {
    if (!form.name.trim()) return showToast('Please enter your full name');
    if (form.mobile && !/^\d{10}$/.test(form.mobile.trim())) return showToast('Mobile number must contain 10 digits');
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return showToast('Please enter a valid email address');
    }
    if (form.emergencyContact && !/^\d{10}$/.test(form.emergencyContact.trim())) {
      return showToast('Emergency contact must contain 10 digits');
    }
    const ok = await updateStudentProfile({
      name: form.name.trim(),
      email: form.email.trim(),
      mobile: form.mobile.trim(),
      college: form.college.trim(),
      sid: form.sid.trim() || 'Not Available',
      department: form.department,
      year: form.year,
      address: form.address.trim(),
      emergencyContact: form.emergencyContact.trim(),
    });
    if (ok) setEditing(false);
  };

  return (
    <View>
      <StudentHeader
        title="Student Profile"
        subtitle="ACCOUNT & PREFERENCES"
        onOpenMenu={onOpenMenu}
        onToggleNotif={onToggleNotif}
      />

      <GradientBox colors={['#26245f', '#5743d6', '#7a42e8']} borderRadius={24} style={styles.profileHero}>
        <View style={styles.profileHeroTop}>
          <Text style={styles.profileKicker}>CAMPUSGUARD · STUDENT</Text>
          <View style={styles.statusPill}>
            <Text style={styles.statusPillTxt}>● Active profile</Text>
          </View>
        </View>
        <Avatar name={user.name} photo={user.photo} size="lg" inverted />
        <Text style={styles.profileName}>{user.name}</Text>
        <Text style={styles.profileMeta}>
          {user.department || 'Department not added'} · {user.year || 'Year not added'}
        </Text>
        <TouchableOpacity onPress={handlePhotoUpdate} style={styles.photoEditBtn}>
          <Text style={styles.photoEditTxt}>↥ Update profile photo</Text>
        </TouchableOpacity>
      </GradientBox>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statVal}>{myCount}</Text>
          <Text style={styles.statLbl}>Reports submitted</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statVal}>{user.year || '—'}</Text>
          <Text style={styles.statLbl}>Academic year</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statVal}>{user.sid && user.sid !== 'Not Available' ? user.sid : '—'}</Text>
          <Text style={styles.statLbl}>Student ID</Text>
        </View>
      </View>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.ink }}>
              Personal &amp; academic details
            </Text>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted }}>
              Keep your contact information up to date
            </Text>
          </View>
          {!editing ? (
            <AppButton
              title="✎ Edit"
              small
              onPress={() => {
                setForm(user);
                setEditing(true);
              }}
            />
          ) : null}
        </View>

        {editing ? (
          <View>
            {(
              [
                ['Full name', 'name', 'default'],
                ['Email address', 'email', 'email-address'],
                ['Mobile number', 'mobile', 'phone-pad'],
                ['College / university', 'college', 'default'],
                ['Student ID / Roll number', 'sid', 'default'],
                ['Home address', 'address', 'default'],
                ['Emergency contact number', 'emergencyContact', 'phone-pad'],
              ] as const
            ).map(([lbl, key, kb]) => (
              <View key={key}>
                <Text style={styles.fieldLbl}>{lbl}</Text>
                <TextInput
                  style={styles.input}
                  value={(form as any)[key] || ''}
                  onChangeText={(v) => setForm((p) => ({ ...p, [key]: v }))}
                  keyboardType={kb}
                />
              </View>
            ))}

            <Text style={styles.fieldLbl}>Department</Text>
            <View style={styles.chips}>
              {departments.map((d) => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setForm((p) => ({ ...p, department: d }))}
                  style={[styles.chip, form.department === d && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, form.department === d && { color: '#fff' }]}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLbl}>Academic year</Text>
            <View style={styles.chips}>
              {years.map((y) => (
                <TouchableOpacity
                  key={y}
                  onPress={() => setForm((p) => ({ ...p, year: y }))}
                  style={[styles.chip, form.year === y && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, form.year === y && { color: '#fff' }]}>{y}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <AppButton title="Cancel" small variant="ghost" onPress={() => setEditing(false)} />
              <AppButton title="Save changes" small onPress={handleSave} />
            </View>
          </View>
        ) : (
          <View>
            {[
              ['Full name', user.name],
              ['Email address', user.email || 'Not added yet'],
              ['Mobile number', formatPhone(user.mobile)],
              ['College', user.college],
              ['Student ID', user.sid || 'Not added'],
              ['Department', user.department || 'Not added'],
              ['Academic year', user.year || 'Not added'],
              ['Home address', user.address || 'Not added'],
              ['Emergency contact', user.emergencyContact || 'Not added'],
            ].map(([lbl, val], idx, arr) => (
              <View key={lbl} style={[styles.infoRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
                <Text style={styles.infoLbl}>{lbl}</Text>
                <Text style={styles.infoVal}>{val}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 15.5, color: COLORS.ink, marginBottom: 4 }}>
          Privacy &amp; quick preferences
        </Text>
        <SwitchRow
          title="Anonymous default (Subhadra Shakti)"
          subtitle="Automatically hide your name on Subhadra Shakti reports"
          value={anonDefault}
          onValueChange={toggleAnonDefault}
        />
        <SwitchRow
          title="Live SOS location sharing"
          subtitle="Continuous GPS updates during SOS"
          value={liveLocation}
          onValueChange={toggleLiveLocation}
        />
      </Card>

      <AppButton title="Log out" variant="ghost" onPress={logout} />
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  callPill: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  callPillTxt: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.inkDark,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 12,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: COLORS.ink,
  },
  faSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  faIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.slateBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faBody: {
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  faStep: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    lineHeight: 20,
    marginBottom: 6,
  },
  dontBox: {
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
  },
  dontTxt: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: '#7f1d1d',
  },
  hlGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  cb2: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.lineAlt,
    borderRadius: 18,
    padding: 15,
    alignItems: 'center',
  },
  cb2Big: {
    fontFamily: FONTS.serif,
    fontSize: 28,
    color: COLORS.red,
  },
  cb2Sub: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.muted,
  },
  chipIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f1ed',
  },
  slotChip: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  natRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f0',
  },
  profileHero: {
    padding: 20,
    alignItems: 'center',
    marginBottom: 12,
  },
  profileHeroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  profileKicker: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.75)',
  },
  statusPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  statusPillTxt: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    color: '#ffffff',
  },
  profileName: {
    fontFamily: FONTS.display,
    fontSize: 24,
    color: '#ffffff',
    marginTop: 10,
  },
  profileMeta: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 3,
    textAlign: 'center',
  },
  photoEditBtn: {
    marginTop: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  photoEditTxt: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: '#ffffff',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e1e6fb',
    borderRadius: 15,
    padding: 12,
    alignItems: 'center',
  },
  statVal: {
    fontFamily: FONTS.sansBold,
    fontSize: 17,
    color: '#29245f',
    textAlign: 'center',
  },
  statLbl: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: '#737a9d',
    marginTop: 2,
    textAlign: 'center',
  },
  infoRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eff1f9',
  },
  infoLbl: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: '#7a80a0',
    marginBottom: 2,
  },
  infoVal: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  fieldLbl: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: '#555b7c',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#e0e4f3',
    borderRadius: 12,
    backgroundColor: '#fbfcff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
  },
  chipOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipTxt: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.ink,
  },
});
