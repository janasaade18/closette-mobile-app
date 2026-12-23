import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import type { ClosetteUserProfile } from '@/features/auth/types';
import { authErrorMessage } from '@/features/auth/userProfile';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';
import { buildDailyOutfitFromMuse } from '@/features/daily/dailyStore';
import { buildRecentOutfits } from '@/features/daily/recentOutfits';
import type { DailyOutfitData } from '@/features/daily/types';
import { recommendOutfits } from '@/features/muse/services/museApi';

import type { DayKey } from '../dates';
import { fetchDayWeather } from '../dayWeather';
import { withClosetPhotos } from '../outfits';
import type { OutfitInput } from '../types';
import { ButtonRow, PieceNames, SheetButton, SheetNote } from './SheetKit';

const OCCASIONS = [
  { label: 'Casual', value: 'casual' },
  { label: 'Uni', value: 'smart-casual' },
  { label: 'Formal', value: 'formal' },
] as const;

type Result = {
  request: string;
  options: DailyOutfitData[];
  index: number;
  weatherNote: string;
  error: string | null;
};

export function MuseDayPlanner({
  userId,
  day,
  garments,
  profile,
  busy,
  onUse,
}: {
  userId: string;
  day: DayKey;
  garments: ClosetGarment[];
  profile: ClosetteUserProfile | null;
  busy: boolean;
  onUse: (outfit: OutfitInput) => void;
}) {
  // Taken once: a new profile object on a re-render must not ask Muse again.
  const [input] = useState({ userId, day, garments, profile });
  const [occasion, setOccasion] = useState<string>('casual');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const request = `${occasion}:${attempt}`;
  const current = result?.request === request ? result : null;

  useEffect(() => {
    let cancelled = false;
    const finish = (next: Omit<Result, 'request' | 'index'>) => {
      if (!cancelled) setResult({ ...next, request, index: 0 });
    };
    void (async () => {
      const wardrobeById = new Map(input.garments.map((garment) => [garment.id, garment]));
      const { weather, note } = await fetchDayWeather({
        userId: input.userId,
        profileLocation: input.profile?.location,
        weatherAware: input.profile?.weather_aware,
        day: input.day,
      });
      if (cancelled) return;
      try {
        const recentOutfits = await buildRecentOutfits({
          userId: input.userId,
          targetDate: input.day,
        });
        const reply = await recommendOutfits({
          userId: input.userId,
          wardrobe: input.garments,
          occasion,
          weather,
          limit: 6,
          profile: input.profile,
          recentOutfits,
        });
        const options = (reply.recommendations ?? [])
          .map((outfit) =>
            buildDailyOutfitFromMuse({
              outfit,
              recommendationId: reply.recommendation_id,
              wardrobeById,
              occasion,
              weather,
              dateKey: input.day,
            }),
          )
          .filter((outfit) => outfit.pieces.length > 0);
        finish({ options, weatherNote: note, error: null });
      } catch (err) {
        finish({ options: [], weatherNote: note, error: authErrorMessage(err) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [input, occasion, request]);

  const option = current?.options[current.index];
  const pieces = option ? withClosetPhotos(option.pieces, null) : [];

  return (
    <>
      <View style={styles.chips}>
        {OCCASIONS.map((item) => {
          const selected = item.value === occasion;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setOccasion(item.value)}
              style={[styles.chip, selected && styles.chipOn]}>
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {!current ? (
        <View style={styles.loading}>
          <ActivityIndicator color={Colors.light.primary} />
          <Text style={styles.loadingText}>Muse is putting looks together…</Text>
        </View>
      ) : current.error ? (
        <>
          <SheetNote title="Couldn’t reach Muse" body={current.error} />
          <SheetButton label="Try again" kind="primary" onPress={() => setAttempt((n) => n + 1)} />
        </>
      ) : option ? (
        <>
          <OutfitCollage pieces={pieces} size="full" />
          <Text style={styles.reason}>{option.reason}</Text>
          <Text style={styles.weather}>{current.weatherNote}</Text>
          <PieceNames pieces={pieces} />
          <ButtonRow>
            <SheetButton
              half
              kind="primary"
              label="Use this"
              busy={busy}
              onPress={() =>
                onUse({
                  pieces: option.pieces,
                  occasion: option.occasion,
                  recommendationId: option.recommendationId,
                  outfitId: option.outfitId,
                })
              }
            />
            <SheetButton
              half
              label={
                current.options.length > 1
                  ? `Try another (${current.index + 1}/${current.options.length})`
                  : 'No other looks'
              }
              disabled={busy || current.options.length < 2}
              onPress={() =>
                setResult({ ...current, index: (current.index + 1) % current.options.length })
              }
            />
          </ButtonRow>
        </>
      ) : (
        <SheetNote
          title="Not enough pieces yet"
          body="Add a top, a bottom and shoes to your closet so Muse can put a look together."
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
  },
  chipOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  chipTextOn: { color: Colors.light.onPrimary },
  loading: { alignItems: 'center', gap: 12, paddingVertical: 72 },
  loadingText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  reason: { fontFamily: Typeface.body, fontSize: 15, lineHeight: 22, color: Colors.light.text },
  weather: { fontFamily: Typeface.body, fontSize: 13, lineHeight: 19, color: Colors.light.textSecondary },
});
