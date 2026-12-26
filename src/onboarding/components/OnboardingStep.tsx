import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClosetButton } from '@/components/closet';
import { PageGutter, Surface } from '@/constants/theme';

import OnboardingHeader from './OnboardingHeader';

/** One step of the setup: the rail and title on top, the button at the bottom. */
export default function OnboardingStep({
  step,
  title,
  subtitle,
  action = 'Continue',
  onAction,
  actionDisabled = false,
  onBack,
  onSignOut,
  children,
}: {
  step: number;
  title: string;
  subtitle: string;
  action?: string;
  onAction: () => void;
  actionDisabled?: boolean;
  onBack?: () => void;
  onSignOut?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={[styles.room, { paddingTop: insets.top + 6 }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <OnboardingHeader
          step={step}
          title={title}
          subtitle={subtitle}
          onBack={onBack}
          onSignOut={onSignOut}
        />
        {children}
      </ScrollView>
      <View style={[styles.action, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <ClosetButton label={action} onPress={onAction} disabled={actionDisabled} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingBottom: 20 },
  action: { paddingHorizontal: PageGutter, paddingTop: 8 },
});
