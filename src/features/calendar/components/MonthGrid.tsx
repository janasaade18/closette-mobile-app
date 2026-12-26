import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Closet, PageGutter, Type } from '@/constants/theme';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';

import { WEEKDAYS, dayTitle, monthWeeks, type DayKey, type Month } from '../dates';
import { withClosetPhotos } from '../outfits';
import type { CalendarEvent, OutfitDay } from '../types';
import { EventDot } from './DayEvents';

const GAP = 4;
const MAX_CELL = 80;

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
  const cell = Math.min(MAX_CELL, Math.floor((width - PageGutter * 2 - GAP * 6) / 7));
  const size = { width: cell, height: Math.round(cell * 1.44) };

  return (
    <View style={styles.card}>
      <View style={styles.week}>
        {WEEKDAYS.map((name) => (
          <Text key={name} style={[styles.weekday, { width: cell }]}>
            {name.slice(0, 1)}
          </Text>
        ))}
      </View>
      {monthWeeks(month).map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((day, position) => {
            if (!day) return <View key={`blank-${position}`} style={size} />;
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
                  size,
                  entry && styles.dayFull,
                  entry?.status === 'planned' && styles.dayPlanned,
                  isToday && styles.dayToday,
                  (pressed || disabled) && styles.dimmed,
                ]}>
                {entry ? (
                  <OutfitCollage
                    pieces={withClosetPhotos(entry.pieces, closet)}
                    size="thumb"
                    style={styles.picture}
                  />
                ) : null}
                <Text style={[styles.number, entry && styles.numberFull]}>{Number(day.slice(8))}</Text>
                {dayEvents.length ? (
                  <View style={styles.eventDot}>
                    <EventDot important={dayEvents.some((event) => event.important)} size={8} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={styles.legendBox} />
          <Text style={styles.legendText}>Worn</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendBox, styles.legendPlanned]} />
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
  card: { gap: 10 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekday: { ...Type.tiny, color: Closet.muted, textAlign: 'center' },
  day: {
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Closet.panel,
    borderWidth: 1.5,
    borderColor: Closet.panel,
  },
  dayFull: { backgroundColor: Closet.lining, borderColor: Closet.lining },
  dayPlanned: { borderColor: 'rgba(216, 174, 98, 0.75)' },
  dayToday: { borderWidth: 2.5, borderColor: Closet.brass },
  dimmed: { opacity: 0.4 },
  number: { position: 'absolute', top: 3, left: 5, ...Type.tiny, color: Closet.ivory },
  numberFull: { color: Closet.ink },
  eventDot: { position: 'absolute', top: 6, right: 5 },
  picture: { position: 'absolute', top: 16, right: 0, bottom: 0, left: 0, width: '100%', height: 'auto', borderRadius: 0 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendBox: { width: 14, height: 14, borderRadius: 4, backgroundColor: Closet.lining },
  legendPlanned: { borderWidth: 2.5, borderColor: Closet.brass },
  legendText: { ...Type.small, color: Closet.muted },
});
