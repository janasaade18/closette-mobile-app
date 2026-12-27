import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { ensurePermission, syncEventReminders } from '@/features/notifications';

import { DaySheet } from '../components/DaySheet';
import { MonthGrid } from '../components/MonthGrid';
import { SheetButton, SheetNote } from '../components/SheetKit';
import {
  dayTitle,
  isDayKey,
  localDateKey,
  monthKey,
  monthOf,
  monthRange,
  monthTitle,
  shiftMonth,
  type DayKey,
  type Month,
} from '../dates';
import { eventsByDay } from '../events';
import { registerCalendarRefresh } from '../outfitRefresh';
import { placeOutfit } from '../placeOutfit';
import { fetchEvents } from '../services/eventsApi';
import { fetchMonth } from '../services/outfitsApi';
import type { CalendarEvent, OutfitDay } from '../types';
import { useSavedOutfits } from '../useSavedOutfits';

type LoadedMonth = {
  key: string;
  days: Map<DayKey, OutfitDay>;
  events: CalendarEvent[];
  error: string | null;
};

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

/** `/calendar?date=2026-12-25` opens that day. Any other date is ignored. */
export default function CalendarScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const day = isDayKey(date) ? date : null;
  return <Calendar key={day ?? 'today'} startDay={day} />;
}

function Calendar({ startDay }: { startDay: DayKey | null }) {
  const router = useRouter();
  const { plan } = useLocalSearchParams<{ plan?: string }>();
  const { user, profile } = useAuth();
  const userId = user?.id ?? null;

  const [today, setToday] = useState(() => localDateKey());
  const [month, setMonth] = useState<Month>(() => monthOf(startDay ?? localDateKey()));
  const [loaded, setLoaded] = useState<LoadedMonth | null>(null);
  const [garments, setGarments] = useState<ClosetGarment[] | null>(null);
  const [openDay, setOpenDay] = useState<DayKey | null>(startDay);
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
  const events = useMemo(() => eventsByDay(current?.events ?? []), [current]);
  const planning = (plan && saved?.find((outfit) => outfit.id === plan)) || null;

  const loadMonth = useCallback(async () => {
    if (!userId) return;
    latestLoad.current += 1;
    const load = latestLoad.current;
    try {
      const { first, last } = monthRange(month);
      const [rows, monthEvents] = await Promise.all([
        fetchMonth(userId, month),
        fetchEvents(userId, first, last),
      ]);
      if (load !== latestLoad.current) return;
      setLoaded({
        key: monthKey(month),
        days: new Map(rows.map((row) => [row.day, row])),
        events: monthEvents,
        error: null,
      });
    } catch (err) {
      if (load !== latestLoad.current) return;
      setLoaded({
        key: monthKey(month),
        days: new Map(),
        events: [],
        error: authErrorMessage(err),
      });
    }
  }, [userId, month]);

  useFocusEffect(
    useCallback(() => {
      setToday(localDateKey());
      void loadMonth();
    }, [loadMonth]),
  );

  useEffect(() => {
    if (!userId) return;
    return registerCalendarRefresh(userId, async () => {
      // Nothing requested yet: the calendar fetches fresh data when it first opens.
      if (latestLoad.current === 0) return;
      const monthKeyNow = monthKey(month);
      const previous = loaded;
      const closetRefresh = fetchClosetGarments(userId)
        .then(setGarments)
        .catch(() => undefined);
      if (!previous || previous.key !== monthKeyNow) {
        await Promise.all([loadMonth(), closetRefresh]);
        return;
      }
      latestLoad.current += 1;
      const load = latestLoad.current;
      const [rows] = await Promise.all([fetchMonth(userId, month), closetRefresh]);
      if (load !== latestLoad.current) return;
      setLoaded((currentLoaded) =>
        currentLoaded && currentLoaded.key === monthKeyNow
          ? {
              ...currentLoaded,
              days: new Map(rows.map((row) => [row.day, row])),
              error: null,
            }
          : currentLoaded,
      );
    });
  }, [userId, month, loadMonth, loaded]);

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
    if (!userId) return;
    if (day === localDateKey()) void syncDailyFlags(userId);
    void syncEventReminders(userId, profile);
  };

  /** Swaps one event for its new version, or takes it out. */
  const changeEvent = (id: string, next: CalendarEvent | null) => {
    latestLoad.current += 1;
    setLoaded((previous) => {
      if (!previous) return previous;
      const kept = previous.events.filter((event) => event.id !== id);
      const here = next && next.day.slice(0, 7) === previous.key;
      return { ...previous, events: here ? [...kept, next] : kept };
    });
  };

  const eventSaved = async (event: CalendarEvent, newlyImportant: boolean) => {
    changeEvent(event.id, event);
    if (!userId) return;
    // The event is already saved, so a "no" here only means no reminder.
    if (newlyImportant && profile?.event_reminders_enabled !== false) await ensurePermission();
    void syncEventReminders(userId, profile);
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

  // Opened from a reminder, there may be nothing to go back to.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.side}>
          <RoundButton label="Back" icon="left" onPress={goBack} />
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
              events={events}
              closet={closet}
              futureOnly={Boolean(planning)}
              onPressDay={(day) => {
                setNotice(null);
                if (planning) void planOn(day);
                else setOpenDay(day);
              }}
            />
            {current.days.size === 0 && current.events.length === 0 && !planning ? (
              <SheetNote body="Nothing here yet. Tap a day to plan an outfit, or tap “Wear today” on your daily outfit to log it." />
            ) : null}
          </>
        )}
      </ScrollView>

      {openDay && userId && current && !current.error ? (
        <DaySheet
          key={openDay}
          userId={userId}
          profile={profile}
          day={openDay}
          entry={current.days.get(openDay) ?? null}
          events={events.get(openDay) ?? []}
          garments={garments ?? []}
          closet={closet}
          saved={saved}
          savedError={saved ? null : savedError}
          onRetrySaved={() => void reloadSaved()}
          onDayChanged={changeDay}
          onEventSaved={(event, newlyImportant) => void eventSaved(event, newlyImportant)}
          onEventDeleted={(event) => {
            changeEvent(event.id, null);
            void syncEventReminders(userId, profile);
          }}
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
