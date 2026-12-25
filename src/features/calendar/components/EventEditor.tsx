import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';

import { dayTitle, type DayKey } from '../dates';
import { MAX_EVENT_TITLE, cleanEventTitle } from '../events';
import { addEvent, deleteEvent, updateEvent } from '../services/eventsApi';
import type { CalendarEvent } from '../types';
import { DayPicker } from './DayPicker';
import { SheetButton } from './SheetKit';

/** Adds an event, or edits the one it's given. */
export function EventEditor({
  userId,
  day: startDay,
  event,
  remindersOff,
  onSaved,
  onDeleted,
}: {
  userId: string;
  day: DayKey;
  event: CalendarEvent | null;
  /** Event reminders are switched off in Settings. */
  remindersOff: boolean;
  onSaved: (saved: CalendarEvent, newlyImportant: boolean) => void;
  onDeleted: (event: CalendarEvent) => void;
}) {
  const [title, setTitle] = useState(event?.title ?? '');
  const [important, setImportant] = useState(event?.important ?? false);
  const [day, setDay] = useState(event?.day ?? startDay);
  const [pickingDay, setPickingDay] = useState(false);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);

  const save = async () => {
    if (busy) return;
    setBusy('save');
    try {
      const input = { day, title, important };
      const saved = event
        ? await updateEvent(userId, event.id, input)
        : await addEvent(userId, input);
      onSaved(saved, saved.important && !event?.important);
    } catch (err) {
      setBusy(null);
      Alert.alert('Could not save this event', authErrorMessage(err));
    }
  };

  const remove = async () => {
    if (!event || busy) return;
    setBusy('delete');
    try {
      await deleteEvent(userId, event.id);
      onDeleted(event);
    } catch (err) {
      setBusy(null);
      Alert.alert('Could not delete this event', authErrorMessage(err));
    }
  };

  const confirmRemove = () =>
    Alert.alert('Delete this event?', 'The outfit on this day stays.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove() },
    ]);

  return (
    <>
      <View style={styles.card}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={MAX_EVENT_TITLE}
          autoFocus={!event}
          returnKeyType="done"
          accessibilityLabel="Event title"
          placeholder="Maya’s wedding"
          placeholderTextColor={Colors.light.textSecondary}
          style={styles.input}
        />
        <View style={[styles.row, styles.line]}>
          <View style={styles.copy}>
            <Text style={styles.label}>Important</Text>
            <Text style={styles.hint}>
              {remindersOff
                ? 'Event reminders are off in Settings'
                : 'Remind me the evening before'}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Important"
            value={important}
            onValueChange={setImportant}
            trackColor={{ false: Colors.light.outlineBlue, true: Colors.light.primary }}
            thumbColor={Colors.light.onPrimary}
            ios_backgroundColor={Colors.light.outlineBlue}
          />
        </View>
        {event ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Day, ${dayTitle(day)}`}
              accessibilityState={{ expanded: pickingDay }}
              onPress={() => setPickingDay(!pickingDay)}
              style={[styles.row, styles.line]}>
              <Text style={styles.label}>Day</Text>
              <Text style={styles.value}>{dayTitle(day)}</Text>
            </Pressable>
            {pickingDay ? (
              <DayPicker
                day={day}
                onPick={(next) => {
                  setDay(next);
                  setPickingDay(false);
                }}
              />
            ) : null}
          </>
        ) : null}
      </View>
      <SheetButton
        kind="primary"
        label={event ? 'Save' : 'Add event'}
        busy={busy === 'save'}
        disabled={!cleanEventTitle(title) || busy === 'delete'}
        onPress={() => void save()}
      />
      {event ? (
        <SheetButton
          kind="danger"
          label="Delete event"
          busy={busy === 'delete'}
          disabled={busy === 'save'}
          onPress={confirmRemove}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    paddingHorizontal: 16,
    backgroundColor: Colors.light.backgroundElement,
  },
  input: {
    minHeight: 56,
    fontFamily: Typeface.bodyStrong,
    fontSize: 17,
    color: Colors.light.primary,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
  },
  line: { borderTopWidth: 1, borderTopColor: Colors.light.border },
  copy: { flex: 1, gap: 1 },
  label: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  hint: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  value: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary },
});
