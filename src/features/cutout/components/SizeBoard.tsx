import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { HookLoader } from '@/components/closet';
import { useAuth } from '@/features/auth/AuthContext';
import { fetchClosetGarments } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';
import { makePieceFromGarment } from '@/features/daily/types';

import { outfitAround, tidySize } from '../utils/zoom';

/** The piece on an outfit with some of the user's other clothes. Pinch to change its size. */
export function SizeBoard({
  garmentId,
  cutout,
  size,
  onSize,
}: {
  garmentId: string;
  /** The piece as it will be saved. Null while it is being made. */
  cutout: string | null;
  size: number;
  onSize: (size: number) => void;
}) {
  const { user } = useAuth();
  const [garments, setGarments] = useState<ClosetGarment[] | null>(null);
  const [height, setHeight] = useState(0);
  const start = useRef<{ distance: number; size: number } | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    fetchClosetGarments(user.id)
      .then((rows) => current && setGarments(rows))
      // Without the others it still works, only with nothing to compare with.
      .catch(() => current && setGarments([]));
    return () => {
      current = false;
    };
  }, [user?.id]);

  const outfit = useMemo(() => {
    if (!garments) return null;
    const own = garments.find((garment) => garment.id === garmentId);
    const piece = own
      ? makePieceFromGarment(own, 'This piece')
      : { id: garmentId, slot: 'top' as const, name: 'This piece', imageUrl: null, source: 'closet' as const };
    return outfitAround(
      piece,
      garments.map((garment) => makePieceFromGarment(garment, garment.id)),
    );
  }, [garments, garmentId]);

  const distance = (event: GestureResponderEvent) => {
    const [a, b] = event.nativeEvent.touches;
    return a && b ? Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)) : null;
  };

  const move = (event: GestureResponderEvent) => {
    const now = distance(event);
    if (!now) {
      start.current = null;
      return;
    }
    start.current ??= { distance: now, size };
    onSize(tidySize((start.current.size * now) / start.current.distance));
  };

  return (
    <View
      accessible
      accessibilityLabel="The piece on an outfit. Pinch to change its size."
      style={styles.board}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={move}
      onResponderMove={move}
      onResponderRelease={() => {
        start.current = null;
      }}
      onResponderTerminate={() => {
        start.current = null;
      }}>
      {outfit && cutout && height > 0 ? (
        <View pointerEvents="none">
          <OutfitCollage
            pieces={outfit.map((piece) =>
              piece.id === garmentId ? { ...piece, imageUrl: cutout, size } : piece,
            )}
            size="full"
            style={[styles.collage, { height }]}
          />
        </View>
      ) : (
        <HookLoader onIvory title="Putting it on an outfit…" style={styles.wait} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flex: 1 },
  collage: { width: '100%', borderRadius: 0 },
  wait: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
