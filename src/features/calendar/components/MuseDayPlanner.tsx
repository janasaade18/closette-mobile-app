import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Chip, HookLoader, LitBox } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import type { ClosetteUserProfile } from '@/features/auth/types';
import { authErrorMessage } from '@/features/auth/userProfile';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitBoard } from '@/features/daily/components/OutfitBoard';
import { buildDailyOutfitFromMuse } from '@/features/daily/dailyStore';
import { buildRecentOutfits } from '@/features/daily/recentOutfits';
import type { DailyOutfitData } from '@/features/daily/types';
import { recommendOutfits } from '@/features/muse/services/museApi';

import type { DayKey } from '../dates';
import { fetchDayWeather } from '../dayWeather';
import { withClosetPhotos } from '../outfits';
import type { OutfitInput } from '../types';
import { PieceNames, SheetButton, SheetNote } from './SheetKit';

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
        {OCCASIONS.map((item) => (
          <Chip
            key={item.value}
            label={item.label}
            on={item.value === occasion}
            onPress={() => setOccasion(item.value)}
          />
        ))}
      </View>

      {!current ? (
        <LitBox shelf>
          <HookLoader onIvory body="Muse is putting looks together" style={styles.loading} />
        </LitBox>
      ) : current.error ? (
        <>
          <SheetNote title="Couldn’t reach Muse" body={current.error} />
          <SheetButton label="Try again" kind="primary" onPress={() => setAttempt((n) => n + 1)} />
        </>
      ) : option ? (
        <>
          <OutfitBoard pieces={pieces} height={320} />
          <Text style={styles.reason}>{option.reason}</Text>
          <Text style={styles.weather}>{current.weatherNote}</Text>
          <SheetButton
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
            label={
              current.options.length > 1
                ? `Show me another (${current.index + 1} of ${current.options.length})`
                : 'No other looks'
            }
            disabled={busy || current.options.length < 2}
            onPress={() =>
              setResult({ ...current, index: (current.index + 1) % current.options.length })
            }
          />
          <PieceNames pieces={pieces} />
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
  loading: { height: 376 },
  reason: { ...Type.body, color: Closet.muted },
  weather: { ...Type.small, color: Closet.muted },
});
