import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Closet, Typeface } from '@/constants/theme';

interface SplashScreenProps {
  onFinish: () => void;
}

const HANGER = { width: 258, height: 142 };
/** Where the hook sits on the hanger, and how big its picture is. */
const HOOK = { left: 109, top: 1, size: 40 };
const WORD_SIZE = 60;
const LINE_HEIGHT = 66;

const HOLD = 700;
const FALL = 620;
const LETTERS = HOLD + FALL - 80;
const TOTAL = 2700;

/** The hanger's hook drops and becomes the "c" of closette. */
export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const fall = useSharedValue(0);
  const settle = useSharedValue(0);
  const body = useSharedValue(0);
  const letters = useSharedValue(0);
  const [word, setWord] = useState({ width: 209, c: 29 });

  useEffect(() => {
    body.value = withDelay(HOLD, withTiming(1, { duration: 460, easing: Easing.in(Easing.quad) }));
    fall.value = withDelay(
      HOLD,
      withSequence(
        withTiming(1, { duration: FALL, easing: Easing.in(Easing.quad) }),
        withTiming(0.93, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 130, easing: Easing.in(Easing.quad) }),
      ),
    );
    settle.value = withDelay(HOLD, withTiming(1, { duration: FALL, easing: Easing.inOut(Easing.cubic) }));
    letters.value = withDelay(LETTERS, withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) }));

    const timer = setTimeout(onFinish, TOTAL);
    return () => clearTimeout(timer);
  }, [body, fall, letters, onFinish, settle]);

  // From the middle of the hook on the hanger to the middle of the "c".
  const startX = HOOK.left + HOOK.size / 2 - HANGER.width / 2;
  const startY = HOOK.top + HOOK.size / 2 - HANGER.height / 2 - 70;
  const endX = -word.width / 2 + word.c / 2;
  const endY = 8;

  const hookStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: startX + (endX - startX) * settle.value },
      { translateY: startY + (endY - startY) * fall.value },
      { rotate: `${settle.value * -135}deg` },
      { scale: 1 - 0.28 * settle.value },
    ],
  }));
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: 1 - body.value,
    transform: [{ translateY: -70 + body.value * 60 }],
  }));
  const letterStyle = useAnimatedStyle(() => ({
    opacity: letters.value,
    transform: [{ translateY: (1 - letters.value) * 26 }],
  }));

  return (
    <View accessibilityLabel="closette" style={styles.container}>
      <Animated.View style={[styles.centered, bodyStyle]}>
        <Image source={require('@/assets/images/closet/hanger-body.png')} style={HANGER} contentFit="contain" />
      </Animated.View>
      <View
        style={[styles.centered, styles.word]}
        onLayout={(event) => {
          const { width } = event.nativeEvent.layout;
          setWord((current) => ({ ...current, width }));
        }}>
        {/* The hook takes this letter's place. */}
        <Text
          style={[styles.letters, styles.hidden]}
          onLayout={(event) => {
            const { width } = event.nativeEvent.layout;
            setWord((current) => ({ ...current, c: width }));
          }}>
          c
        </Text>
        <Animated.Text style={[styles.letters, letterStyle]}>losette</Animated.Text>
      </View>
      <Animated.View style={[styles.centered, hookStyle]}>
        <Image
          source={require('@/assets/images/closet/hanger-hook.png')}
          style={{ width: HOOK.size, height: HOOK.size }}
          contentFit="contain"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Closet.navy },
  centered: { position: 'absolute' },
  word: { flexDirection: 'row' },
  letters: {
    fontFamily: Typeface.displayLight,
    fontSize: WORD_SIZE,
    lineHeight: LINE_HEIGHT,
    color: Closet.ivory,
  },
  hidden: { opacity: 0 },
});
