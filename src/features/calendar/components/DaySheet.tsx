import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import type { ClosetteUserProfile } from '@/features/auth/types';
import { authErrorMessage } from '@/features/auth/userProfile';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';

import { dayTitle, localDateKey, type DayKey } from '../dates';
import {
  MAX_NOTE_LENGTH,
  missingPiecesMessage,
  piecesKey,
  tryOnParams,
  withClosetPhotos,
} from '../outfits';
import { placeOutfit, tellMuse } from '../placeOutfit';
import {
  markDayWorn,
  removeDay,
  saveOutfit,
  setDayNote,
  undoWorn,
  unsaveOutfit,
} from '../services/outfitsApi';
import type { CalendarEvent, OutfitDay, OutfitInput, SavedOutfit } from '../types';
import { DayEvents } from './DayEvents';
import { EventEditor } from './EventEditor';
import { MuseDayPlanner } from './MuseDayPlanner';
import { SavedOutfitGrid } from './SavedOutfitGrid';
import { ButtonRow, OutfitSheet, PieceNames, SheetButton, SheetNote } from './SheetKit';

type Mode = 'day' | 'change' | 'saved' | 'muse' | 'event';

type Props = {
  userId: string;
  profile: ClosetteUserProfile | null;
  day: DayKey;
  entry: OutfitDay | null;
  events: CalendarEvent[];
  garments: ClosetGarment[];
  closet: ReadonlyMap<string, ClosetGarment> | null;
  saved: SavedOutfit[] | null;
  savedError: string | null;
  onRetrySaved: () => void;
  /** The day's outfit after a change, or null when it was removed. */
  onDayChanged: (day: DayKey, entry: OutfitDay | null) => void;
  onEventSaved: (event: CalendarEvent, newlyImportant: boolean) => void;
  onEventDeleted: (event: CalendarEvent) => void;
  onSavedChanged: () => void;
  onTryOn: (params: Record<string, string>) => void;
  onClose: () => void;
};

