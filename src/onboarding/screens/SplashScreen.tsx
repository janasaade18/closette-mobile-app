import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Closet, Typeface } from '@/constants/theme';

interface SplashScreenProps {
  onFinish: () => void;
  /** Holds the first frame, the lone "c", until the app knows what to show. */
  waiting?: boolean;
}

const WORD_SIZE = 60;
const LINE_HEIGHT = 66;

const HOLD = 300;
const SLIDE = 750;
const FADE_AT = 1550;
const TOTAL = 1750;

/**
 * The "c" of the app icon, then the rest of the name comes out from behind it.
 * It starts exactly like splash-c.png, which the phone shows while the app loads.
 */
export default function SplashScreen({ onFinish, waiting = false }: SplashScreenProps) {
  const open = useSharedValue(0);
  const fade = useSharedValue(1);
  /** Width of "losette". Measured, and this is what it usually is. */
  const [rest, setRest] = useState(180);

  useEffect(() => {
    if (waiting) return;
    open.value = withDelay(HOLD, withTiming(1, { duration: SLIDE, easing: Easing.bezier(0.6, 0, 0.15, 1) }));
    fade.value = withDelay(FADE_AT, withTiming(0, { duration: TOTAL - FADE_AT }));
    const timer = setTimeout(onFinish, TOTAL);
    return () => clearTimeout(timer);
  }, [fade, onFinish, open, waiting]);

  // Half the hidden letters to the right, so the "c" starts in the middle.
  const wordStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateX: (rest / 2) * (1 - open.value) }],
  }));
  // The window opens from the "c", while the letters in it stay where they are.
  const windowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -rest * (1 - open.value) }],
  }));
  const lettersStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: rest * (1 - open.value) }],
  }));

  return (
    <View style={styles.container}>
      <Animated.View accessible accessibilityLabel="closette" style={[styles.word, wordStyle]}>
        <Text style={[styles.letters, styles.c]}>c</Text>
        <Animated.View style={[styles.window, windowStyle]}>
          <Animated.Text
            onLayout={(event) => setRest(event.nativeEvent.layout.width)}
            style={[styles.letters, lettersStyle]}>
            losette
          </Animated.Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Closet.navy },
  word: { flexDirection: 'row' },
  window: { overflow: 'hidden' },
  letters: {
    fontFamily: Typeface.displayLight,
    fontSize: WORD_SIZE,
    lineHeight: LINE_HEIGHT,
    color: Closet.ivory,
  },
  c: { color: Closet.brass },
});
