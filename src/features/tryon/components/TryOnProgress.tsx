import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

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
        ? `Adding your ${SLOT_PROGRESS[job.currentPiece.slot]}…`
        : 'Finishing your look…';

  return (
    <View style={styles.wrap}>
      <View style={styles.stage}>
        {photoUrl ? <Image source={photoSource(photoUrl)} style={styles.photo} contentFit="cover" /> : null}
        <View style={styles.veil}>
          <ActivityIndicator size="large" color={Colors.light.onPrimary} />
          <Text style={styles.headline}>{headline}</Text>
          <Text style={styles.step}>
            Step {Math.min(job.completedSteps + 1, job.totalSteps)} of {job.totalSteps}
          </Text>
        </View>
      </View>

      <View style={styles.list}>
        {job.pieces.map((piece, index) => {
          const done = index < job.completedSteps;
          const active = job.status === 'running' && index === job.completedSteps;
          return (
            <View key={`${piece.source}:${piece.id}`} style={styles.row}>
              <View style={[styles.marker, done && styles.markerDone]}>
                {done ? (
                  <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={12} tintColor={Colors.light.onPrimary} />
                ) : active ? (
                  <ActivityIndicator size="small" color={Colors.light.primary} />
                ) : null}
              </View>
              <Text style={[styles.rowText, !done && !active && styles.rowPending]} numberOfLines={1}>
                {piece.name}
              </Text>
            </View>
          );
        })}
      </View>

      <Text style={styles.note}>Each piece can take up to a minute. You can leave this screen; the look will be in your gallery.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 20 },
  stage: {
    aspectRatio: 3 / 4,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: Colors.light.primary,
  },
  photo: { ...StyleSheet.absoluteFillObject },
  veil: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.light.cameraOverlay,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
  },
  headline: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.onPrimary, textAlign: 'center' },
  step: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.onPrimaryMuted },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  marker: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.light.borderBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerDone: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  rowText: { flex: 1, fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.text },
  rowPending: { color: Colors.light.textSecondary },
  note: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary, textAlign: 'center' },
});
