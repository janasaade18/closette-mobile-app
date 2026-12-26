import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { LitBox } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import OnboardingStep from '@/onboarding/components/OnboardingStep';
import PreferenceChip from '@/onboarding/components/PreferenceChip';
import { SIZES } from '@/onboarding/options';
import { useOnboarding } from '@/onboarding/OnboardingContext';

interface FitScreenProps {
  onContinue: () => void;
  onBack?: () => void;
  onSignOut?: () => void;
}

export default function FitScreen({
  onContinue,
  onBack,
  onSignOut,
}: FitScreenProps) {
  const { preferences, saveStep } = useOnboarding();
  const [topSize, setTopSize] = useState(preferences.topSize ?? '');
  const [bottomSize, setBottomSize] = useState(preferences.bottomSize ?? '');

  const handleContinue = () => {
    saveStep(4, {
      topSize: topSize || undefined,
      bottomSize: bottomSize || undefined,
    });
    onContinue();
  };

  return (
    <OnboardingStep
      step={3}
      title="Your fit"
      subtitle="Shop picks open on the right size, so you never have to guess."
      onAction={handleContinue}
      onBack={onBack}
      onSignOut={onSignOut}>
      <Text style={styles.label}>Top size</Text>
      <View style={styles.row}>
        {SIZES.map((size) => (
          <PreferenceChip
            key={`top-${size}`}
            label={size}
            shape="size"
            selected={topSize === size}
            onPress={() => setTopSize(size)}
          />
        ))}
      </View>

      <Text style={styles.label}>Bottom size</Text>
      <View style={styles.row}>
        {SIZES.map((size) => (
          <PreferenceChip
            key={`bottom-${size}`}
            label={size}
            shape="size"
            selected={bottomSize === size}
            onPress={() => setBottomSize(size)}
          />
        ))}
      </View>

      <LitBox shelf>
        <View style={styles.clothes}>
          <Image source={require('@/assets/images/closet/blouse.webp')} style={styles.blouse} contentFit="contain" />
          <Image source={require('@/assets/images/closet/jeans.webp')} style={styles.jeans} contentFit="contain" />
        </View>
      </LitBox>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  label: { ...Type.headingSmall, color: Closet.ivory, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginBottom: 24 },
  clothes: { height: 196, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 16 },
  blouse: { width: 124, height: 134 },
  jeans: { width: 80, height: 178 },
});
