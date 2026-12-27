import { useCallback, useEffect, useRef, useState } from 'react';

import { authErrorMessage } from '@/features/auth/userProfile';

import { registerSavedOutfitsRefresh } from './outfitRefresh';
import { fetchSavedOutfits } from './services/outfitsApi';
import type { SavedOutfit } from './types';

/** `outfits` is null until the first load. Call `reload` when the screen is focused. */
export function useSavedOutfits(userId: string | null) {
  const [outfits, setOutfits] = useState<SavedOutfit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!userId) return;
    latest.current += 1;
    const load = latest.current;
    try {
      const rows = await fetchSavedOutfits(userId);
      if (load !== latest.current) return;
      setOutfits(rows);
      setError(null);
    } catch (err) {
      if (load !== latest.current) return;
      setError(authErrorMessage(err));
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    return registerSavedOutfitsRefresh(userId, reload);
  }, [userId, reload]);

  return { outfits, error, reload };
}
