import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Hook, IconButton, Icons } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';

interface OnboardingHeaderProps {
  step: number;
  total?: number;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  onSignOut?: () => void;
}

/** The hook slides along a brass rail as the steps go by. */
export default function OnboardingHeader({
  step,
  total = 5,
  title,
  subtitle,
  onBack,
  onSignOut,
}: OnboardingHeaderProps) {
  const progress = Math.min(1, Math.max(0, step / (total + 1)));

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        {onBack ? <IconButton icon={Icons.back} label="Back" onPress={onBack} /> : null}
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Step ${step} of ${total}`}
          style={styles.rail}>
          <View style={styles.railEmpty} />
          <View style={[styles.railDone, { width: `${progress * 100}%` }]} />
          <View style={[styles.hook, { left: `${progress * 100}%` }]}>
            <Hook size={28} />
          </View>
        </View>
        {onSignOut ? (
          <Pressable accessibilityRole="button" onPress={onSignOut} hitSlop={8}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        ) : null}
      </View>
      {title ? (
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      ) : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', gap: 8, marginBottom: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  rail: { flex: 1, height: 34, justifyContent: 'center' },
  railEmpty: { height: 4, borderRadius: 3, backgroundColor: Closet.edge },
  railDone: { position: 'absolute', left: 0, height: 4, borderRadius: 3, ...Surface.metal },
  hook: { position: 'absolute', top: 5, marginLeft: -20 },
  signOutText: { ...Type.smallBold, color: Closet.muted },
  title: { ...Type.display, color: Closet.ivory },
  subtitle: { ...Type.body, color: Closet.muted },
});