/** Mount with key={day} so each day starts fresh. */
export function DaySheet({
  userId,
  profile,
  day,
  entry,
  events,
  garments,
  closet,
  saved,
  savedError,
  onRetrySaved,
  onDayChanged,
  onEventSaved,
  onEventDeleted,
  onSavedChanged,
  onTryOn,
  onClose,
}: Props) {
  const [mode, setMode] = useState<Mode>('day');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState(entry?.note ?? '');
  /** The event being edited. Null while adding one. */
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [eventMessage, setEventMessage] = useState<string | null>(null);
  const [today] = useState(() => localDateKey());

  const isPast = day < today;
  const pieces = entry ? withClosetPhotos(entry.pieces, closet) : [];
  const key = entry ? piecesKey(entry.pieces) : null;
  const isSaved = Boolean(key && saved?.some((outfit) => outfit.piecesKey === key));
  const noteChanged = Boolean(entry) && note.trim() !== (entry?.note ?? '');
  const missing = missingPiecesMessage(pieces);

  /** True when it worked. */
  const run = async (name: string, title: string, action: () => Promise<void>) => {
    if (busy) return false;
    setBusy(name);
    try {
      await action();
      return true;
    } catch (err) {
      Alert.alert(title, authErrorMessage(err));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const use = (outfit: OutfitInput) =>
    run('use', 'Could not update this day', async () => {
      const placed = await placeOutfit(userId, day, outfit);
      if (placed) {
        onDayChanged(day, placed);
        setNote(placed.note ?? '');
        setMode('day');
      }
    });

  const markWorn = () =>
    run('worn', 'Could not mark as worn', async () => {
      if (!entry) return;
      onDayChanged(day, await markDayWorn(userId, day));
      tellMuse(userId, entry, 'worn');
    });

  const backToPlan = () =>
    run('worn', 'Could not undo', async () => {
      if (entry) onDayChanged(day, await undoWorn(userId, entry));
    });

  const toggleSaved = () =>
    run('save', 'Could not save this outfit', async () => {
      if (!entry) return;
      if (isSaved) {
        await unsaveOutfit(userId, entry.pieces);
      } else {
        await saveOutfit(userId, 'calendar', entry);
        tellMuse(userId, entry, 'save');
      }
      onSavedChanged();
    });

  const saveNote = () =>
    run('note', 'Could not save the note', async () => {
      const updated = await setDayNote(userId, day, note);
      onDayChanged(day, updated);
      setNote(updated.note ?? '');
    });

  const remove = () => {
    Alert.alert('Remove this outfit?', `It will be taken off ${dayTitle(day)}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void run('remove', 'Could not remove', async () => {
            await removeDay(userId, day);
            onDayChanged(day, null);
            setNote('');
          });
        },
      },
    ]);
  };

  const tryOn = () => {
    const params = tryOnParams(pieces);
    if (!Object.keys(params).length) {
      Alert.alert('See it on me', missing ?? 'This outfit has no clothes to try on.');
      return;
    }
    if (!missing) {
      onTryOn(params);
      return;
    }
    Alert.alert('See it on me', `${missing} The rest will be tried on.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: () => onTryOn(params) },
    ]);
  };

  const close = () => {
    if (!noteChanged) {
      onClose();
      return;
    }
    Alert.alert('Keep your note?', 'You changed the note but didn’t save it.', [
      { text: 'Discard', style: 'destructive', onPress: onClose },
      {
        text: 'Save',
        onPress: () => {
          void saveNote().then((ok) => {
            if (ok) onClose();
          });
        },
      },
    ]);
  };

  const pickSaved = () => {
    if (savedError) {
      return (
        <>
          <SheetNote title="Couldn’t load your saved outfits" body={savedError} />
          <SheetButton label="Try again" kind="primary" onPress={onRetrySaved} />
        </>
      );
    }
    if (!saved) return <SheetNote body="Loading your saved outfits…" />;
    if (!saved.length) {
      return (
        <SheetNote
          title="No saved outfits yet"
          body="Tap the bookmark on today’s outfit or on a Muse look, and it will show up here."
        />
      );
    }
    return (
      <SavedOutfitGrid
        outfits={saved}
        closet={closet}
        disabled={Boolean(busy)}
        onPress={(outfit) => void use(outfit)}
      />
    );
  };

  const choices = (
    <>
      <SheetButton
        kind="primary"
        label={isPast ? 'Log what I wore' : 'Pick a saved outfit'}
        onPress={() => setMode('saved')}
      />
      {!isPast ? <SheetButton label="Ask Muse" onPress={() => setMode('muse')} /> : null}
    </>
  );

  const openEditor = (event: CalendarEvent | null) => {
    setEventMessage(null);
    setEditing(event);
    setMode('event');
  };

  if (mode === 'event') {
    return (
      <OutfitSheet
        title={editing ? 'Edit event' : 'Add event'}
        onClose={onClose}
        onBack={() => setMode('day')}>
        <EventEditor
          userId={userId}
          day={day}
          event={editing}
          remindersOff={profile?.event_reminders_enabled === false}
          onSaved={(saved, newlyImportant) => {
            onEventSaved(saved, newlyImportant);
            if (saved.day !== day) setEventMessage(`Moved to ${dayTitle(saved.day)}.`);
            setMode('day');
          }}
          onDeleted={(event) => {
            onEventDeleted(event);
            setMode('day');
          }}
        />
      </OutfitSheet>
    );
  }

  if (mode === 'saved' || mode === 'muse' || mode === 'change') {
    const titles = {
      change: 'Change outfit',
      saved: isPast ? 'What did you wear?' : 'Saved outfits',
      muse: 'Ask Muse',
    };
    return (
      <OutfitSheet
        title={titles[mode]}
        onClose={onClose}
        onBack={() => setMode(mode !== 'change' && entry ? 'change' : 'day')}>
        {mode === 'saved' ? (
          pickSaved()
        ) : mode === 'muse' ? (
          <MuseDayPlanner
            userId={userId}
            day={day}
            garments={garments}
            profile={profile}
            busy={busy === 'use'}
            onUse={(outfit) => void use(outfit)}
          />
        ) : (
          choices
        )}
      </OutfitSheet>
    );
  }

  return (
    <OutfitSheet title={dayTitle(day)} onClose={close}>
      <DayEvents
        events={events}
        message={eventMessage}
        onAdd={() => openEditor(null)}
        onOpen={openEditor}
      />
      {!entry ? (
        <>
          <SheetNote
            title={isPast ? 'Nothing logged' : 'Nothing planned'}
            body={
              isPast
                ? 'Log what you wore to keep track of how often you wear each piece.'
                : 'Pick an outfit you saved, or let Muse suggest one for this day.'
            }
          />
          {choices}
        </>
      ) : (
        <>
          <View style={[styles.tag, entry.status === 'worn' ? styles.tagWorn : styles.tagPlanned]}>
            <Text style={[styles.tagText, entry.status === 'worn' && styles.tagTextWorn]}>
              {entry.status === 'worn' ? 'Worn' : 'Planned'}
            </Text>
          </View>
          <OutfitCollage pieces={pieces} size="full" />

          {entry.status === 'planned' && day <= today ? (
            <SheetButton
              kind="primary"
              label="Mark as worn"
              busy={busy === 'worn'}
              onPress={() => void markWorn()}
            />
          ) : null}
          <ButtonRow>
            <SheetButton half label="See it on me" onPress={tryOn} />
            <SheetButton
              half
              label={isSaved ? 'Saved ✓' : 'Save'}
              busy={busy === 'save'}
              disabled={!saved}
              onPress={() => void toggleSaved()}
            />
          </ButtonRow>

          <PieceNames pieces={pieces} />

          <View style={styles.noteBox}>
            <TextInput
              value={note}
              onChangeText={setNote}
              maxLength={MAX_NOTE_LENGTH}
              multiline
              accessibilityLabel="Note"
              placeholder="Add a note, like where you’re going"
              placeholderTextColor={Colors.light.textSecondary}
              style={styles.noteInput}
            />
          </View>
          {noteChanged ? (
            <SheetButton
              label="Save note"
              busy={busy === 'note'}
              onPress={() => void saveNote()}
            />
          ) : null}

          <ButtonRow>
            <SheetButton half label="Change" onPress={() => setMode('change')} />
            <SheetButton
              half
              kind="danger"
              label="Remove"
              busy={busy === 'remove'}
              onPress={remove}
            />
          </ButtonRow>
          {entry.status === 'worn' && entry.wasPlanned ? (
            <SheetButton
              label="I didn’t wear this"
              busy={busy === 'worn'}
              onPress={() => void backToPlan()}
            />
          ) : null}
        </>
      )}
    </OutfitSheet>
  );
}

const styles = StyleSheet.create({
  tag: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  tagWorn: { backgroundColor: Colors.light.primary },
  tagPlanned: { backgroundColor: Colors.light.sand },
  tagText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.primary },
  tagTextWorn: { color: Colors.light.onPrimary },
  noteBox: {
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.light.backgroundElement,
  },
  noteInput: {
    minHeight: 44,
    fontFamily: Typeface.body,
    fontSize: 15,
    lineHeight: 21,
    color: Colors.light.text,
    textAlignVertical: 'top',
  },
});
