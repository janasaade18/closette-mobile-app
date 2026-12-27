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
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BrassSwitch,
  type ClosetIcon,
  Drawer,
  Icons,
  SectionTitle,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import {
  authErrorMessage,
  saveMorningReminderPreferences, saveProfileSettings,
} from '@/features/auth/userProfile';
import { avatarImageUrl, removeAvatar, uploadAvatar } from '@/features/catalog/api';
import { useCart } from '@/features/orders/CartContext';
import {
  DEFAULT_MORNING_REMINDER_TIME,
  ReminderTimePickerModal,
  ensurePermission,
  formatReminderTime,
  hasNotificationPermission,
  syncEventReminders,
  syncReminders,
} from '@/features/notifications';
import { supabase } from '@/lib/supabase';
import { ACCENTS } from '@/onboarding/options';

const ICONS = {
  receipt: { ios: 'list.bullet.rectangle', android: 'receipt_long', web: 'receipt_long' },
  morning: { ios: 'sun.horizon', android: 'wb_twilight', web: 'wb_twilight' },
  event: { ios: 'calendar', android: 'event', web: 'event' },
  weather: { ios: 'cloud.sun', android: 'partly_cloudy_day', web: 'partly_cloudy_day' },
  lock: { ios: 'lock', android: 'lock', web: 'lock' },
  key: { ios: 'key', android: 'key', web: 'key' },
} as const satisfies Record<string, ClosetIcon>;

export default function ProfileSettingsScreen() {
  const router = useRouter();
  const { user, profile, setProfile, refreshProfile, signOut } = useAuth();
  const { itemCount } = useCart();
  const [accent, setAccent] = useState(
    ACCENTS.find((color) => color === profile?.accent_color) ?? ACCENTS[0],
  );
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

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : null;
  const about = [
    profile?.location?.trim() || null,
    memberSince ? `member since ${memberSince}` : null,
  ].filter(Boolean);

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Update profile photo"
          onPress={handleProfileCardPress}
          style={styles.person}>
          <View style={styles.avatar}>
            {photoUrl ? (
              <Image source={{ uri: photoUrl }} style={styles.avatarImage} />
            ) : (
              <SymbolView
                name={{ ios: 'person', android: 'person', web: 'person' }}
                tintColor={Closet.ink}
                size={34}
              />
            )}
            {updatingPhoto ? (
              <View style={styles.avatarOverlay}>
                <ActivityIndicator color={Closet.ivory} />
              </View>
            ) : null}
          </View>
          <View style={styles.personWords}>
            <Text accessibilityRole="header" style={styles.name} numberOfLines={1}>
              {profile?.display_name || 'Closette member'}
            </Text>
            {about.length ? (
              <Text style={styles.about} numberOfLines={1}>
                {about.join(', ')}
              </Text>
            ) : null}
            {profile?.email ? (
              <Text style={styles.about} numberOfLines={1}>
                {profile.email}
              </Text>
            ) : null}
          </View>
        </Pressable>

        <View style={styles.group}>
          <SectionTitle title="Your things" />
          <Drawer
            title="You and your style"
            subtitle="Name, vibes, sizes, occasions"
            icon={Icons.hanger}
            onPress={() => router.push('/style-and-fit')}
          />
          <Drawer
            title="See it on me"
            subtitle="Your photo and your looks"
            icon={Icons.person}
            onPress={() => router.push('/see-it-on-me')}
          />
          <Drawer
            title="Order history"
            subtitle="Track what you bought"
            icon={ICONS.receipt}
            onPress={() => router.push('/orders')}
          />
          <Drawer
            title="Shopping cart"
            subtitle={itemCount > 0 ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'}` : 'Nothing in it yet'}
            icon={Icons.bag}
            onPress={() => router.push('/cart')}
          />
        </View>

        <View style={styles.group}>
          <SectionTitle title="Reminders and weather" />
          {Platform.OS !== 'web' ? (
            <>
              <Drawer
                title="Morning reminder"
                subtitle={
                  reminderEnabled ? `Every day at ${formatReminderTime(reminderTime)}` : 'Off. Tap to pick a time'
                }
                icon={ICONS.morning}
                accessibilityLabel="Choose the morning reminder time"
                onPress={() => {
                  if (!savingReminder) setCustomTimeOpen(true);
                }}
                right={
                  <BrassSwitch
                    label="Morning reminder"
                    value={reminderEnabled}
                    disabled={savingReminder}
                    onValueChange={(value) => {
                      void handleToggleReminder(value);
                    }}
                  />
                }
              />
              <Drawer
                title="Event reminders"
                subtitle="7:00 PM the evening before important events"
                icon={ICONS.event}
                right={
                  <BrassSwitch
                    label="Event reminders"
                    value={eventRemindersOn}
                    disabled={savingEventReminders}
                    onValueChange={(value) => {
                      void handleToggleEventReminders(value);
                    }}
                  />
                }
              />
            </>
          ) : null}
          <Drawer
            title="Use my city for outfits"
            subtitle={profile?.location?.trim() || 'Muse dresses you for the weather'}
            icon={ICONS.weather}
            right={
              <BrassSwitch
                label="Use my city for outfits"
                value={weatherEnabled}
                onValueChange={(value) =>
                  void saveSetting(
                    { weather_aware: value },
                    () => setWeatherEnabled(value),
                    () => setWeatherEnabled(!value),
                  )
                }
              />
            }
          />
        </View>

        <View style={styles.group}>
          <SectionTitle title="App and account" />
          <Drawer
            title="Accent color"
            right={
              <View style={styles.accents}>
                {ACCENTS.map((option, index) => (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityLabel={`Accent color ${index + 1}`}
                    accessibilityState={{ selected: accent === option }}
                    hitSlop={5}
                    onPress={() =>
                      void saveSetting(
                        { accent_color: option },
                        () => setAccent(option),
                        () => setAccent(accent),
                      )
                    }
                    style={[
                      styles.accent,
                      index === 0 ? Surface.brass : { backgroundColor: option },
                      accent === option && styles.accentOn,
                    ]}
                  />
                ))}
              </View>
            }
          />
          <Drawer
            title="Privacy and data"
            subtitle="What we keep, and how to remove it"
            icon={ICONS.lock}
            onPress={() => router.push('/privacy')}
          />
          <Drawer
            title="Change password"
            subtitle="Pick a new one for this account"
            icon={ICONS.key}
            onPress={() => router.push('/password')}
          />
        </View>

        <Pressable accessibilityRole="button" onPress={confirmLogout} style={styles.logout}>
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </ScrollView>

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
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 124, gap: 26 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: Closet.lining,
    borderWidth: 2,
    borderColor: Closet.brass,
  },
  avatarImage: { width: 72, height: 72 },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.scrim,
  },
  personWords: { flex: 1, gap: 1 },
  name: { ...Type.title, color: Closet.ivory },
  about: { ...Type.small, color: Closet.muted },
  group: { gap: 10 },
  accents: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  accent: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
  accentOn: { borderColor: Closet.ivory },
  logout: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  logoutText: { ...Type.label, color: Closet.brass },
});
