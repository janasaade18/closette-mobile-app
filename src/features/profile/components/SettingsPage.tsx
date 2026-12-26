import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';

/** A page opened from the profile: back button, title, scrolling content. */
export function SettingsPage({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TopBar
          title={title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
        />
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={styles.subtitle}>{subtitle}</Text>
          {children}
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, ...Surface.room },
  fill: { flex: 1 },
  content: { paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 32, gap: 16 },
  subtitle: { ...Type.body, color: Closet.muted },
  footer: { paddingHorizontal: PageGutter, paddingVertical: 12 },
});
