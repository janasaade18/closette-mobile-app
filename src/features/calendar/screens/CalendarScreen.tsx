import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { fetchClosetGarments } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { syncDailyFlags } from '@/features/daily/dailySync';

import { DaySheet } from '../components/DaySheet';
import { MonthGrid } from '../components/MonthGrid';
import { SheetButton, SheetNote } from '../components/SheetKit';
import {
  dayTitle,
  localDateKey,
  monthKey,
  monthOf,
  monthTitle,
  shiftMonth,
  type DayKey,
  type Month,
} from '../dates';
import { placeOutfit } from '../placeOutfit';
import { fetchMonth } from '../services/outfitsApi';
import type { OutfitDay } from '../types';
import { useSavedOutfits } from '../useSavedOutfits';

type LoadedMonth = { key: string; days: Map<DayKey, OutfitDay>; error: string | null };

function RoundButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: 'left' | 'right';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
      <SymbolView
        name={
          icon === 'left'
            ? { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }
            : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }
        }
        size={18}
        tintColor={Colors.light.primary}
      />
    </Pressable>
  );
}

export default function CalendarScreen() {
  const router = useRouter();
  const { plan } = useLocalSearchParams<{ plan?: string }>();
  const { user, profile } = useAuth();
  const userId = user?.id ?? null;

  const [today, setToday] = useState(() => localDateKey());
  const [month, setMonth] = useState<Month>(() => monthOf(localDateKey()));
  const [loaded, setLoaded] = useState<LoadedMonth | null>(null);
  const [garments, setGarments] = useState<ClosetGarment[] | null>(null);
  const [openDay, setOpenDay] = useState<DayKey | null>(null);
  const [placing, setPlacing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const latestLoad = useRef(0);
  const { outfits: saved, error: savedError, reload: reloadSaved } = useSavedOutfits(userId);

  const key = monthKey(month);
  const current = loaded?.key === key ? loaded : null;
  const closet = useMemo(
    () => (garments ? new Map(garments.map((garment) => [garment.id, garment])) : null),
    [garments],
  );
  const planning = (plan && saved?.find((outfit) => outfit.id === plan)) || null;

  const loadMonth = useCallback(async () => {
    if (!userId) return;
    latestLoad.current += 1;
    const load = latestLoad.current;
    try {
      const rows = await fetchMonth(userId, month);
      if (load !== latestLoad.current) return;
      setLoaded({
        key: monthKey(month),
        days: new Map(rows.map((row) => [row.day, row])),
        error: null,
      });
    } catch (err) {
      if (load !== latestLoad.current) return;
      setLoaded({ key: monthKey(month), days: new Map(), error: authErrorMessage(err) });
    }
  }, [userId, month]);

  useFocusEffect(
    useCallback(() => {
      setToday(localDateKey());
      void loadMonth();
    }, [loadMonth]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      void reloadSaved();
      // Without the closet, outfits still show with the photos they were saved with.
      fetchClosetGarments(userId)
        .then(setGarments)
        .catch(() => undefined);
    }, [userId, reloadSaved]),
  );

  const changeDay = (day: DayKey, entry: OutfitDay | null) => {
    // A load that started before this change would bring the old day back.
    latestLoad.current += 1;
    setLoaded((previous) => {
      if (!previous || previous.key !== day.slice(0, 7)) return previous;
      const days = new Map(previous.days);
      if (entry) days.set(day, entry);
      else days.delete(day);
      return { ...previous, days };
    });
    if (userId && day === localDateKey()) void syncDailyFlags(userId);
  };

  const planOn = async (day: DayKey) => {
    if (!userId || !planning || placing) return;
    setPlacing(true);
    try {
      const placed = await placeOutfit(userId, day, planning);
      if (placed) {
        changeDay(day, placed);
        setNotice(`${planning.name} is on ${dayTitle(day)}.`);
        router.setParams({ plan: '' });
      }
    } catch (err) {
      Alert.alert('Could not plan this outfit', authErrorMessage(err));
    } finally {
      setPlacing(false);
    }
  };

  const go = (next: Month) => {
    setNotice(null);
    setMonth(next);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.side}>
          <RoundButton label="Back" icon="left" onPress={() => router.back()} />
        </View>
        <Text style={styles.title}>Calendar</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const now = localDateKey();
            setToday(now);
            go(monthOf(now));
          }}
          style={({ pressed }) => [styles.side, styles.todayButton, pressed && styles.pressed]}>
          <Text style={styles.todayText}>Today</Text>
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {planning ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>
              {placing ? 'Planning…' : `Tap a day for “${planning.name}”.`}
            </Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => router.setParams({ plan: '' })}>
              <Text style={styles.bannerAction}>Cancel</Text>
            </Pressable>
          </View>
        ) : notice ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{notice}</Text>
          </View>
        ) : null}

        <View style={styles.monthRow}>
          <RoundButton
            label="Previous month"
            icon="left"
            onPress={() => go(shiftMonth(month, -1))}
          />
          <Text style={styles.month}>{monthTitle(month)}</Text>
          <RoundButton label="Next month" icon="right" onPress={() => go(shiftMonth(month, 1))} />
        </View>

        {!current ? (
          <View style={styles.loading}>
            <ActivityIndicator color={Colors.light.primary} />
          </View>
        ) : current.error ? (
          <>
            <SheetNote title="Couldn’t load your calendar" body={current.error} />
            <SheetButton
              label="Try again"
              kind="primary"
              onPress={() => {
                setLoaded(null);
                void loadMonth();
              }}
            />
          </>
        ) : (
          <>
            <MonthGrid
              month={month}
              today={today}
              days={current.days}
              closet={closet}
              futureOnly={Boolean(planning)}
              onPressDay={(day) => {
                setNotice(null);
                if (planning) void planOn(day);
                else setOpenDay(day);
              }}
            />
            {current.days.size === 0 && !planning ? (
              <SheetNote body="Nothing here yet. Tap a day to plan an outfit, or tap “Wear today” on your daily outfit to log it." />
            ) : null}
          </>
        )}
      </ScrollView>

      {openDay && userId && current ? (
        <DaySheet
          key={openDay}
          userId={userId}
          profile={profile}
          day={openDay}
          entry={current.days.get(openDay) ?? null}
          garments={garments ?? []}
          closet={closet}
          saved={saved}
          savedError={saved ? null : savedError}
          onRetrySaved={() => void reloadSaved()}
          onDayChanged={changeDay}
          onSavedChanged={() => {
            void reloadSaved();
            void syncDailyFlags(userId);
          }}
          onTryOn={(params) => {
            setOpenDay(null);
            router.push({ pathname: '/see-it-on-me', params });
          }}
          onClose={() => setOpenDay(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PageGutter,
    paddingTop: 8,
    paddingBottom: 12,
  },
  // Both sides are as wide as each other, so the title stays centred.
  side: { width: 76 },
  title: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  round: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  pressed: { opacity: 0.6 },
  todayButton: {
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  todayText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  content: { paddingHorizontal: PageGutter, paddingBottom: 40, gap: 14 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: Colors.light.primary,
  },
  bannerText: {
    flex: 1,
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.light.onPrimary,
  },
  bannerAction: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.sand },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  loading: { height: 360, alignItems: 'center', justifyContent: 'center' },
});
