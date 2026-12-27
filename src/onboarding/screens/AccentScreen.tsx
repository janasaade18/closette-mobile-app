import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Drawer, Icons } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';
import OnboardingStep from '@/onboarding/components/OnboardingStep';
import { ACCENTS } from '@/onboarding/options';
import { useOnboarding } from '@/onboarding/OnboardingContext';

interface AccentScreenProps {
  onContinue: () => void;
  onBack?: () => void;
  onSignOut?: () => void;
}

export default function AccentScreen({
  onContinue,
  onBack,
  onSignOut,
}: AccentScreenProps) {
  const { preferences, saveStep } = useOnboarding();
  const [accentColor, setAccentColor] = useState(
    ACCENTS.find((color) => color === preferences.accentColor) ?? ACCENTS[0],
  );

  const handleContinue = () => {
    saveStep(6, {
      accentColor,
      preferredColors: preferences.preferredColors.length
        ? preferences.preferredColors
        : [accentColor],
    });
    onContinue();
  };

  const greeting = preferences.name?.trim()
    ? `Good morning, ${preferences.name.trim()}`
    : 'Good morning';

  return (
    <OnboardingStep
      step={5}
      title="Make it yours"
      subtitle="Choose an accent color. You can change it anytime in settings."
      action="Finish setup"
      onAction={handleContinue}
      onBack={onBack}
      onSignOut={onSignOut}>
      <View style={styles.accents}>
        {ACCENTS.map((color, index) => {
          const on = accentColor === color;
          return (
            <Pressable
              key={color}
              accessibilityRole="button"
              accessibilityLabel={`Accent color ${index + 1}`}
              accessibilityState={{ selected: on }}
              onPress={() => setAccentColor(color)}
              style={[styles.accent, index === 0 ? Surface.brass : { backgroundColor: color }, on && styles.accentOn]}>
              {on ? <SymbolView name={Icons.check} size={22} tintColor={Closet.ink} /> : null}
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.preview, { borderColor: accentColor }]}>
        <Text style={styles.previewTitle}>{greeting}</Text>
        <Text style={styles.previewBody}>Your outfit for 18° and rainy weather</Text>
        <View style={styles.board}>
          <View style={styles.light} />
          <Image source={require('@/assets/images/closet/trench.webp')} style={styles.trench} contentFit="contain" />
          <Image source={require('@/assets/images/closet/loafers.webp')} style={styles.loafers} contentFit="contain" />
          <Image source={require('@/assets/images/closet/striped.webp')} style={styles.shirt} contentFit="contain" />
          <Image source={require('@/assets/images/closet/jeans.webp')} style={styles.jeans} contentFit="contain" />
        </View>
      </View>

      <Drawer
        title="Morning outfit reminder"
        subtitle="Turn it on in your profile and pick the time"
        icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
      />
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  accents: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 24 },
  accent: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'transparent',
  },
  accentOn: { borderColor: Closet.ivory },
  preview: { borderRadius: 20, padding: 18, gap: 8, borderWidth: 1, marginBottom: 24, ...Surface.drawer },
  previewTitle: { ...Type.heading, color: Closet.ivory },
  previewBody: { ...Type.small, color: Closet.muted },
  board: { height: 168, borderRadius: 14, marginTop: 6, overflow: 'hidden', backgroundColor: Closet.lining },
  light: { position: 'absolute', top: 0, right: 0, left: 0, height: 28, ...Surface.light },
  trench: { position: 'absolute', left: '6%', top: 8, width: '24%', height: 116 },
  loafers: { position: 'absolute', left: '12%', top: 128, width: '12%', height: 32 },
  shirt: { position: 'absolute', left: '49%', top: 10, width: '23%', height: 62 },
  jeans: { position: 'absolute', left: '54%', top: 72, width: '14%', height: 88 },
});
