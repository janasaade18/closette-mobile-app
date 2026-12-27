import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClosetButton, ClosetField, EmptyHangers, LitBox, SectionTitle, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { OutfitSheet, SheetButton } from '@/features/calendar/components/SheetKit';
import { MAX_NAME_LENGTH, defaultOutfitName } from '@/features/calendar/outfits';
import { isOutfitSaved, saveOutfit } from '@/features/calendar/services/outfitsApi';
import { ClosetCategoryRail } from '@/features/closet/components/ClosetCategoryRail';
import { ClosetShelves } from '@/features/closet/components/ClosetShelves';
import { ClosetErrorState, ClosetLoadingState } from '@/features/closet/components/ClosetStates';
import { fetchClosetGarments } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import {
  CLOSET_BUCKETS,
  countByBucket,
  resolveClosetBucket,
  type ClosetBucket,
} from '@/features/closet/utils/closetOrganize';
import { OutfitBoard } from '@/features/daily/components/OutfitBoard';
import { cleanGarmentTitle } from '@/features/daily/dailyStore';
import { syncDailyFlags } from '@/features/daily/dailySync';
import { makePieceFromGarment, type DailyOutfitPiece } from '@/features/daily/types';
import { upperFirst } from '@/lib/text';

import { MIN_OUTFIT_PIECES, togglePiece } from '../utils/builder';

const BOARD_HEIGHT = 250;

/** Form an outfit by hand: tap clothes on the shelves, and they go on the board. */
export default function NewOutfitScreen({ onDone, onAddPiece }: { onDone: () => void; onAddPiece: () => void }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [garments, setGarments] = useState<ClosetGarment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bucket, setBucket] = useState<ClosetBucket>('all');
  const [pieces, setPieces] = useState<DailyOutfitPiece[]>([]);
  /** The name being typed. Null while the clothes are still being picked. */
  const [name, setName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    try {
      setGarments(await fetchClosetGarments(userId));
    } catch (err) {
      setError(authErrorMessage(err));
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => countByBucket(garments ?? []), [garments]);
  const sections = useMemo(
    () =>
      CLOSET_BUCKETS.flatMap(({ id, label }) => {
        if (id === 'all' || (bucket !== 'all' && bucket !== id)) return [];
        const items = (garments ?? []).filter((garment) => resolveClosetBucket(garment) === id);
        return items.length ? [{ id, label, items }] : [];
      }),
    [garments, bucket],
  );
  const picked = useMemo(() => new Set(pieces.map((piece) => piece.id)), [pieces]);

  const leave = () => {
    if (saving) return;
    if (pieces.length < MIN_OUTFIT_PIECES) {
      onDone();
      return;
    }
    Alert.alert('Leave without saving?', 'This outfit isn’t saved yet.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: onDone },
    ]);
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveRef.current();
      return true;
    });
    return () => back.remove();
  }, []);

  const save = async () => {
    if (!userId || saving || !name?.trim()) return;
    setSaving(true);
    try {
      if (await isOutfitSaved(userId, pieces)) {
        Alert.alert('You already have this outfit', 'The same pieces are saved in My closet, under Outfits.');
        setSaving(false);
        return;
      }
      // "calendar" is the source for outfits people put together themselves.
      await saveOutfit(userId, 'calendar', { pieces }, name);
      void syncDailyFlags(userId);
      onDone();
    } catch (err) {
      Alert.alert('Could not save this outfit', authErrorMessage(err));
      setSaving(false);
    }
  };

  const missing = MIN_OUTFIT_PIECES - pieces.length;

  return (
    <View style={[styles.room, { paddingTop: Math.max(insets.top, 24) }]}>
      <TopBar title="New outfit" onBack={leave} close />

      {error ? (
        <View style={styles.state}>
          <ClosetErrorState message={error} onRetry={() => void load()} />
        </View>
      ) : !garments ? (
        <View style={styles.state}>
          <ClosetLoadingState />
        </View>
      ) : garments.length < MIN_OUTFIT_PIECES ? (
        <View style={styles.state}>
          <EmptyHangers count={3} lit={1} onNavy />
          <Text style={styles.emptyTitle}>Add a few pieces first</Text>
          <Text style={styles.emptyBody}>An outfit needs at least two pieces from your closet.</Text>
          <ClosetButton label="Add a piece" onPress={onAddPiece} style={styles.wide} />
        </View>
      ) : (
        <>
          <View style={styles.board}>
            {pieces.length ? (
              <OutfitBoard
                pieces={pieces}
                height={BOARD_HEIGHT}
                onPressPiece={(piece) => setPieces((current) => togglePiece(current, piece))}
              />
            ) : (
              <LitBox shelf>
                <View style={styles.boardEmpty}>
                  <EmptyHangers count={3} />
                  <Text style={styles.boardText}>Tap your clothes to put them together</Text>
                </View>
              </LitBox>
            )}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <ClosetCategoryRail selected={bucket} counts={counts} onSelect={setBucket} />
            {sections.map((section) => (
              <View key={section.id} style={styles.section}>
                <SectionTitle title={section.label} />
                <ClosetShelves
                  garments={section.items}
                  picked={picked}
                  onPress={(garment) =>
                    setPieces((current) =>
                      togglePiece(current, makePieceFromGarment(garment, cleanGarmentTitle(garment))),
                    )
                  }
                />
              </View>
            ))}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) + 4 }]}>
            <ClosetButton
              label={
                missing > 0
                  ? `Pick ${missing} ${pieces.length ? 'more' : 'or more'}`
                  : `Save outfit, ${pieces.length} pieces`
              }
              disabled={missing > 0}
              onPress={() => setName(upperFirst(defaultOutfitName(pieces)))}
            />
          </View>
        </>
      )}

      {name !== null ? (
        <OutfitSheet title="Name your outfit" tone="navy" onClose={() => (saving ? undefined : setName(null))}>
          <OutfitBoard pieces={pieces} height={300} />
          <ClosetField
            label="Outfit name"
            value={name}
            onChangeText={setName}
            maxLength={MAX_NAME_LENGTH}
            returnKeyType="done"
            placeholder="Name this outfit"
            onSubmitEditing={() => void save()}
          />
          <SheetButton
            kind="primary"
            label="Save outfit"
            busy={saving}
            disabled={!name.trim()}
            onPress={() => void save()}
          />
        </OutfitSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  state: { flex: 1, paddingHorizontal: PageGutter, paddingTop: 24, gap: 8 },
  emptyTitle: { ...Type.title, color: Closet.ivory, textAlign: 'center', marginTop: 20 },
  emptyBody: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  wide: { marginTop: 14 },
  board: { paddingHorizontal: PageGutter, paddingBottom: 14 },
  boardEmpty: { height: BOARD_HEIGHT, justifyContent: 'center', gap: 22 },
  boardText: { ...Type.headingSmall, color: Closet.ink, textAlign: 'center' },
  content: { paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 24, gap: 20 },
  section: { gap: 14 },
  footer: {
    paddingHorizontal: PageGutter,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Closet.edge,
    backgroundColor: Closet.night,
  },
});
