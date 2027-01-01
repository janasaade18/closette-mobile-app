import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { HookLoader } from '@/components/closet';
import { Closet, Shadow, Surface, Type } from '@/constants/theme';

import { photoSource } from '../photoSource';
import { SLOT_PROGRESS } from '../slots';
import type { TryOnJob } from '../types';

type Props = {
  job: TryOnJob;
  photoUrl: string | null;
};

export function TryOnProgress({ job, photoUrl }: Props) {
  const headline =
    job.status === 'queued'
      ? 'Your look is next in line'
      : job.currentPiece
        ? `Dressing you in the ${SLOT_PROGRESS[job.currentPiece.slot]}`
        : 'Finishing your look…';

  // A line of light runs down the photo while the look is being made.
  const scan = useSharedValue(0);
  useEffect(() => {
    scan.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(scan);
  }, [scan]);
  const scanStyle = useAnimatedStyle(() => ({ top: `${scan.value * 82}%` }));

  return (
    <View style={styles.wrap}>
      <View style={styles.frame}>
        <View style={styles.stage}>
          {photoUrl ? <Image source={photoSource(photoUrl)} style={styles.photo} contentFit="cover" /> : null}
          <View style={styles.veil} />
          <Animated.View style={[styles.scan, scanStyle]} />
        </View>
      </View>
      <HookLoader
        title={headline}
        body={`Piece ${Math.min(job.completedSteps + 1, job.totalSteps)} of ${job.totalSteps}. You can leave, we’ll keep going.`}
      />
      <Text style={styles.note}>
        Each piece takes about a minute. The first look in a while can take a few minutes more, while our AI wakes up.
        The finished look will be under Your looks.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 20, paddingTop: 4 },
  frame: { alignSelf: 'center', width: '92%', padding: 6, borderRadius: 24, ...Surface.metal, ...Shadow.large },
  stage: { aspectRatio: 3 / 4, borderRadius: 18, overflow: 'hidden', backgroundColor: Closet.lining },
  photo: { ...StyleSheet.absoluteFill },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17, 38, 74, 0.45)' },
  scan: {
    position: 'absolute',
    right: 0,
    left: 0,
    height: '18%',
    borderBottomWidth: 2,
    borderBottomColor: Closet.brassLight,
    backgroundImage: 'linear-gradient(180deg, rgba(242, 217, 162, 0) 0%, rgba(242, 217, 162, 0.55) 100%)',
  },
  note: { ...Type.small, color: Closet.muted, textAlign: 'center' },
});
