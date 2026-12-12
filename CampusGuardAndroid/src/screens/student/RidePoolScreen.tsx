import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONTS, ThemePalette } from '../../constants/theme';
import { formatTime } from '../../constants/campusData';
import { RidePool, StudentUser } from '../../types';
import { useApp } from '../../context/AppContext';
import { dialNumber, openWhatsApp } from '../../native/CampusNative';
import { StudentHeader } from '../../components/StudentChrome';
import { AppButton, Avatar, Card, GradientBox, SectionLabel, Tag, useKeyboardHeight, useThemeUI } from '../../components/UI';

export const RidePoolScreen: React.FC<{
  onOpenMenu: () => void;
  onToggleNotif: () => void;
}> = ({ onOpenMenu, onToggleNotif }) => {
  const {
    data,
    setStudentScreen,
    createRidePool,
    joinRidePool,
    leaveRidePool,
    completeRidePool,
    deleteRidePool,
    flagRideSpam,
  } = useApp();
  const user = data.user as StudentUser | null;
  const currentSid = user?.sid || '';
  const { colors } = useThemeUI();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const kbHeight = useKeyboardHeight();

  const [modeFilter, setModeFilter] = useState<'All' | 'Car' | 'Bike'>('All');
  const [statusFilter, setStatusFilter] = useState<'Open' | 'My Rides' | 'All' | 'Completed'>('Open');
  const [search, setSearch] = useState('');
  const [showPostModal, setShowPostModal] = useState(false);

  const [mode, setMode] = useState<'Car' | 'Bike'>('Car');
  const [fromLoc, setFromLoc] = useState('');
  const [toLoc, setToLoc] = useState('Campus Main Gate');
  const [departureTime, setDepartureTime] = useState('Today · 5:15 PM');
  const [seatsTotal, setSeatsTotal] = useState('3');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [notes, setNotes] = useState('');
  const [posting, setPosting] = useState(false);

  const rides = data.ridePools || [];

  const filteredRides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rides.filter((r) => {
      if (modeFilter !== 'All' && r.mode !== modeFilter) return false;
      if (statusFilter === 'Open' && (r.status !== 'Open' || r.seatsLeft <= 0)) return false;
      if (statusFilter === 'Completed' && r.status !== 'Completed') return false;
      if (statusFilter === 'My Rides' && r.studentSid !== currentSid && !r.passengers.some((p) => p.sid === currentSid)) {
        return false;
      }
      if (!q) return true;
      return (
        r.fromLoc.toLowerCase().includes(q) ||
        r.toLoc.toLowerCase().includes(q) ||
        r.driverName.toLowerCase().includes(q) ||
        r.vehicleInfo.toLowerCase().includes(q)
      );
    });
  }, [rides, modeFilter, statusFilter, currentSid, search]);

  const shareRideSafety = async (ride: RidePool) => {
    try {
      await Share.share({
        title: `CampusGuard Carpool Safety Check`,
        message: `CampusGuard Safe Ride:\nDriver: ${ride.driverName} (${ride.studentSid} · ${ride.driverMobile})\nVehicle: ${ride.mode} · ${ride.vehicleInfo}\nRoute: ${ride.fromLoc} → ${ride.toLoc}\nDeparture: ${ride.departureTime}`,
      });
    } catch {}
  };

  const openSeatsCount = useMemo(
    () => rides.reduce((sum, r) => sum + (r.status === 'Open' ? r.seatsLeft : 0), 0),
    [rides]
  );

  const handleCreateRide = async () => {
    if (!fromLoc.trim() || !toLoc.trim() || !departureTime.trim()) return;
    setPosting(true);
    const parsedSeats = mode === 'Bike' ? 1 : Math.max(1, Math.min(6, parseInt(seatsTotal, 10) || 2));
    const ok = await createRidePool({
      mode,
      fromLoc: fromLoc.trim(),
      toLoc: toLoc.trim(),
      departureTime: departureTime.trim(),
      seatsTotal: parsedSeats,
      vehicleInfo: vehicleInfo.trim() || (mode === 'Bike' ? 'Two-Wheeler (Helmet Ready)' : 'Student Carpool'),
      notes: notes.trim() || 'Share fuel cost equally & save energy.',
    });
    setPosting(false);
    if (ok) {
      setShowPostModal(false);
      setFromLoc('');
      setVehicleInfo('');
      setNotes('');
    }
  };

  const renderRideCard = (ride: RidePool) => {
    const isDriver = ride.studentSid === currentSid;
    const isJoined = ride.passengers.some((p) => p.sid === currentSid);
    const estCo2SavedKg = ride.mode === 'Car' ? '1.8 kg CO₂' : '0.9 kg CO₂';

    return (
      <Card key={ride.id} style={styles.rideCard}>
        <View style={styles.rideTopRow}>
          <View style={styles.driverRow}>
            <Avatar name={ride.driverName} size="sm" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.driverName} numberOfLines={1}>
                {ride.driverName} {isDriver ? '(You)' : ''}
              </Text>
              <Text style={styles.rideMeta}>
                {ride.mode === 'Car' ? '🚗 Carpool' : '🏍️ Bikepool'} · {ride.departureTime} · ID {ride.studentSid}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            {(ride.spamReports || 0) > 0 ? (
              <Tag label={`🚩 ${ride.spamReports} Flag`} tone="High" />
            ) : null}
            <Tag
              label={ride.status === 'Completed' ? 'Completed' : ride.seatsLeft > 0 ? `${ride.seatsLeft}/${ride.seatsTotal} left` : 'Full'}
              tone={ride.status === 'Completed' ? 'Resolved' : ride.seatsLeft > 0 ? 'Low' : 'Medium'}
            />
          </View>
        </View>

        <View style={styles.routeBox}>
          <View style={styles.routeLine}>
            <Text style={styles.routeDot}>●</Text>
            <Text style={styles.routeTxt}>{ride.fromLoc}</Text>
          </View>
          <View style={styles.routeLine}>
            <Text style={[styles.routeDot, { color: COLORS.greenBright }]}>▼</Text>
            <Text style={styles.routeTxt}>{ride.toLoc}</Text>
          </View>
        </View>

        <Text style={styles.vehicleTxt}>🚘 {ride.vehicleInfo} · 🌱 Saves ~{estCo2SavedKg}</Text>
        {ride.notes ? <Text style={styles.notesTxt}>“{ride.notes}”</Text> : null}

        {ride.passengers.length > 0 ? (
          <View style={{ gap: 4 }}>
            <Text style={styles.passengersTxt}>
              Co-riders: {ride.passengers.map((p) => p.name).join(', ')}
            </Text>
            {(isDriver || isJoined) && ride.passengers.map((p) => (
              <View key={p.sid} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 }}>
                <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.muted }}>
                  • {p.name} ({p.sid})
                </Text>
                {p.mobile ? (
                  <TouchableOpacity onPress={() => dialNumber(p.mobile)}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.primary }}>📞 {p.mobile}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        <View style={[styles.actionsRow, { flexWrap: 'wrap' }]}>
          {!isDriver && ride.status !== 'Completed' && (
            <>
              {isJoined ? (
                <AppButton
                  title="Leave Seat"
                  small
                  variant="ghost"
                  onPress={() => leaveRidePool(ride.id)}
                  style={{ flex: 1 }}
                />
              ) : (
                <AppButton
                  title={ride.seatsLeft > 0 ? 'Join Ride' : 'Ride Full'}
                  small
                  variant={ride.seatsLeft > 0 ? 'ok' : 'ghost'}
                  disabled={ride.seatsLeft <= 0}
                  onPress={() => joinRidePool(ride.id)}
                  style={{ flex: 1 }}
                />
              )}
              <TouchableOpacity
                style={styles.contactChip}
                onPress={() => dialNumber(ride.driverMobile)}
              >
                <Text style={styles.contactChipTxt}>📞 Call</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.contactChip, styles.waChip]}
                onPress={() =>
                  openWhatsApp(
                    ride.driverMobile,
                    `Hi ${ride.driverName}, I saw your ${ride.mode} pool (${ride.fromLoc} → ${ride.toLoc}) on CampusGuard!`
                  )
                }
              >
                <Text style={[styles.contactChipTxt, { color: '#15803d' }]}>💬 Chat</Text>
              </TouchableOpacity>
            </>
          )}

          {(isDriver || isJoined) ? (
            <TouchableOpacity
              style={[styles.contactChip, { backgroundColor: '#eef2ff', borderColor: '#c7d2fe' }]}
              onPress={() => shareRideSafety(ride)}
            >
              <Text style={[styles.contactChipTxt, { color: COLORS.primary }]}>🛡️ Share Trip</Text>
            </TouchableOpacity>
          ) : null}

          {isDriver ? (
            <>
              {ride.status !== 'Completed' ? (
                <AppButton
                  title="✓ Complete"
                  small
                  variant="ok"
                  onPress={() => completeRidePool(ride.id)}
                />
              ) : null}
              <AppButton
                title="Cancel"
                small
                variant="red"
                onPress={() => deleteRidePool(ride.id)}
              />
            </>
          ) : (
            <TouchableOpacity
              style={[styles.contactChip, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
              onPress={() => flagRideSpam(ride.id)}
            >
              <Text style={[styles.contactChipTxt, { color: '#b91c1c' }]}>🚩 Spam</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.postedAgo}>Posted {formatTime(ride.createdAt)}</Text>
      </Card>
    );
  };

  return (
    <View>
      <StudentHeader
        title="Car & Bike Pool"
        subtitle="Green Commute · Save Fuel & CO₂"
        onOpenMenu={onOpenMenu}
        onToggleNotif={onToggleNotif}
      />
      <View style={styles.scroll}>
        <GradientBox colors={['#047857', '#0d9488']} borderRadius={20} style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>Share Your Ride to Campus</Text>
              <Text style={styles.heroSub}>
                Drop your route details, fill empty seats, cut traffic & save energy together.
              </Text>
            </View>
            <Text style={styles.heroEmoji}>🚗</Text>
          </View>
          <View style={styles.heroStats}>
            <View style={styles.heroStatPill}>
              <Text style={styles.heroStatVal}>{rides.length}</Text>
              <Text style={styles.heroStatLbl}>Active Rides</Text>
            </View>
            <View style={styles.heroStatPill}>
              <Text style={styles.heroStatVal}>{openSeatsCount}</Text>
              <Text style={styles.heroStatLbl}>Open Seats</Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowPostModal(true)}
              style={styles.postHeroBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.postHeroBtnTxt}>+ Drop Ride</Text>
            </TouchableOpacity>
          </View>
        </GradientBox>

        <View style={styles.filterRow}>
          {(['All', 'Car', 'Bike'] as const).map((tab) => {
            const active = modeFilter === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setModeFilter(tab)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterTxt, active && styles.filterTxtActive]}>
                  {tab === 'All' ? 'All Modes' : tab === 'Car' ? '🚗 Carpool' : '🏍️ Bikepool'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {(['Open', 'My Rides', 'All', 'Completed'] as const).map((st) => {
            const on = statusFilter === st;
            return (
              <TouchableOpacity
                key={st}
                onPress={() => setStatusFilter(st)}
                style={[
                  styles.filterPill,
                  { flex: 0, paddingHorizontal: 12, paddingVertical: 6 },
                  on && { backgroundColor: COLORS.inkDark, borderColor: COLORS.inkDark },
                ]}
              >
                <Text style={[styles.filterTxt, { fontSize: 12 }, on && { color: '#ffffff' }]}>{st}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TextInput
          style={styles.searchInput}
          placeholder="Search route, area, student or vehicle..."
          placeholderTextColor={COLORS.muted}
          value={search}
          onChangeText={setSearch}
        />

        <SectionLabel text={`Available Rides (${filteredRides.length})`} />

        {filteredRides.length === 0 ? (
          <Card>
            <Text style={styles.emptyTxt}>
              No matching rides yet. Tap “+ Drop Ride” above to share your commute!
            </Text>
          </Card>
        ) : (
          filteredRides.map(renderRideCard)
        )}
      </View>

      <Modal visible={showPostModal} transparent animationType="slide" onRequestClose={() => setShowPostModal(false)}>
        <View style={[styles.modalBackdrop, { paddingBottom: kbHeight }]}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Drop Transportation Details</Text>
              <TouchableOpacity onPress={() => setShowPostModal(false)}>
                <Text style={styles.closeTxt}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLbl}>Vehicle Type</Text>
              <View style={styles.modeSwitchRow}>
                {(['Car', 'Bike'] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => {
                      setMode(m);
                      setSeatsTotal(m === 'Bike' ? '1' : '3');
                    }}
                    style={[styles.modeOption, mode === m && styles.modeOptionActive]}
                  >
                    <Text style={[styles.modeOptionTxt, mode === m && styles.modeOptionTxtActive]}>
                      {m === 'Car' ? '🚗 Carpool' : '🏍️ Bikepool'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLbl}>Quick Route Presets</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {[
                    ['Metro Station', `${data.college.code} Main Gate`],
                    [`${data.college.code} Main Gate`, 'City Center'],
                    ['Hostel Zone', 'Main Campus Block'],
                  ].map(([f, t], i) => (
                    <TouchableOpacity
                      key={i}
                      onPress={() => {
                        setFromLoc(f);
                        setToLoc(t);
                      }}
                      style={{ borderWidth: 1, borderColor: COLORS.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#f8fafc' }}
                    >
                      <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 11.5, color: COLORS.ink }}>{f} → {t}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <Text style={styles.fieldLbl}>Pickup / Starting Point *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. LB Nagar / Secunderabad / Hostel Gate"
                placeholderTextColor={COLORS.muted}
                value={fromLoc}
                onChangeText={setFromLoc}
              />

              <Text style={styles.fieldLbl}>Destination *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Campus Main Gate"
                placeholderTextColor={COLORS.muted}
                value={toLoc}
                onChangeText={setToLoc}
              />

              <Text style={styles.fieldLbl}>Departure Time *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Tomorrow · 8:15 AM"
                placeholderTextColor={COLORS.muted}
                value={departureTime}
                onChangeText={setDepartureTime}
              />

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLbl}>Seats Available</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={seatsTotal}
                    onChangeText={setSeatsTotal}
                  />
                </View>
                <View style={{ flex: 2 }}>
                  <Text style={styles.fieldLbl}>Vehicle Details</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Swift Dzire / Activa 6G"
                    placeholderTextColor={COLORS.muted}
                    value={vehicleInfo}
                    onChangeText={setVehicleInfo}
                  />
                </View>
              </View>

              <Text style={styles.fieldLbl}>Notes (Helmet, fuel split, stops)</Text>
              <TextInput
                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                multiline
                placeholder="Extra helmet available, passing via Habsiguda Metro..."
                placeholderTextColor={COLORS.muted}
                value={notes}
                onChangeText={setNotes}
              />

              <AppButton
                title={posting ? 'Publishing Ride...' : 'Publish Ride to Students'}
                variant="ok"
                disabled={posting || !fromLoc.trim() || !toLoc.trim() || !departureTime.trim()}
                onPress={handleCreateRide}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const makeStyles = (COLORS: ThemePalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: 14, gap: 12 },
  heroCard: { padding: 16 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroTitle: { color: '#ffffff', fontFamily: FONTS.display, fontSize: 19 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontFamily: FONTS.sans, fontSize: 12.5, marginTop: 4, lineHeight: 18 },
  heroEmoji: { fontSize: 38 },
  heroStats: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  heroStatPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  heroStatVal: { color: '#ffffff', fontFamily: FONTS.sansBold, fontSize: 15 },
  heroStatLbl: { color: 'rgba(255,255,255,0.82)', fontFamily: FONTS.sans, fontSize: 10.5 },
  postHeroBtn: {
    marginLeft: 'auto',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  postHeroBtnTxt: { color: '#047857', fontFamily: FONTS.sansBold, fontSize: 13 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
  },
  filterPillActive: { backgroundColor: '#047857', borderColor: '#047857' },
  filterTxt: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.ink },
  filterTxtActive: { color: '#ffffff' },
  searchInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  rideCard: { gap: 8 },
  rideTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  driverName: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: COLORS.ink },
  rideMeta: { fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.muted, marginTop: 1 },
  routeBox: {
    backgroundColor: COLORS.slateBg,
    borderRadius: 12,
    padding: 10,
    gap: 5,
  },
  routeLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeDot: { fontSize: 10, color: COLORS.primary },
  routeTxt: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.ink, flex: 1 },
  vehicleTxt: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: COLORS.inkDark },
  notesTxt: { fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.muted, fontStyle: 'italic' },
  passengersTxt: { fontFamily: FONTS.sansMedium, fontSize: 12, color: '#047857' },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  contactChip: {
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: '#ffffff',
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  waChip: { borderColor: '#bbf7d0', backgroundColor: '#f0fdf4' },
  contactChipTxt: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: COLORS.ink },
  postedAgo: { fontFamily: FONTS.sans, fontSize: 11, color: COLORS.muted, textAlign: 'right' },
  emptyTxt: { fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.muted, textAlign: 'center', paddingVertical: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    maxHeight: '88%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontFamily: FONTS.display, fontSize: 18, color: COLORS.ink },
  closeTxt: { fontSize: 20, color: COLORS.muted, padding: 4 },
  fieldLbl: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.ink, marginBottom: 5, marginTop: 8 },
  modeSwitchRow: { flexDirection: 'row', gap: 8 },
  modeOption: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modeOptionActive: { backgroundColor: '#ecfdf5', borderColor: '#047857' },
  modeOptionTxt: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.muted },
  modeOptionTxtActive: { color: '#047857' },
  input: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.ink,
    backgroundColor: '#f8fafc',
  },
  twoColRow: { flexDirection: 'row', gap: 10 },
});
