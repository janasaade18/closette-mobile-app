import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { BrassRail, ClosetField, Hook } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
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
      {!isPast ? <SheetButton kind="primary" label="Ask Muse" onPress={() => setMode('muse')} /> : null}
      <SheetButton
        kind={isPast ? 'primary' : 'secondary'}
        label={isPast ? 'Log what I wore' : 'Pick a saved outfit'}
        onPress={() => setMode('saved')}
      />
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
      muse: dayTitle(day),
    };
    return (
      <OutfitSheet
        title={titles[mode]}
        tone={mode === 'muse' ? 'navy' : 'ivory'}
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
    <OutfitSheet
      title={dayTitle(day)}
      subtitle={
        entry
          ? entry.status === 'worn'
            ? 'Worn'
            : 'Planned'
          : isPast
            ? 'Nothing logged'
            : 'Nothing planned'
      }
      onClose={close}>
      {entry ? (
        <OutfitCollage pieces={pieces} size="full" style={styles.board} />
      ) : (
        <View style={styles.empty}>
          <BrassRail style={styles.emptyRail} />
          <View style={styles.emptyHook}>
            <Hook size={34} />
          </View>
          <Text style={styles.emptyText}>
            {isPast
              ? 'Log what you wore to keep track of how often you wear each piece.'
              : 'Pick an outfit you saved, or let Muse suggest one.'}
          </Text>
        </View>
      )}

      <DayEvents
        events={events}
        message={eventMessage}
        remindersOff={profile?.event_reminders_enabled === false}
        onAdd={() => openEditor(null)}
        onOpen={openEditor}
      />

      {!entry ? (
        choices
      ) : (
        <>
          <ClosetField
            label="Note"
            onIvory
            value={note}
            onChangeText={setNote}
            maxLength={MAX_NOTE_LENGTH}
            placeholder="Where you’re going, what to bring"
          />
          {noteChanged ? (
            <SheetButton label="Save note" busy={busy === 'note'} onPress={() => void saveNote()} />
          ) : null}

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
            <SheetButton half label="Change" onPress={() => setMode('change')} />
          </ButtonRow>
          <SheetButton
            label={isSaved ? 'Saved to your outfits' : 'Save to my outfits'}
            busy={busy === 'save'}
            disabled={!saved}
            onPress={() => void toggleSaved()}
          />

          <PieceNames pieces={pieces} />

          {entry.status === 'worn' && entry.wasPlanned ? (
            <SheetButton
              label="I didn’t wear this"
              busy={busy === 'worn'}
              onPress={() => void backToPlan()}
            />
          ) : null}
          <SheetButton
            kind="danger"
            label="Remove from this day"
            busy={busy === 'remove'}
            onPress={remove}
          />
        </>
      )}
    </OutfitSheet>
  );
}

const styles = StyleSheet.create({
  board: {
    width: '100%',
    height: 210,
    borderRadius: 16,
    backgroundColor: Closet.paper,
    borderWidth: 1,
    borderColor: Closet.linen,
  },
  empty: {
    minHeight: 104,
    borderRadius: 16,
    paddingTop: 58,
    paddingBottom: 18,
    paddingHorizontal: 20,
    overflow: 'hidden',
    backgroundColor: Closet.paper,
    borderWidth: 1,
    borderColor: Closet.linen,
  },
  emptyRail: { position: 'absolute', top: 24, right: 0, left: 0 },
  emptyHook: { position: 'absolute', top: 10, right: 0, left: 0, alignItems: 'center' },
  emptyText: { ...Type.small, color: Closet.mutedInk, textAlign: 'center' },
});
