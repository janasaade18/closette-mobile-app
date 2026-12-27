import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Closet, Surface, Type } from '@/constants/theme';
import ColorDots from '@/onboarding/components/ColorDots';
import OnboardingStep from '@/onboarding/components/OnboardingStep';
import { COLORS, STYLES } from '@/onboarding/options';
import { useOnboarding } from '@/onboarding/OnboardingContext';

/** One garment that stands for each style. */
const PICTURES: Record<string, number> = {
  Minimal: require('@/assets/images/closet/tee.webp'),
  Streetwear: require('@/assets/images/closet/denim.webp'),
  'Smart casual': require('@/assets/images/closet/blazer.webp'),
  Sporty: require('@/assets/images/closet/sneakers.webp'),
  Classic: require('@/assets/images/closet/trench.webp'),
  Boho: require('@/assets/images/closet/tote.webp'),
  Y2K: require('@/assets/images/closet/heels.webp'),
  Modest: require('@/assets/images/closet/knitdress.webp'),
  Elegant: require('@/assets/images/closet/slipdress.webp'),
  Vintage: require('@/assets/images/closet/skirt.webp'),
};

interface StylePreferencesScreenProps {
  onContinue: () => void;
  onBack?: () => void;
  onSignOut?: () => void;
}

export default function StylePreferencesScreen({
  onContinue,
  onBack,
  onSignOut,
}: StylePreferencesScreenProps) {
  const { preferences, saveStep } = useOnboarding();
  const [selectedStyles, setSelectedStyles] = useState<string[]>(
    preferences.preferredStyles,
  );
  const [selectedColors, setSelectedColors] = useState<string[]>(
    (preferences.preferredColors ?? []).filter((c) => !c.startsWith('#')),
  );

  const toggle = (value: string, current: string[], setCurrent: (next: string[]) => void) => {
    setCurrent(
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const handleContinue = () => {
    saveStep(3, {
      preferredStyles: selectedStyles,
      preferredColors: selectedColors.length
        ? selectedColors
        : preferences.preferredColors,
    });
    onContinue();
  };

  return (
    <OnboardingStep
      step={2}
      title="What’s your vibe?"
      subtitle="Muse remembers these tastes for closet and shop looks."
      onAction={handleContinue}
      onBack={onBack}
      onSignOut={onSignOut}>
      <View style={styles.vibes}>
        {STYLES.map((style) => {
          const on = selectedStyles.includes(style);
          return (
            <Pressable
              key={style}
              accessibilityRole="button"
              accessibilityLabel={style}
              accessibilityState={{ selected: on }}
              onPress={() => toggle(style, selectedStyles, setSelectedStyles)}
              style={styles.vibe}>
              <View style={[styles.box, on && styles.boxOn]}>
                <View style={styles.light} />
                <Image source={PICTURES[style]} style={styles.picture} contentFit="contain" />
              </View>
              <Text style={[styles.name, on && styles.nameOn]} numberOfLines={1}>
                {style}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.section}>Favorite colors</Text>
      <ColorDots
        colors={COLORS}
        selected={selectedColors}
        onToggle={(color) => toggle(color, selectedColors, setSelectedColors)}
      />
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  vibes: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 14 },
  vibe: { width: '30.6%', alignItems: 'center', gap: 7 },
  box: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 14,
    padding: 12,
    overflow: 'hidden',
    backgroundColor: Closet.lining,
    borderWidth: 2.5,
    borderColor: Closet.lining,
  },
  boxOn: { borderColor: Closet.brass },
  light: { position: 'absolute', top: 0, right: 0, left: 0, height: 24, ...Surface.light },
  picture: { flex: 1 },
  name: { ...Type.small, color: Closet.ivory },
  nameOn: { ...Type.smallBold, color: Closet.brassLight },
  section: { ...Type.headingSmall, color: Closet.ivory, marginTop: 24, marginBottom: 12 },
});
