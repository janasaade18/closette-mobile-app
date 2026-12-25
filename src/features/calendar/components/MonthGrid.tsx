import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';

import { WEEKDAYS, dayTitle, monthWeeks, type DayKey, type Month } from '../dates';
import { withClosetPhotos } from '../outfits';
import type { CalendarEvent, OutfitDay } from '../types';
import { EventDot } from './DayEvents';

const CARD_PADDING = 8;
const MAX_CELL = 76;

function StatusMark({ status }: { status: OutfitDay['status'] }) {
  return (
    <View style={[styles.mark, status === 'worn' ? styles.markWorn : styles.markPlanned]}>
      {status === 'worn' ? (
        <SymbolView
          name={{ ios: 'checkmark', android: 'check', web: 'check' }}
          size={8}
          tintColor={Colors.light.onPrimary}
        />
      ) : null}
    </View>
  );
}

function eventsLabel(events: readonly CalendarEvent[]): string {
  if (!events.length) return '';
  const important = events.some((event) => event.important) ? 'important ' : '';
  return events.length === 1 ? `, 1 ${important}event` : `, ${events.length} ${important}events`;
}

export function MonthGrid({
  month,
  today,
  days,
  events,
  closet,
  futureOnly,
  onPressDay,
}: {
  month: Month;
  today: DayKey;
  days: ReadonlyMap<DayKey, OutfitDay>;
  events: ReadonlyMap<DayKey, readonly CalendarEvent[]>;
  closet: ReadonlyMap<string, ClosetGarment> | null;
  /** While planning a saved outfit, past days can't be picked. */
  futureOnly?: boolean;
  onPressDay: (day: DayKey) => void;
}) {
  const { width } = useWindowDimensions();
  const cell = Math.min(MAX_CELL, Math.floor((width - (PageGutter + CARD_PADDING) * 2) / 7));
  const picture = { width: cell - 4, height: Math.round(cell * 1.12) };

  return (
    <View style={styles.card}>
      <View style={styles.week}>
        {WEEKDAYS.map((name) => (
          <Text key={name} style={[styles.weekday, { width: cell }]}>
            {name}
          </Text>
        ))}
      </View>
      {monthWeeks(month).map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((day, position) => {
            if (!day) return <View key={`blank-${position}`} style={{ width: cell }} />;
            const entry = days.get(day);
            const dayEvents = events.get(day) ?? [];
            const isToday = day === today;
            const disabled = Boolean(futureOnly && day < today);
            const state = entry ? `, outfit ${entry.status}` : ', no outfit';
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityLabel={`${dayTitle(day)}${isToday ? ', today' : ''}${state}${eventsLabel(dayEvents)}`}
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => onPressDay(day)}
                style={({ pressed }) => [
                  styles.day,
                  { width: cell },
                  (pressed || disabled) && styles.dimmed,
                ]}>
                <View style={[styles.number, isToday && styles.numberToday]}>
                  <Text style={[styles.numberText, isToday && styles.numberTextToday]}>
                    {Number(day.slice(8))}
                  </Text>
                  {dayEvents.length ? (
                    <View style={styles.eventDot}>
                      <EventDot important={dayEvents.some((event) => event.important)} size={7} />
                    </View>
                  ) : null}
                </View>
                {entry ? (
                  <View>
                    <OutfitCollage
                      pieces={withClosetPhotos(entry.pieces, closet)}
                      size="thumb"
                      style={[styles.picture, picture]}
                    />
                    <StatusMark status={entry.status} />
                  </View>
                ) : (
                  <View style={[styles.picture, styles.emptyPicture, picture]} />
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, styles.markWorn]} />
          <Text style={styles.legendText}>Worn</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, styles.markPlanned]} />
          <Text style={styles.legendText}>Planned</Text>
        </View>
        <View style={styles.legendItem}>
          <EventDot important={false} />
          <Text style={styles.legendText}>Event</Text>
        </View>
        <View style={styles.legendItem}>
          <EventDot important />
          <Text style={styles.legendText}>Important</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    paddingHorizontal: CARD_PADDING,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 6,
    borderRadius: 26,
    backgroundColor: Colors.light.backgroundElement,
  },
  week: { flexDirection: 'row' },
  weekday: {
    textAlign: 'center',
    fontFamily: Typeface.bodyStrong,
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  day: { alignItems: 'center', gap: 3, paddingVertical: 3 },
  dimmed: { opacity: 0.4 },
  number: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Beside the date, away from the worn and planned marks on the picture.
  eventDot: { position: 'absolute', top: 1, right: -8 },
  numberToday: { backgroundColor: Colors.light.primary },
  numberText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.primary },
  numberTextToday: { color: Colors.light.onPrimary },
  picture: { borderRadius: 10 },
  emptyPicture: { backgroundColor: Colors.light.canvas },
  mark: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.light.backgroundElement,
    // Above the pieces, which have their own Android elevation.
    zIndex: 20,
    elevation: 6,
  },
  markWorn: { backgroundColor: Colors.light.primary },
  markPlanned: { backgroundColor: Colors.light.accentAmber },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 16,
    rowGap: 6,
    paddingTop: 6,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
});
