import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { ClosetButton, ClosetField } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage, saveProfileSettings } from '@/features/auth/userProfile';
import ColorDots from '@/onboarding/components/ColorDots';
import PreferenceChip from '@/onboarding/components/PreferenceChip';
import { COLORS, GENDERS, OCCASIONS, SIZES, STYLES } from '@/onboarding/options';

import { SettingsPage } from '../components/SettingsPage';

function toggled(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export default function StyleAndFitScreen() {
  const router = useRouter();
  const { user, profile, setProfile } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [gender, setGender] = useState(profile?.gender ?? null);
  const [styleTags, setStyleTags] = useState(profile?.preferred_styles ?? []);
  const [colors, setColors] = useState((profile?.preferred_colors ?? []).filter((color) => !color.startsWith('#')));
  const [occasions, setOccasions] = useState(profile?.common_occasions ?? []);
  const [topSize, setTopSize] = useState(profile?.top_size ?? null);
  const [bottomSize, setBottomSize] = useState(profile?.bottom_size ?? null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!user?.id || saving) return;
    if (!name.trim()) {
      Alert.alert('Add your name', 'Closette uses it to greet you.');
      return;
    }
    setSaving(true);
    try {
      setProfile(
        await saveProfileSettings(user.id, {
          display_name: name.trim(),
          gender,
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

  const chips = (options: string[], isSelected: (value: string) => boolean, onPress: (value: string) => void, square = false) => (
    <View style={[styles.chips, square && styles.sizes]}>
      {options.map((option) => (
        <PreferenceChip
          key={option}
          label={option}
          shape={square ? 'size' : 'pill'}
          selected={isSelected(option)}
          onPress={() => onPress(option)}
        />
      ))}
    </View>
  );

  return (
    <SettingsPage
      title="You and your style"
      subtitle="Change what you told us when you signed up."
      footer={<ClosetButton label="Save" busy={saving} onPress={() => void save()} />}>
      <ClosetField
        label="Name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        autoComplete="name"
        maxLength={60}
      />

      <Text style={styles.section}>Gender</Text>
      {chips(GENDERS, (value) => gender === value, (value) => setGender((current) => (current === value ? null : value)))}

      <Text style={styles.section}>Vibes</Text>
      {chips(STYLES, (value) => styleTags.includes(value), (value) => setStyleTags((list) => toggled(list, value)))}

      <Text style={styles.section}>Favorite colors</Text>
      <ColorDots colors={COLORS} selected={colors} onToggle={(value) => setColors((list) => toggled(list, value))} />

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
  section: { ...Type.headingSmall, color: Closet.ivory, marginTop: 8, marginBottom: -4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizes: { flexWrap: 'nowrap', justifyContent: 'space-between' },
});
