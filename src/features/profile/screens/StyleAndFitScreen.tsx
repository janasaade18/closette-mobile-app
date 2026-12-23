import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage, saveProfileSettings } from '@/features/auth/userProfile';
import PreferenceChip from '@/onboarding/components/PreferenceChip';
import PrimaryButton from '@/onboarding/components/PrimaryButton';
import { COLORS, OCCASIONS, SIZES, STYLES } from '@/onboarding/options';

import { SettingsPage } from '../components/SettingsPage';

function toggled(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export default function StyleAndFitScreen() {
  const router = useRouter();
  const { user, profile, setProfile } = useAuth();
  const [styleTags, setStyleTags] = useState(profile?.preferred_styles ?? []);
  const [colors, setColors] = useState((profile?.preferred_colors ?? []).filter((color) => !color.startsWith('#')));
  const [occasions, setOccasions] = useState(profile?.common_occasions ?? []);
  const [topSize, setTopSize] = useState(profile?.top_size ?? null);
  const [bottomSize, setBottomSize] = useState(profile?.bottom_size ?? null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!user?.id || saving) return;
    setSaving(true);
    try {
      setProfile(
        await saveProfileSettings(user.id, {
          preferred_styles: styleTags,
          preferred_colors: colors,
          common_occasions: occasions,
          top_size: topSize,
          bottom_size: bottomSize,
        }),
      );
      if (router.canGoBack()) router.back();
      else router.replace('/profile');
    } catch (error) {
      Alert.alert('Could not save', authErrorMessage(error));
      setSaving(false);
    }
  };

  const chips = (options: string[], isSelected: (value: string) => boolean, onPress: (value: string) => void, round = false) => (
    <View style={styles.chips}>
      {options.map((option) => (
        <PreferenceChip
          key={option}
          label={option}
          shape={round ? 'circle' : 'pill'}
          selected={isSelected(option)}
          onPress={() => onPress(option)}
        />
      ))}
    </View>
  );

  return (
    <SettingsPage
      title="Style & fit"
      subtitle="Change what you told us when you signed up."
      footer={
        <PrimaryButton
          title={saving ? 'Saving…' : 'Save'}
          onPress={() => void save()}
          disabled={saving}
        />
      }>
      <Text style={styles.section}>Vibes</Text>
      {chips(STYLES, (value) => styleTags.includes(value), (value) => setStyleTags((list) => toggled(list, value)))}

      <Text style={styles.section}>Favorite colors</Text>
      {chips(COLORS, (value) => colors.includes(value), (value) => setColors((list) => toggled(list, value)))}

      <Text style={styles.section}>Occasions</Text>
      {chips(OCCASIONS, (value) => occasions.includes(value), (value) => setOccasions((list) => toggled(list, value)))}

      <Text style={styles.section}>Top size</Text>
      {chips(SIZES, (value) => topSize === value, (value) => setTopSize((size) => (size === value ? null : value)), true)}

      <Text style={styles.section}>Bottom size</Text>
      {chips(SIZES, (value) => bottomSize === value, (value) => setBottomSize((size) => (size === value ? null : value)), true)}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary, marginBottom: -6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
