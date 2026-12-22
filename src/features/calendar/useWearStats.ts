import { useEffect, useState } from 'react';

import type { ClosetGarment } from '@/features/closet/types';

import { wearLabel } from './outfits';
import { fetchWearStats } from './services/outfitsApi';

/** "4 times · last on 18 Dec", "…" while loading, or null when it can't be read. */
export function useWearLabel(garment: ClosetGarment | null): string | null {
  const [result, setResult] = useState<{ id: string; label: string | null } | null>(null);
  const id = garment?.id ?? null;
  const userId = garment?.profile_id ?? null;

  useEffect(() => {
    if (!id || !userId) return;
    let cancelled = false;
    fetchWearStats(userId, id)
      .then((stats) => wearLabel(stats))
      .catch(() => null)
      .then((label) => {
        if (!cancelled) setResult({ id, label });
      });
    return () => {
      cancelled = true;
    };
  }, [id, userId]);

  return result?.id === id ? result.label : '…';
}
