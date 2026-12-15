import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Colors, Typeface } from '@/constants/theme';

export function ClosetLoadingState() {
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.state}>
      <View style={styles.skeletonRow}>
        <View style={styles.skeletonCard} />
        <View style={styles.skeletonCard} />
      </View>
      <View style={styles.skeletonRow}>
        <View style={styles.skeletonCard} />
        <View style={styles.skeletonCard} />
      </View>
      <ActivityIndicator color={Colors.light.primary} style={styles.spinner} />
      <Text style={styles.body}>Loading your closet…</Text>
    </Animated.View>
  );
}

export function ClosetErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.state}>
      <Text style={styles.title}>Couldn’t load closet</Text>
      <Text style={styles.body}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
    </Animated.View>
  );
}

export function ClosetEmptyState({
  filtered,
  onAdd,
  onClearFilters,
}: {
  filtered: boolean;
  onAdd: () => void;
  onClearFilters: () => void;
}) {
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.state}>
      <View style={styles.glyph}>
        <Text style={styles.glyphText}>◇</Text>
      </View>
      <Text style={styles.title}>
        {filtered ? 'Nothing matches' : 'Your closet is empty'}
      </Text>
      <Text style={styles.body}>
        {filtered
          ? 'Try another colour, category, or clear the search.'
          : 'Add a garment from Home, confirm the look, and it will land here.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={filtered ? onClearFilters : onAdd}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonText}>
          {filtered ? 'Clear filters' : 'Add a piece'}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  state: {
    paddingTop: 28,
    paddingBottom: 40,
    alignItems: 'center',
    gap: 10,
  },
  skeletonRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  skeletonCard: {
    width: '48.5%',
    aspectRatio: 0.72,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundSelected,
  },
  spinner: {
    marginTop: 8,
  },
  glyph: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.light.backgroundSelected,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  glyphText: {
    fontFamily: Typeface.display,
    fontSize: 28,
    color: Colors.light.navySoft,
  },
  title: {
    fontFamily: Typeface.display,
    fontSize: 24,
    color: Colors.light.primary,
    textAlign: 'center',
  },
  body: {
    fontFamily: Typeface.body,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 18,
  },
  button: {
    marginTop: 8,
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 15,
    color: Colors.light.onPrimary,
  },
  pressed: {
    opacity: 0.86,
  },
});
