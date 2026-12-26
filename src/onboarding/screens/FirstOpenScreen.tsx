import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Closet, Type } from '@/constants/theme';

interface FirstOpenScreenProps {
  onFinish: () => void;
}

/** The film is 9.6 seconds and ends on the word closette. */
const FILM_MS = 9600;
/** If the film can't start, the app opens anyway. */
const START_LIMIT_MS = 4000;

/** The closet doors opening. Plays once, the first time the app is opened on a phone. */
export default function FirstOpenScreen({ onFinish }: FirstOpenScreenProps) {
  const insets = useSafeAreaInsets();
  const [playing, setPlaying] = useState(false);
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onFinish();
  };
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    const timer = setTimeout(() => finishRef.current(), playing ? FILM_MS : START_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [playing]);

  return (
    <View style={styles.container}>
      <Image
        source={require('@/assets/images/closet/first-open.webp')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        autoplay
        onLoad={() => setPlaying(true)}
        onError={finish}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip the film"
        hitSlop={10}
        onPress={finish}
        style={[styles.skip, { top: insets.top + 12 }]}>
        <Text style={styles.skipText}>Skip</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Closet.navy },
  skip: {
    position: 'absolute',
    right: 24,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 24, 48, 0.72)',
  },
  skipText: { ...Type.smallBold, color: Closet.ivory },
});
