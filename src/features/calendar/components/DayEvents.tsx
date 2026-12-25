import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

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
  onAdd,
  onOpen,
}: {
  events: readonly CalendarEvent[];
  /** For example, where an event was moved to. */
  message: string | null;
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
          <EventDot important={event.important} />
          <Text style={styles.name} numberOfLines={2}>
            {event.title}
          </Text>
          {event.important ? <Text style={styles.tag}>Important</Text> : null}
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            size={14}
            tintColor={Colors.light.textSecondary}
          />
        </Pressable>
      ))}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: Colors.light.backgroundElement,
  },
  head: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontFamily: Typeface.display, fontSize: 17, color: Colors.light.primary },
  add: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.blueSlate },
  row: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },
  pressed: { opacity: 0.6 },
  name: { flex: 1, fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  tag: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.rust },
  message: {
    paddingBottom: 8,
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  normal: { backgroundColor: Colors.light.blueSlate },
  important: { backgroundColor: Colors.light.rust },
});
