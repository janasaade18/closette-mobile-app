import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BrassSwitch, ClosetField } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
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
      <ClosetField
        label="Event title"
        onIvory
        value={title}
        onChangeText={setTitle}
        maxLength={MAX_EVENT_TITLE}
        autoFocus={!event}
        returnKeyType="done"
        placeholder="Maya’s wedding"
      />
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Day</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Day, ${dayTitle(day)}`}
          accessibilityState={{ expanded: pickingDay, disabled: !event }}
          disabled={!event}
          onPress={() => setPickingDay(!pickingDay)}
          style={styles.dayBox}>
          <Text style={styles.dayText}>{dayTitle(day)}</Text>
          {event ? <Text style={styles.change}>{pickingDay ? 'Close' : 'Change'}</Text> : null}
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
      </View>
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.label}>Important</Text>
          <Text style={styles.hint}>
            {remindersOff
              ? 'Marks the day with a star. Reminders are off in your profile'
              : 'Marks the day with a star and reminds you the evening before'}
          </Text>
        </View>
        <BrassSwitch label="Important" value={important} onValueChange={setImportant} />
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
  field: { gap: 7 },
  fieldLabel: { ...Type.smallBold, color: Closet.mutedInk },
  dayBox: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Closet.paper,
    borderWidth: 1.25,
    borderColor: Closet.linen,
  },
  dayText: { ...Type.body, color: Closet.ink },
  change: { ...Type.smallBold, color: Closet.brassInk },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  copy: { flex: 1, gap: 1 },
  label: { ...Type.label, color: Closet.ink },
  hint: { ...Type.small, color: Closet.mutedInk },
});
