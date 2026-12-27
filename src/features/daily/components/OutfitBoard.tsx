import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native';

import { type ClosetIcon, LitBox } from '@/components/closet';

import type { DailyOutfitPiece } from '../types';
import { OutfitCollage } from './OutfitCollage';

/** The big outfit, standing in a lit part of the closet. */
export function OutfitBoard({
  pieces,
  height,
  badge,
  badgeIcon,
  onPressPiece,
  tagShop,
  style,
}: {
  pieces: DailyOutfitPiece[];
  height: number;
  badge?: string | null;
  badgeIcon?: ClosetIcon;
  onPressPiece?: (piece: DailyOutfitPiece) => void;
  tagShop?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <LitBox shelf badge={badge} badgeIcon={badgeIcon} style={style}>
      <OutfitCollage
        pieces={pieces}
        size="full"
        light={false}
        onPressPiece={onPressPiece}
        tagShop={tagShop}
        style={[styles.collage, { height }, badge ? styles.underBadge : null]}
      />
    </LitBox>
  );
}

const styles = StyleSheet.create({
  collage: { width: '100%', borderRadius: 0, backgroundColor: 'transparent' },
  underBadge: { marginTop: 40 },
});
