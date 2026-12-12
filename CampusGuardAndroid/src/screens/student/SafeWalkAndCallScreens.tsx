import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import { COLLEGE_NAME, formatPhone, formatTime, mmss } from '../../constants/campusData';
import { useApp } from '../../context/AppContext';
import { openWhatsApp } from '../../native/CampusNative';
import { AppButton, Card, GradientBox, Tag, useThemeUI } from '../../components/UI';
import { StudentHeader } from '../../components/StudentChrome';

const useSafeStyles = () => {
  const { colors } = useThemeUI();
  return React.useMemo(() => makeStyles(colors), [colors]);
};

export const SafeWalkScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    walkDuration,
    setWalkDuration,
    walkContact,
    walkEnd,
    walkSecondsLeft,
    startSafeWalk,
    extendSafeWalk,
    finishSafeWalk,
    setStudentScreen,
    showToast,
  } = useApp();
  const styles = useSafeStyles();

  const [selectedContact, setSelectedContact] = useState(data.contacts[0]?.name || '');
  const [customMin, setCustomMin] = useState('');

  useEffect(() => {
    if (!selectedContact && data.contacts[0]?.name) {
      setSelectedContact(data.contacts[0].name);
    }
  }, [data.contacts, selectedContact]);

  const presets: Array<[string, number]> = [
    ['20 sec demo', 0.33],
    ['5 min', 5],
    ['15 min', 15],
    ['30 min', 30],
  ];

  return (
    <View>
      <StudentHeader title="🚶 Safe Walk" onOpenMenu={onOpenMenu} onToggleNotif={onToggleNotif} />

      {walkEnd > 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <Text style={styles.muted}>{walkContact} is monitoring your walk</Text>
          <Text style={styles.bigTimer}>{mmss(walkSecondsLeft)}</Text>
          <Text style={[styles.muted, { textAlign: 'center', marginBottom: 16 }]}>
            Tap below once you reach safely. If the timer expires, an SOS alert goes to your contact and campus security.
          </Text>
          <AppButton title="I Have Arrived Safely" onPress={finishSafeWalk} style={{ width: '100%' }} />
          <AppButton
            title="+5 Minutes"
            variant="ghost"
            onPress={extendSafeWalk}
            style={{ width: '100%', marginTop: 8 }}
          />
        </Card>
      ) : data.contacts.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <Text style={[styles.muted, { marginBottom: 12 }]}>Add a trusted contact first.</Text>
          <AppButton title="Add Trusted Contact" onPress={() => setStudentScreen('sos')} style={{ width: '100%' }} />
        </Card>
      ) : (
        <Card>
          <Text style={styles.label}>Who should follow your walk?</Text>
          <View style={styles.chips}>
            {data.contacts.map((c, i) => {
              const on = (selectedContact || data.contacts[0]?.name) === c.name;
              return (
                <TouchableOpacity
                  key={c.id ?? i}
                  onPress={() => setSelectedContact(c.name)}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{c.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Choose preset duration</Text>
          <View style={styles.chips}>
            {presets.map(([lbl, val]) => {
              const on = walkDuration === val;
              return (
                <TouchableOpacity key={lbl} onPress={() => setWalkDuration(val)} style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{lbl}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Or enter custom time (minutes)</Text>
          <View style={styles.inlineRow}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              value={customMin}
              onChangeText={setCustomMin}
              placeholder="e.g. 12"
              placeholderTextColor="#9ca3af"
              keyboardType="number-pad"
            />
            <AppButton
              title="Set Time"
              small
              variant="ghost"
              onPress={() => {
                const val = parseInt(customMin, 10);
                if (!val || val < 1 || val > 240) {
                  return showToast('Enter custom walk time between 1 and 240 minutes');
                }
                setWalkDuration(val);
                showToast(`Custom walk time set to ${val} min`);
              }}
            />
          </View>

          <Text style={[styles.muted, { marginVertical: 12 }]}>
            Selected duration:{' '}
            <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.ink }}>
              {walkDuration === 0.33
                ? '20 seconds (Demo)'
                : `${walkDuration} minute${walkDuration === 1 ? '' : 's'}`}
            </Text>
          </Text>

          <AppButton
            title="Start Safe Walk Timer"
            onPress={() => startSafeWalk(selectedContact || data.contacts[0].name)}
          />
        </Card>
      )}
    </View>
  );
};

export const SafeCallScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    callDelay,
    setCallDelay,
    callCaller,
    setCallCaller,
    callAlertFriends,
    toggleCallAlertFriends,
    callState,
    callAlertLog,
    clearCallAlertLog,
    startSafeCall,
    endSafeCall,
    addContact,
    deleteContact,
    showToast,
  } = useApp();
  const styles = useSafeStyles();

  const [callerInput, setCallerInput] = useState(callCaller);
  const [customDelay, setCustomDelay] = useState('');
  const [friendName, setFriendName] = useState('');
  const [friendPhone, setFriendPhone] = useState('');

  const delays = [5, 10, 15, 30];

  return (
    <View>
      <StudentHeader title="📞 Safe Call" onOpenMenu={onOpenMenu} onToggleNotif={onToggleNotif} />

      {callAlertLog ? (
        <Card style={styles.alertLogCard}>
          <Text style={{ fontFamily: FONTS.sansBold, color: COLORS.red }}>
            🚨 Friend Alert Sent ({formatTime(callAlertLog.time)})
          </Text>
          <Text style={styles.muted}>Notified: {callAlertLog.to.join(', ')}</Text>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: COLORS.ink, marginVertical: 6 }}>
            {callAlertLog.msg}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {callAlertLog.firstPh ? (
              <AppButton
                title="Share via WhatsApp"
                small
                variant="ghost"
                onPress={() => openWhatsApp(callAlertLog.firstPh, callAlertLog.msg)}
              />
            ) : null}
            <AppButton title="Okay" small onPress={clearCallAlertLog} />
          </View>
        </Card>
      ) : null}

      <Card>
        {callState === 'wait' ? (
          <View style={{ alignItems: 'center', paddingVertical: 14 }}>
            <Text style={{ fontSize: 36 }}>📲</Text>
            <Text style={[styles.cardHeadTitle, { marginTop: 6 }]}>
              Incoming call from "{callCaller}" in {callDelay} seconds...
            </Text>
            <Text style={[styles.muted, { textAlign: 'center', marginVertical: 8 }]}>
              Keep this screen open. When it rings, answer to excuse yourself safely.
            </Text>
            <AppButton title="Cancel Timer" small variant="ghost" onPress={endSafeCall} />
          </View>
        ) : (
          <>
            <Text style={styles.cardHeadTitle}>Schedule a Fake Incoming Call</Text>
            <Text style={[styles.muted, { marginBottom: 10 }]}>
              Receive a realistic incoming call to step away safely from an uncomfortable situation.
            </Text>

            <Text style={styles.label}>Caller Name (displayed when phone rings)</Text>
            <TextInput
              style={styles.input}
              value={callerInput}
              onChangeText={(t) => {
                setCallerInput(t);
                setCallCaller(t);
              }}
              placeholder="Enter caller name (e.g. Mom, Dad, Best Friend)"
              placeholderTextColor="#9ca3af"
            />
            {data.contacts.length > 0 ? (
              <View style={styles.chips}>
                {data.contacts.map((c, idx) => (
                  <TouchableOpacity
                    key={c.id ?? idx}
                    onPress={() => {
                      setCallerInput(c.name);
                      setCallCaller(c.name);
                    }}
                    style={[styles.chip, callCaller === c.name && styles.chipOn]}
                  >
                    <Text style={[styles.chipTxt, callCaller === c.name && styles.chipTxtOn]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            <Text style={styles.label}>Ring After (Delay Timer)</Text>
            <View style={styles.chips}>
              {delays.map((d) => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setCallDelay(d)}
                  style={[styles.chip, callDelay === d && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, callDelay === d && styles.chipTxtOn]}>{d} seconds</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={[styles.inlineRow, { marginBottom: 10 }]}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                value={customDelay}
                onChangeText={setCustomDelay}
                placeholder="Custom seconds (e.g. 20)"
                placeholderTextColor="#9ca3af"
                keyboardType="number-pad"
              />
              <AppButton
                title="Set Delay"
                small
                variant="ghost"
                onPress={() => {
                  const val = parseInt(customDelay, 10);
                  if (!val || val < 1 || val > 300) {
                    return showToast('Enter custom seconds between 1 and 300');
                  }
                  setCallDelay(val);
                  showToast(`Call delay set to ${val} seconds`);
                }}
              />
            </View>

            <View style={styles.alertToggleBox}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: COLORS.ink }}>
                  Alert my friends automatically
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                  Send an alert to your friends that you may need help when Safe Call triggers
                </Text>
              </View>
              <Switch
                value={callAlertFriends}
                onValueChange={toggleCallAlertFriends}
                trackColor={{ false: '#d6d6cf', true: COLORS.primary }}
                thumbColor="#ffffff"
              />
            </View>

            <AppButton
              title={`📞 Start Safe Call (${callDelay}s)`}
              onPress={() => startSafeCall(callerInput, callDelay)}
            />
          </>
        )}
      </Card>

      <Card>
        <Text style={styles.cardHeadTitle}>👥 My Friends &amp; Emergency Contacts ({data.contacts.length}/6)</Text>
        <Text style={[styles.muted, { marginBottom: 10 }]}>
          Add friends here to select them as caller names or send them automatic alerts.
        </Text>

        {data.contacts.length === 0 ? (
          <Text style={styles.muted}>No friends added yet.</Text>
        ) : (
          data.contacts.map((c, i) => (
            <View key={c.id ?? i} style={styles.friendRow}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.ink }}>{c.name}</Text>
                  <Tag label={c.rel} />
                </View>
                <Text style={styles.muted}>{formatPhone(c.ph)}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <AppButton
                  title="Use Name"
                  small
                  variant="ghost"
                  onPress={() => {
                    setCallerInput(c.name);
                    setCallCaller(c.name);
                  }}
                />
                <AppButton title="Remove" small variant="ghost" onPress={() => deleteContact(i, c.id)} />
              </View>
            </View>
          ))
        )}

        <View style={styles.divider} />
        <TextInput
          style={styles.input}
          value={friendName}
          onChangeText={setFriendName}
          placeholder="Friend's Name"
          placeholderTextColor="#9ca3af"
        />
        <TextInput
          style={styles.input}
          value={friendPhone}
          onChangeText={setFriendPhone}
          placeholder="10-digit Mobile Number"
          placeholderTextColor="#9ca3af"
          keyboardType="number-pad"
          maxLength={10}
        />
        <AppButton
          title="+ Add Friend Contact"
          variant="ghost"
          onPress={async () => {
            const ok = await addContact(friendName, friendPhone, 'Friend');
            if (ok) {
              setCallerInput(friendName.trim());
              setCallCaller(friendName.trim());
              setFriendName('');
              setFriendPhone('');
            }
          }}
        />
      </Card>
    </View>
  );
};

export const SafeCallOverlay: React.FC = () => {
  const { callState, callCaller, callAlertFriends, data, callTalkSeconds, acceptSafeCall, endSafeCall } = useApp();
  const styles = useSafeStyles();
  if (callState !== 'ring' && callState !== 'talk') return null;

  return (
    <GradientBox colors={['#1e293b', '#0b1220']} style={styles.callScreen}>
      {callState === 'ring' ? (
        <>
          <Text style={styles.callStateEyebrow}>INCOMING CALL</Text>
          <Text style={styles.callerBig}>{callCaller}</Text>
          <Text style={{ color: '#cbd5e1', fontFamily: FONTS.sans, fontSize: 15 }}>
            Mobile · {COLLEGE_NAME}
          </Text>
          {callAlertFriends ? (
            <Tag label={`🔔 Friend alert sent to ${data.contacts.length} contact(s)`} tone="Low" style={{ marginTop: 14 }} />
          ) : null}
          <View style={styles.callButtons}>
            <TouchableOpacity onPress={endSafeCall} style={[styles.circleCallBtn, { backgroundColor: '#dc2626' }]}>
              <Text style={styles.circleCallTxt}>✖</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={acceptSafeCall} style={[styles.circleCallBtn, { backgroundColor: '#16a34a' }]}>
              <Text style={styles.circleCallTxt}>📞</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <Text style={{ color: '#94a3b8', fontFamily: FONTS.sans, fontSize: 14 }}>Connected with</Text>
          <Text style={styles.callerBig}>{callCaller}</Text>
          <Text style={styles.talkTimer}>{mmss(callTalkSeconds)}</Text>
          <Text style={styles.talkPrompt}>
            Speak calmly: “Yes, I am on my way right now.” Walk steadily toward a crowded area or security post.
          </Text>
          <TouchableOpacity
            onPress={endSafeCall}
            style={[styles.circleCallBtn, { backgroundColor: '#dc2626', marginTop: 48 }]}
          >
            <Text style={styles.circleCallTxt}>✖</Text>
          </TouchableOpacity>
        </>
      )}
    </GradientBox>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  muted: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 2,
  },
  bigTimer: {
    fontFamily: FONTS.display,
    fontSize: 54,
    color: COLORS.ink,
    marginVertical: 10,
  },
  label: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.ink,
    marginBottom: 6,
    marginTop: 6,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#dcdcd5',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  chipOn: {
    backgroundColor: COLORS.inkDark,
    borderColor: COLORS.inkDark,
  },
  chipTxt: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.ink,
  },
  chipTxtOn: {
    color: '#ffffff',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#e3e8f2',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: COLORS.ink,
    backgroundColor: '#ffffff',
    marginBottom: 10,
  },
  alertLogCard: {
    borderLeftWidth: 5,
    borderLeftColor: COLORS.red,
    backgroundColor: '#fffbfb',
  },
  cardHeadTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 15.5,
    color: COLORS.ink,
  },
  alertToggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    padding: 12,
    borderRadius: 12,
    marginVertical: 10,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f0',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.lineAlt,
    marginVertical: 12,
  },
  callScreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 99,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  callStateEyebrow: {
    color: '#94a3b8',
    fontFamily: FONTS.sansMedium,
    fontSize: 14,
    letterSpacing: 1.4,
  },
  callerBig: {
    fontFamily: FONTS.display,
    fontSize: 42,
    color: '#ffffff',
    marginVertical: 8,
    textAlign: 'center',
  },
  callButtons: {
    flexDirection: 'row',
    gap: 64,
    marginTop: 72,
  },
  circleCallBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  circleCallTxt: {
    color: '#ffffff',
    fontSize: 26,
  },
  talkTimer: {
    fontFamily: FONTS.sansBold,
    fontSize: 24,
    color: '#a5f3fc',
  },
  talkPrompt: {
    color: '#cbd5e1',
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    textAlign: 'center',
    maxWidth: 300,
    marginTop: 14,
    lineHeight: 21,
  },
});
