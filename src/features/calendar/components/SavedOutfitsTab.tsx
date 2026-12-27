import { useRouter } from 'expo-router';
import { useState } from 'react';

import type { ClosetGarment } from '@/features/closet/types';
import { ClosetErrorState, ClosetLoadingState } from '@/features/closet/components/ClosetStates';
import { syncDailyFlags } from '@/features/daily/dailySync';

import type { SavedOutfit } from '../types';
import { SavedOutfitGrid } from './SavedOutfitGrid';
import { SavedOutfitSheet } from './SavedOutfitSheet';
import { SheetButton, SheetNote } from './SheetKit';

/** The Outfits side of My Closet. */
export function SavedOutfitsTab({
  userId,
  outfits,
  error,
  closet,
  onReload,
  onNew,
}: {
  userId: string;
  outfits: SavedOutfit[] | null;
  error: string | null;
  closet: ReadonlyMap<string, ClosetGarment> | null;
  onReload: () => void;
  onNew: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<SavedOutfit | null>(null);

  if (error && !outfits) return <ClosetErrorState message={error} onRetry={onReload} />;
  if (!outfits) return <ClosetLoadingState />;

  return (
    <>
      {outfits.length ? (
        <SavedOutfitGrid outfits={outfits} closet={closet} onPress={setOpen} />
      ) : (
        <>
          <SheetNote
            title="No saved outfits yet"
            body="Put one together yourself, or tap the bookmark on today’s outfit or on a Muse look."
          />
          <SheetButton kind="primary" label="Make an outfit" onPress={onNew} />
          <SheetButton label="See today’s outfit" onPress={() => router.push('/today')} />
        </>
      )}
      {open ? (
        <SavedOutfitSheet
          key={open.id}
          userId={userId}
          outfit={open}
          closet={closet}
          onPlan={() => {
            const plan = open.id;
            setOpen(null);
            router.push({ pathname: '/calendar', params: { plan } });
          }}
          onTryOn={(params) => {
            setOpen(null);
            router.push({ pathname: '/see-it-on-me', params });
          }}
          onChanged={() => {
            onReload();
            void syncDailyFlags(userId);
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
