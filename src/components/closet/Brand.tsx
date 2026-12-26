import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Closet, Surface, Type, Typeface } from '@/constants/theme';

/** The brass hook from the logo, which is also the "c" of closette. */
export function Hook({ size = 34 }: { size?: number }) {
  return (
    <Image
      source={require('@/assets/images/closet/hook.png')}
      style={{ width: size, height: size }}
      contentFit="contain"
    />
  );
}

export function Wordmark({
  size = 24,
  color = Closet.ivory,
  style,
}: {
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      accessibilityLabel="closette"
      style={[
        { fontFamily: Typeface.displayLight, fontSize: size, lineHeight: Math.round(size * 1.12), color },
        style,
      ]}>
      <Text style={{ color: Closet.brass }}>c</Text>losette
    </Text>
  );
}

/** The hook swinging round while something loads. */
export function HookLoader({
  size = 40,
  title,
  body,
  onIvory = false,
  style,
}: {
  size?: number;
  title?: string;
  body?: string;
  onIvory?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const turn = useSharedValue(0);

  useEffect(() => {
    turn.value = withRepeat(withTiming(360, { duration: 1400, easing: Easing.inOut(Easing.cubic) }), -1);
    return () => cancelAnimation(turn);
  }, [turn]);

  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <View accessibilityRole="progressbar" accessibilityLabel={title ?? 'Loading'} style={[styles.loader, style]}>
      <Animated.View style={swing}>
        <Hook size={size} />
      </Animated.View>
      {title ? (
        <Text style={[styles.loaderTitle, onIvory && { color: Closet.ink }]}>{title}</Text>
      ) : null}
      {body ? <Text style={[styles.loaderBody, onIvory && { color: Closet.mutedInk }]}>{body}</Text> : null}
    </View>
  );
}

/** A full screen that is still loading. */
export function LoadingRoom() {
  return (
    <View style={styles.room}>
      <HookLoader size={48} />
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  loaderTitle: { ...Type.heading, color: Closet.ivory, textAlign: 'center', marginTop: 6 },
  loaderBody: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  room: { flex: 1, alignItems: 'center', justifyContent: 'center', ...Surface.room },
});
