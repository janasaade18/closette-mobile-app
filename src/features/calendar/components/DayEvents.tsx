import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Closet, Type } from '@/constants/theme';

import type { CalendarEvent } from '../types';

export function EventDot({ important, size = 8 }: { important: boolean; size?: number }) {
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2 },
        important ? styles.important : styles.normal,
      ]}
    />
  );
}

/** The day's events, at the top of its sheet. */
export function DayEvents({
  events,
  message,
  remindersOff,
  onAdd,
  onOpen,
}: {
  events: readonly CalendarEvent[];
  /** For example, where an event was moved to. */
  message: string | null;
  /** Event reminders are switched off in the profile. */
  remindersOff: boolean;
  onAdd: () => void;
  onOpen: (event: CalendarEvent) => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Events</Text>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onAdd}>
          <Text style={styles.add}>Add event</Text>
        </Pressable>
      </View>
      {events.map((event) => (
        <Pressable
          key={event.id}
          accessibilityRole="button"
          accessibilityLabel={`${event.title}${event.important ? ', important' : ''}. Edit`}
          onPress={() => onOpen(event)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <View style={styles.words}>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={2}>
                {event.title}
              </Text>
              {event.important ? (
                <SymbolView
                  name={{ ios: 'star', android: 'star', web: 'star' }}
                  size={15}
                  tintColor={Closet.brassInk}
                />
              ) : null}
            </View>
            {event.important ? (
              <Text style={styles.hint}>
                {remindersOff ? 'Reminders are off in your profile' : 'Reminder the evening before'}
              </Text>
            ) : null}
          </View>
          <SymbolView
            name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
            size={18}
            tintColor={Closet.mutedInk}
          />
        </Pressable>
      ))}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...Type.headingSmall, color: Closet.ink },
  add: { ...Type.smallBold, color: Closet.brassInk },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: Closet.paper,
    borderWidth: 1,
    borderColor: Closet.linen,
  },
  pressed: { opacity: 0.6 },
  words: { flex: 1, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { flexShrink: 1, ...Type.label, color: Closet.ink },
  hint: { ...Type.small, color: Closet.mutedInk },
  message: { ...Type.small, color: Closet.mutedInk },
  normal: { backgroundColor: Closet.rust },
  important: { backgroundColor: '#B04A30', borderWidth: 1, borderColor: Closet.brassLight },
});
