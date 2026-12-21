import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '../../constants/theme';

interface OnboardingHeaderProps {
  step: number;
  total?: number;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  onSignOut?: () => void;
}

export default function OnboardingHeader({
  step,
  total = 5,
  title,
  subtitle,
  onBack,
  onSignOut,
}: OnboardingHeaderProps) {
  const progress = Math.min(1, Math.max(0, step / total));

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          disabled={!onBack}
          style={styles.back}
          hitSlop={8}>
          <Text style={styles.backIcon}>{onBack ? '‹' : ''}</Text>
        </Pressable>
        <View style={styles.track}>
          <View style={[styles.fill, { flex: progress }]} />
          <View style={{ flex: 1 - progress }} />
        </View>
        <Text style={styles.count}>
          {step}/{total}
        </Text>
        {onSignOut ? (
          <Pressable
            accessibilityRole="button"
            onPress={onSignOut}
            hitSlop={8}
            style={styles.signOutBtn}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        ) : null}
      </View>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 8,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 22,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 28,
    lineHeight: 28,
    color: Colors.light.primary,
    fontFamily: Typeface.displayMedium,
  },
  track: {
    flex: 1,
    flexDirection: 'row',
    height: 10,
    borderRadius: 99,
    backgroundColor: Colors.light.bubble,
    overflow: 'hidden',
  },
  fill: {
    height: 10,
    borderRadius: 99,
    backgroundColor: Colors.light.primary,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginBottom: 8,
  },
  count: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    fontFamily: Typeface.body,
    minWidth: 26,
    textAlign: 'right',
  },
  signOutBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  signOutText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
    fontFamily: Typeface.bodyStrong,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: Typeface.display,
    color: Colors.light.text,
    marginBottom: 8,
  },
});
