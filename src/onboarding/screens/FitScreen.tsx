import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import OnboardingHeader from '@/onboarding/components/OnboardingHeader';
import PreferenceChip from '@/onboarding/components/PreferenceChip';
import PrimaryButton from '@/onboarding/components/PrimaryButton';
import { useOnboarding } from '@/onboarding/OnboardingContext';

interface FitScreenProps {
  onContinue: () => void;
  onBack?: () => void;
  onSignOut?: () => void;
}

const sizes = ['XS', 'S', 'M', 'L', 'XL'];

function validateHeight(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return 'Enter a height between 100 and 250 cm.';
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 100 || value > 250) {
    return 'Enter a height between 100 and 250 cm.';
  }
  return null;
}

export default function FitScreen({
  onContinue,
  onBack,
  onSignOut,
}: FitScreenProps) {
  const { preferences, saveStep } = useOnboarding();
  const [heightCm, setHeightCm] = useState(preferences.heightCm ?? '');
  const [topSize, setTopSize] = useState(preferences.topSize ?? '');
  const [bottomSize, setBottomSize] = useState(preferences.bottomSize ?? '');
  const [heightError, setHeightError] = useState<string | null>(null);

  const handleHeightChange = (value: string) => {
    setHeightCm(value);
    if (heightError) {
      setHeightError(validateHeight(value));
    }
  };

  const handleContinue = () => {
    const err = validateHeight(heightCm);
    if (err) {
      setHeightError(err);
      return;
    }
    setHeightError(null);
    saveStep(4, {
      heightCm: heightCm.trim() || undefined,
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
        <Text style={styles.label}>Height (cm)</Text>
        <TextInput
          style={styles.input}
          placeholder="170"
          placeholderTextColor={Colors.light.textSecondary}
          keyboardType="number-pad"
          value={heightCm}
          onChangeText={handleHeightChange}
          onBlur={() => setHeightError(validateHeight(heightCm))}
        />
        {heightError ? <Text style={styles.errorText}>{heightError}</Text> : null}

        <Text style={styles.label}>Top size</Text>
        <View style={styles.row}>
          {sizes.map((size) => (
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
          {sizes.map((size) => (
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
  input: {
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 18,
    fontSize: 16,
    fontFamily: Typeface.body,
    color: Colors.light.text,
    backgroundColor: Colors.light.backgroundElement,
  },
  errorText: {
    marginTop: 6,
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.rust,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
});
