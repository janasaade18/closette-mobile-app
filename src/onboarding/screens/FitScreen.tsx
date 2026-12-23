import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import OnboardingHeader from '@/onboarding/components/OnboardingHeader';
import PreferenceChip from '@/onboarding/components/PreferenceChip';
import PrimaryButton from '@/onboarding/components/PrimaryButton';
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
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="dark" />
      <OnboardingHeader
        step={3}
        title="Your fit"
        subtitle="Helps Muse and See it on me suggest the right sizes."
        onBack={onBack}
        onSignOut={onSignOut}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>Top size</Text>
        <View style={styles.row}>
          {SIZES.map((size) => (
            <PreferenceChip
              key={`top-${size}`}
              label={size}
              shape="circle"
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
              shape="circle"
              selected={bottomSize === size}
              onPress={() => setBottomSize(size)}
            />
          ))}
        </View>
      </ScrollView>

      <PrimaryButton title="Continue" onPress={handleContinue} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.canvas,
    paddingHorizontal: 24,
    paddingTop: 54,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingBottom: 24,
  },
  label: {
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginBottom: 10,
    marginTop: 18,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
});
