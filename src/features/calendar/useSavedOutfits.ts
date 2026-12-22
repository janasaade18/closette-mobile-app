import { useCallback, useState } from 'react';

import { authErrorMessage } from '@/features/auth/userProfile';

import { fetchSavedOutfits } from './services/outfitsApi';
import type { SavedOutfit } from './types';

/** `outfits` is null until the first load. Call `reload` when the screen is focused. */
export function useSavedOutfits(userId: string | null) {
  const [outfits, setOutfits] = useState<SavedOutfit[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      setOutfits(await fetchSavedOutfits(userId));
      setError(null);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  }, [userId]);

  return { outfits, error, reload };
}
