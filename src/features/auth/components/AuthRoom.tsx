import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, Icons, Wordmark } from '@/components/closet';
import { Closet, PageGutter, Surface, Type, Typeface } from '@/constants/theme';
import { isPortal } from '@/features/auth/surface';

/**
 * The page behind every account form. On the phone it is the navy closet, with the
 * buttons at the bottom. On the portal it is one ivory card.
 */
export function AuthRoom({
  title,
  body,
  onBack,
  error,
  info,
  children,
  actions,
}: {
  title: string;
  body?: string;
  onBack?: () => void;
  error?: string | null;
  info?: string | null;
  children: ReactNode;
  actions: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const messages = (
    <>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.error, isPortal && styles.errorIvory]}>
          {error}
        </Text>
      ) : null}
      {info ? <Text style={[styles.info, isPortal && styles.infoIvory]}>{info}</Text> : null}
    </>
  );

  if (isPortal) {
    return (
      <ScrollView
        style={styles.portal}
        contentContainerStyle={styles.portalScroll}
        keyboardShouldPersistTaps="handled">
        <View style={styles.portalCard}>
          <Wordmark size={28} color={Closet.ink} />
          <View style={styles.heading}>
            <Text style={styles.portalTitle}>{title}</Text>
            {body ? <Text style={styles.portalBody}>{body}</Text> : null}
          </View>
          <View style={styles.form}>
            {children}
            {messages}
          </View>
          <View style={styles.portalActions}>{actions}</View>
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.room} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 4, paddingBottom: Math.max(insets.bottom, 12) + 12 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          {onBack ? <IconButton icon={Icons.back} label="Back" onPress={onBack} /> : <View />}
          <Wordmark size={24} />
        </View>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {body ? <Text style={styles.body}>{body}</Text> : null}
        </View>
        <View style={styles.form}>
          {children}
          {messages}
        </View>
        <View style={styles.actions}>{actions}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  scroll: { flexGrow: 1, paddingHorizontal: PageGutter, gap: 22 },
  top: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { gap: 8 },
  title: { ...Type.display, color: Closet.ivory },
  body: { ...Type.body, color: Closet.muted },
  form: { gap: 14 },
  actions: { flexGrow: 1, justifyContent: 'flex-end', gap: 12, paddingTop: 12 },
  error: { ...Type.small, color: Closet.rust },
  errorIvory: { color: Closet.rustInk },
  info: { ...Type.small, color: Closet.olive },
  infoIvory: { color: Closet.oliveInk },
  portal: { flex: 1, backgroundColor: '#F6F0E4' },
  portalScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: PageGutter,
  },
  portalCard: {
    width: '100%',
    maxWidth: 440,
    padding: 28,
    gap: 20,
    borderRadius: 20,
    backgroundColor: Closet.lining,
    borderWidth: 1,
    borderColor: Closet.linen,
  },
  portalTitle: { ...Type.display, fontFamily: Typeface.displayLight, color: Closet.ink },
  portalBody: { ...Type.body, color: Closet.mutedInk },
  portalActions: { gap: 10 },
});
