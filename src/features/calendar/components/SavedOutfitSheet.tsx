import { useState } from 'react';
import { Alert, StyleSheet, TextInput } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';

import { MAX_NAME_LENGTH, missingPiecesMessage, tryOnParams, withClosetPhotos } from '../outfits';
import { renameSavedOutfit, unsaveOutfit } from '../services/outfitsApi';
import type { SavedOutfit } from '../types';
import { ButtonRow, OutfitSheet, PieceNames, SheetButton, SheetNote } from './SheetKit';

/** Mount with key={outfit.id}. */
export function SavedOutfitSheet({
  userId,
  outfit,
  closet,
  onPlan,
  onTryOn,
  onChanged,
  onClose,
}: {
  userId: string;
  outfit: SavedOutfit;
  closet: ReadonlyMap<string, ClosetGarment> | null;
  onPlan: () => void;
  onTryOn: (params: Record<string, string>) => void;
  /** After a rename or removal, so the list can reload. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(outfit.name);
  const [savedName, setSavedName] = useState(outfit.name);
  const [busy, setBusy] = useState<'name' | 'remove' | null>(null);
  const pieces = withClosetPhotos(outfit.pieces, closet);
  const missing = missingPiecesMessage(pieces);
  const params = tryOnParams(pieces);

  const run = async (kind: 'name' | 'remove', title: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await action();
    } catch (err) {
      Alert.alert(title, authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const rename = () =>
    run('name', 'Could not rename', async () => {
      const updated = await renameSavedOutfit(userId, outfit.id, name);
      setName(updated.name);
      setSavedName(updated.name);
      onChanged();
    });

  const remove = () => {
    Alert.alert('Remove saved outfit?', 'Your clothes and calendar stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void run('remove', 'Could not remove', async () => {
            await unsaveOutfit(userId, outfit.pieces);
            onChanged();
            onClose();
          });
        },
      },
    ]);
  };

  return (
    <OutfitSheet title="Saved outfit" onClose={onClose}>
      <OutfitCollage pieces={pieces} size="full" />
      <TextInput
        value={name}
        onChangeText={setName}
        maxLength={MAX_NAME_LENGTH}
        returnKeyType="done"
        accessibilityLabel="Outfit name"
        placeholder="Name this outfit"
        placeholderTextColor={Colors.light.textSecondary}
        onSubmitEditing={() => {
          if (name.trim() && name.trim() !== savedName) void rename();
        }}
        style={styles.name}
      />
      {name.trim() !== savedName ? (
        <SheetButton
          label="Save name"
          busy={busy === 'name'}
          disabled={!name.trim()}
          onPress={() => void rename()}
        />
      ) : null}
      {missing ? <SheetNote body={missing} /> : null}
      <SheetButton kind="primary" label="Plan for a day" onPress={onPlan} />
      <ButtonRow>
        <SheetButton
          half
          label="See it on me"
          disabled={!Object.keys(params).length}
          onPress={() => onTryOn(params)}
        />
        <SheetButton half kind="danger" label="Remove" busy={busy === 'remove'} onPress={remove} />
      </ButtonRow>
      <PieceNames pieces={pieces} />
    </OutfitSheet>
  );
}

const styles = StyleSheet.create({
  name: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontFamily: Typeface.display,
    fontSize: 18,
    color: Colors.light.primary,
    backgroundColor: Colors.light.backgroundElement,
  },
});
