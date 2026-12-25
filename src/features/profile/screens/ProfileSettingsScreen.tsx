import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import {
  authErrorMessage,
  saveMorningReminderPreferences, saveProfileSettings,
} from '@/features/auth/userProfile';
import { avatarImageUrl, removeAvatar, uploadAvatar } from '@/features/catalog/api';
import { useCart } from '@/features/orders/CartContext';
import {
  DEFAULT_MORNING_REMINDER_TIME,
  MORNING_REMINDER_PRESETS,
  ReminderTimePickerModal,
  ensurePermission,
  formatReminderTime,
  hasNotificationPermission,
  syncEventReminders,
  syncReminders,
} from '@/features/notifications';
import { supabase } from '@/lib/supabase';

const accentOptions = [Colors.light.navySwatch, Colors.light.blueSlate, Colors.light.sand];

function chipLabel(time: string) {
  return time.replace(/^0/, '');
}

export default function ProfileSettingsScreen() {
  const router = useRouter();
  const { user, profile, setProfile, refreshProfile, signOut } = useAuth();
  const { itemCount } = useCart();
  const [accent, setAccent] = useState(profile?.accent_color || accentOptions[0]);
  const [weatherEnabled, setWeatherEnabled] = useState(profile?.weather_aware ?? true);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [eventRemindersOn, setEventRemindersOn] = useState(false);
  const [savingEventReminders, setSavingEventReminders] = useState(false);
  const [pendingReminderTime, setPendingReminderTime] = useState<string | null>(null);
  const [savingReminder, setSavingReminder] = useState(false);
  const [customTimeOpen, setCustomTimeOpen] = useState(false);
  const [pendingPhotoUri, setPendingPhotoUri] = useState<string | null>(null);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);

  const photoUrl = pendingPhotoUri ?? avatarImageUrl(profile?.photo_url ?? null);

  const reminderTime =
    pendingReminderTime ??
    profile?.morning_reminder_time ??
    DEFAULT_MORNING_REMINDER_TIME;

  const isCustomTime = !(MORNING_REMINDER_PRESETS as readonly string[]).includes(
    reminderTime,
  );

  const morningWanted = profile?.morning_reminder_enabled ?? true;
  const eventsWanted = profile?.event_reminders_enabled ?? true;

  // On focus, because notifications can also be allowed from the calendar.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      let mounted = true;
      void hasNotificationPermission().then((granted) => {
        if (!mounted) return;
        setReminderEnabled(morningWanted && granted);
        setEventRemindersOn(eventsWanted && granted);
      });
      return () => {
        mounted = false;
      };
    }, [morningWanted, eventsWanted]),
  );

  /** Shows the change at once, and puts it back if it can't be saved. */
  const saveSetting = async (
    patch: Parameters<typeof saveProfileSettings>[1],
    apply: () => void,
    undo: () => void,
  ) => {
    if (!user?.id) return;
    apply();
    try {
      setProfile(await saveProfileSettings(user.id, patch));
    } catch (error) {
      undo();
      Alert.alert('Could not save', authErrorMessage(error));
    }
  };

  const persistReminder = async (nextEnabled: boolean, nextTime: string) => {
    if (!user?.id) {
      return;
    }
    setSavingReminder(true);
    const prevEnabled = reminderEnabled;
    setReminderEnabled(nextEnabled);
    setPendingReminderTime(nextTime);
    try {
      const updated = await saveMorningReminderPreferences(user.id, {
        morning_reminder_enabled: nextEnabled,
        morning_reminder_time: nextTime,
      });
      setProfile(updated);
      await syncReminders(updated);
      // Allowing notifications here also lets the event reminders through.
      if (nextEnabled) {
        setEventRemindersOn(updated.event_reminders_enabled ?? true);
        await syncEventReminders(user.id, updated);
      }
    } catch (error) {
      setReminderEnabled(prevEnabled);
      Alert.alert('Could not save reminder', authErrorMessage(error));
    } finally {
      setPendingReminderTime(null);
      setSavingReminder(false);
    }
  };

  const handleToggleReminder = async (nextValue: boolean) => {
    if (savingReminder) {
      return;
    }
    if (nextValue) {
      const granted = await ensurePermission();
      if (!granted) {
        setReminderEnabled(false);
        return;
      }
    }
    await persistReminder(nextValue, reminderTime);
  };

  const handleToggleEventReminders = async (nextValue: boolean) => {
    if (!user?.id || savingEventReminders) return;
    if (nextValue && !(await ensurePermission())) {
      setEventRemindersOn(false);
      return;
    }
    setSavingEventReminders(true);
    setEventRemindersOn(nextValue);
    try {
      const updated = await saveProfileSettings(user.id, { event_reminders_enabled: nextValue });
      setProfile(updated);
      await syncEventReminders(user.id, updated);
      if (nextValue) {
        setReminderEnabled(updated.morning_reminder_enabled ?? true);
        await syncReminders(updated);
      }
    } catch (error) {
      setEventRemindersOn(!nextValue);
      Alert.alert('Could not save reminder', authErrorMessage(error));
    } finally {
      setSavingEventReminders(false);
    }
  };

  const handleSelectReminderTime = async (nextTime: string) => {
    if (savingReminder || nextTime === reminderTime) {
      return;
    }
    await persistReminder(reminderEnabled, nextTime);
  };

  const pickNewPhoto = async () => {
    if (!user?.id || updatingPhoto) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    const localUri = result.assets[0].uri;
    setPendingPhotoUri(localUri);
    setUpdatingPhoto(true);
    try {
      const path = await uploadAvatar({ userId: user.id, uri: localUri });
      const publicUrl = avatarImageUrl(path);
      if (!publicUrl) throw new Error('Could not resolve uploaded photo URL.');
      const versionedUrl = `${publicUrl}?v=${Date.now()}`;
      const { error } = await supabase
        .from('users')
        .update({ photo_url: versionedUrl, updated_at: new Date().toISOString() })
        .eq('id', user.id);
      if (error) throw error;
      await refreshProfile();
      setPendingPhotoUri(null);
    } catch (error) {
      setPendingPhotoUri(null);
      Alert.alert('Could not update photo', authErrorMessage(error));
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const clearPhoto = async () => {
    if (!user?.id || updatingPhoto) return;
    setUpdatingPhoto(true);
    try {
      await removeAvatar(user.id);
      const { error } = await supabase
        .from('users')
        .update({ photo_url: null, updated_at: new Date().toISOString() })
        .eq('id', user.id);
      if (error) throw error;
      setPendingPhotoUri(null);
      await refreshProfile();
    } catch (error) {
      Alert.alert('Could not remove photo', authErrorMessage(error));
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const handleProfileCardPress = () => {
    if (updatingPhoto) return;
    if (photoUrl) {
      Alert.alert('Profile photo', 'Update your profile photo.', [
        { text: 'Choose new photo', onPress: () => void pickNewPhoto() },
        { text: 'Remove photo', style: 'destructive', onPress: () => void clearPhoto() },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    void pickNewPhoto();
  };

  const confirmLogout = () =>
    Alert.alert('Log out?', 'You can sign in again whenever you want.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
            router.replace('/sign-in');
          } catch (error) {
            Alert.alert('Could not log out', authErrorMessage(error));
          }
        },
      },
    ]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.screen}>
        <View pointerEvents="none" style={styles.topOrb} />
        <View pointerEvents="none" style={styles.bottomOrb} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <Text style={styles.title}>Settings</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Update profile photo"
            onPress={handleProfileCardPress}
            style={styles.profileCard}>
            <View style={styles.avatar}>
              {photoUrl ? (
                <Image source={{ uri: photoUrl }} style={styles.avatarImage} />
              ) : (
                <SymbolView
                  name={{ ios: 'person.fill', android: 'person', web: 'person' }}
                  tintColor={Colors.light.onPrimary}
                  size={31}
                />
              )}
              {updatingPhoto ? (
                <View style={styles.avatarOverlay}>
                  <ActivityIndicator color={Colors.light.onPrimary} />
                </View>
              ) : null}
            </View>
            <View style={styles.profileCopy}>
              <Text style={styles.profileName}>{profile?.display_name || 'Closette member'}</Text>
              <Text style={styles.profileSubtitle}>{profile?.email || 'Signed in'}</Text>
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/orders')}
            style={styles.settingCard}>
            <View style={styles.settingCopy}>
              <Text style={styles.settingTitle}>Order history</Text>
              <Text style={styles.settingSubtitle}>Track pending, shipped &amp; delivered orders</Text>
            </View>
            <SymbolView
              name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
              tintColor={Colors.light.textSecondary}
              size={19}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/cart')}
            style={styles.settingCard}>
            <View style={styles.settingCopy}>
              <Text style={styles.settingTitle}>Shopping cart</Text>
              <Text style={styles.settingSubtitle}>
                {itemCount > 0
                  ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'} ready for checkout`
                  : 'View items in your cart'}
              </Text>
            </View>
            <SymbolView
              name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
              tintColor={Colors.light.textSecondary}
              size={19}
            />
          </Pressable>

          <View style={styles.settingCard}>
            <View style={styles.settingCopy}><Text style={styles.settingTitle}>Accent colour</Text><Text style={styles.settingSubtitle}>Make the app yours</Text></View>
            <View style={styles.accentOptions}>{accentOptions.map((option) => <Pressable key={option} accessibilityRole="button" accessibilityLabel={`Set accent colour ${option}`} accessibilityState={{ selected: accent === option }} onPress={() => void saveSetting({ accent_color: option }, () => setAccent(option), () => setAccent(accent))} style={[styles.accentOuter, accent === option && { borderColor: option }]}><View style={[styles.accentDot, { backgroundColor: option }]} /></Pressable>)}</View>
          </View>

          <Pressable accessibilityRole="button" onPress={() => router.push('/style-and-fit')} style={styles.settingCard}>
            <View style={styles.settingCopy}><Text style={styles.settingTitle}>Style &amp; fit</Text><Text style={styles.settingSubtitle}>Vibes, sizes, occasions</Text></View>
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={Colors.light.textSecondary} size={19} />
          </Pressable>

          <View style={styles.settingCard}>
            <View style={styles.settingCopy}><Text style={styles.settingTitle}>Weather location</Text><Text style={styles.settingSubtitle}>Use my city for outfits</Text></View>
            <Switch value={weatherEnabled} onValueChange={(value) => void saveSetting({ weather_aware: value }, () => setWeatherEnabled(value), () => setWeatherEnabled(!value))} trackColor={{ false: Colors.light.outlineBlue, true: Colors.light.primary }} thumbColor={Colors.light.onPrimary} ios_backgroundColor={Colors.light.outlineBlue} />
          </View>

          {Platform.OS !== 'web' ? (
            <View style={styles.reminderCard}>
              <View style={styles.reminderHeader}>
                <View style={styles.settingCopy}>
                  <Text style={styles.settingTitle}>Morning reminder</Text>
                  <Text style={styles.settingSubtitle}>
                    {reminderEnabled ? formatReminderTime(reminderTime) : 'Off'}
                  </Text>
                </View>
                <Switch
                  value={reminderEnabled}
                  disabled={savingReminder}
                  onValueChange={(value) => {
                    void handleToggleReminder(value);
                  }}
                  trackColor={{ false: Colors.light.outlineBlue, true: Colors.light.primary }}
                  thumbColor={Colors.light.onPrimary}
                  ios_backgroundColor={Colors.light.outlineBlue}
                />
              </View>
              <View style={[styles.timeChipsRow, !reminderEnabled && styles.timeChipsMuted]}>
                {MORNING_REMINDER_PRESETS.map((preset) => {
                  const selected = reminderTime === preset;
                  return (
                    <Pressable
                      key={preset}
                      accessibilityRole="button"
                      accessibilityLabel={`Set morning reminder to ${formatReminderTime(preset)}`}
                      accessibilityState={{ selected }}
                      disabled={savingReminder}
                      onPress={() => {
                        void handleSelectReminderTime(preset);
                      }}
                      style={[
                        styles.timeChip,
                        selected && styles.timeChipSelected,
                      ]}>
                      <Text
                        style={[
                          styles.timeChipText,
                          selected && styles.timeChipTextSelected,
                        ]}>
                        {chipLabel(preset)}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose custom morning reminder time"
                  accessibilityState={{ selected: isCustomTime }}
                  disabled={savingReminder}
                  onPress={() => setCustomTimeOpen(true)}
                  style={[
                    styles.timeChip,
                    isCustomTime && styles.timeChipSelected,
                  ]}>
                  <Text
                    style={[
                      styles.timeChipText,
                      isCustomTime && styles.timeChipTextSelected,
                    ]}>
                    {isCustomTime ? formatReminderTime(reminderTime) : 'Custom'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {Platform.OS !== 'web' ? (
            <View style={styles.settingCard}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Event reminders</Text>
                <Text style={styles.settingSubtitle}>7:00 PM the evening before important events</Text>
              </View>
              <Switch
                accessibilityLabel="Event reminders"
                value={eventRemindersOn}
                disabled={savingEventReminders}
                onValueChange={(value) => {
                  void handleToggleEventReminders(value);
                }}
                trackColor={{ false: Colors.light.outlineBlue, true: Colors.light.primary }}
                thumbColor={Colors.light.onPrimary}
                ios_backgroundColor={Colors.light.outlineBlue}
              />
            </View>
          ) : null}

          <Pressable accessibilityRole="button" onPress={() => router.push('/privacy')} style={styles.settingCard}>
            <View style={styles.settingCopy}><Text style={styles.settingTitle}>Privacy &amp; data</Text><Text style={styles.settingSubtitle}>You own your closet data</Text></View>
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={Colors.light.textSecondary} size={19} />
          </Pressable>

          <Pressable accessibilityRole="button" onPress={confirmLogout} style={styles.settingCard}>
            <Text style={styles.settingTitle}>Log out</Text>
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={Colors.light.textSecondary} size={19} />
          </Pressable>
        </ScrollView>
      </View>

      {Platform.OS !== 'web' ? (
        <ReminderTimePickerModal
          visible={customTimeOpen}
          initialTime={reminderTime}
          onClose={() => setCustomTimeOpen(false)}
          onConfirm={(nextTime) => {
            setCustomTimeOpen(false);
            void handleSelectReminderTime(nextTime);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas },
  screen: { flex: 1, overflow: 'hidden', backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 132, gap: 10 },
  topOrb: { position: 'absolute', width: 120, height: 120, borderRadius: 60, right: -42, top: -58, backgroundColor: Colors.light.warmOrb },
  bottomOrb: { position: 'absolute', width: 270, height: 270, borderRadius: 135, left: -118, top: '62%', backgroundColor: Colors.light.coolOrb },
  title: { color: Colors.light.primary, fontFamily: Typeface.display, fontSize: 34, lineHeight: 44, marginBottom: 7 },
  profileCard: { minHeight: 99, borderRadius: 30, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 15, backgroundColor: Colors.light.primary, marginBottom: 9 },
  avatar: { width: 65, height: 65, borderRadius: 33, backgroundColor: Colors.light.softBlue, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 65, height: 65 },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(27, 58, 95, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCopy: { flex: 1 },
  profileName: { color: Colors.light.onPrimary, fontFamily: Typeface.display, fontSize: 22 },
  profileSubtitle: { color: Colors.light.onPrimary, fontFamily: Typeface.body, fontSize: 13 },
  settingCard: { minHeight: 72, borderRadius: 27, paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: Colors.light.backgroundElement },
  reminderCard: { borderRadius: 27, paddingHorizontal: 20, paddingVertical: 14, gap: 12, backgroundColor: Colors.light.backgroundElement },
  reminderHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  timeChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeChipsMuted: { opacity: 0.55 },
  timeChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: Colors.light.outlineBlue, backgroundColor: Colors.light.canvas },
  timeChipSelected: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  timeChipText: { color: Colors.light.primary, fontFamily: Typeface.bodyStrong, fontSize: 13 },
  timeChipTextSelected: { color: Colors.light.onPrimary },
  settingCopy: { flex: 1 },
  settingTitle: { color: Colors.light.primary, fontFamily: Typeface.body, fontSize: 16 },
  settingSubtitle: { color: Colors.light.textSecondary, fontFamily: Typeface.body, fontSize: 13, marginTop: 1 },
  accentOptions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  accentOuter: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  accentDot: { width: 26, height: 26, borderRadius: 13 },
});
