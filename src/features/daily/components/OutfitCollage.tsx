import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Closet, PageGutter, Surface, Typeface } from '@/constants/theme';
import { sizeOf } from '@/features/cutout/utils/zoom';
import { pieceAccessoryPlace, type DailyOutfitPiece, type DailyPieceSlot } from '../types';

export type OutfitCollageSize = 'thumb' | 'full';

type BoxRect = {
  left: DimensionValue;
  top: DimensionValue;
  width: DimensionValue;
  height: DimensionValue;
  zIndex: number;
};

type Props = {
  pieces: DailyOutfitPiece[];
  size: OutfitCollageSize;
  style?: StyleProp<ViewStyle>;
  /** Makes every piece tappable. */
  onPressPiece?: (piece: DailyOutfitPiece) => void;
  /** Marks the pieces that are for sale. */
  tagShop?: boolean;
  /** Off when the box around it already has the light. */
  light?: boolean;
};

function computeLayout(pieces: DailyOutfitPiece[]): Map<string, BoxRect> {
  const layout = new Map<string, BoxRect>();
  const bySlot = new Map<DailyPieceSlot, DailyOutfitPiece>();
  const extras: DailyOutfitPiece[] = [];

  // The bag gets the big accessory spot, or whatever there is without one.
  const accessories = pieces.filter((piece) => piece.slot === 'accessory');
  const inPlace = (place: string) =>
    accessories.find((piece) => pieceAccessoryPlace(piece) === place);
  const accessory = inPlace('bag') ?? inPlace('accessory') ?? inPlace('jewelry');
  const rest = accessories.filter((piece) => piece !== accessory);
  const jewelry =
    rest.find((piece) => pieceAccessoryPlace(piece) === 'jewelry') ?? rest[1];
  const other = rest.find((piece) => piece !== jewelry);

  for (const piece of pieces) {
    if (piece === accessory || piece === jewelry || piece === other) continue;
    if (piece.slot !== 'accessory' && !bySlot.has(piece.slot)) {
      bySlot.set(piece.slot, piece);
    } else {
      extras.push(piece);
    }
  }

  const outer = bySlot.get('outer');
  const dress = bySlot.get('dress');
  const top = bySlot.get('top');
  const bottom = bySlot.get('bottom');
  const shoes = bySlot.get('shoes');

  if (dress) {
    if (outer) {
      layout.set(outer.id, { left: '3%', top: '5%', width: '48%', height: '64%', zIndex: 1 });
      layout.set(dress.id, {
        left: accessory ? '38%' : '44%',
        top: '5%',
        width: accessory ? '42%' : '50%',
        height: '86%',
        zIndex: 2,
      });
      if (shoes) {
        layout.set(shoes.id, { left: '6%', top: '68%', width: '34%', height: '28%', zIndex: 4 });
      }
      if (accessory) {
        layout.set(accessory.id, { left: '72%', top: '48%', width: '26%', height: '36%', zIndex: 5 });
      }
    } else {
      layout.set(dress.id, {
        left: shoes || accessory ? '10%' : '20%',
        top: '4%',
        width: shoes || accessory ? '56%' : '60%',
        height: '88%',
        zIndex: 2,
      });
      if (shoes && accessory) {
        layout.set(accessory.id, { left: '64%', top: '12%', width: '30%', height: '36%', zIndex: 3 });
        layout.set(shoes.id, { left: '60%', top: '60%', width: '34%', height: '32%', zIndex: 4 });
      } else if (shoes) {
        layout.set(shoes.id, { left: '58%', top: '56%', width: '36%', height: '36%', zIndex: 4 });
      } else if (accessory) {
        layout.set(accessory.id, { left: '62%', top: '28%', width: '32%', height: '42%', zIndex: 4 });
      }
    }
  } else if (outer) {
    // Full Pinterest board layout with outer layer back-left.
    layout.set(outer.id, { left: '2%', top: '4%', width: '50%', height: '64%', zIndex: 1 });
    if (top) {
      layout.set(top.id, {
        left: '44%',
        top: '4%',
        width: '46%',
        height: bottom ? '42%' : '56%',
        zIndex: 2,
      });
    }
    if (bottom) {
      layout.set(bottom.id, {
        left: accessory ? '30%' : '38%',
        top: top ? '36%' : '22%',
        width: accessory ? '44%' : '50%',
        height: top ? '58%' : '68%',
        zIndex: 3,
      });
    }
    if (shoes) {
      layout.set(shoes.id, { left: '4%', top: '68%', width: '34%', height: '28%', zIndex: 4 });
    }
    if (accessory) {
      layout.set(accessory.id, { left: '69%', top: '46%', width: '28%', height: '38%', zIndex: 5 });
    }
  } else {
    // No outer layer: top moves left, bottom overlaps center-right, missing slots leave no gaps.
    const hasSideExtras = Boolean(shoes || accessory);
    if (top && bottom) {
      layout.set(top.id, {
        left: hasSideExtras ? '6%' : '10%',
        top: '4%',
        width: hasSideExtras ? '48%' : '52%',
        height: '48%',
        zIndex: 2,
      });
      layout.set(bottom.id, {
        left: accessory ? '32%' : '38%',
        top: '36%',
        width: accessory ? '46%' : '52%',
        height: '58%',
        zIndex: 3,
      });
    } else if (top) {
      layout.set(top.id, {
        left: hasSideExtras ? '10%' : '20%',
        top: '12%',
        width: '56%',
        height: '66%',
        zIndex: 2,
      });
    } else if (bottom) {
      layout.set(bottom.id, {
        left: hasSideExtras ? '10%' : '20%',
        top: '10%',
        width: '56%',
        height: '74%',
        zIndex: 2,
      });
    }

    if (shoes) {
      layout.set(shoes.id, { left: '6%', top: '62%', width: '34%', height: '32%', zIndex: 4 });
    }
    if (accessory) {
      layout.set(accessory.id, { left: '66%', top: '10%', width: '30%', height: '36%', zIndex: 5 });
    }
  }

  // Small spots around the main pieces.
  const dressAlone = Boolean(dress && !outer);
  if (jewelry) {
    layout.set(jewelry.id, {
      left: dressAlone ? '2%' : '81%',
      top: dressAlone ? '5%' : outer ? '4%' : '49%',
      width: '17%',
      height: '18%',
      zIndex: 6,
    });
  }
  if (other) {
    layout.set(other.id, {
      left: dressAlone ? '2%' : '75%',
      top: dressAlone ? '76%' : outer ? '82%' : '74%',
      width: dressAlone ? '20%' : '23%',
      height: outer ? '15%' : '20%',
      zIndex: 6,
    });
  }

  // Place any extra pieces cleanly in the bottom-right corner.
  extras.forEach((extra, idx) => {
    layout.set(extra.id, {
      left: idx % 2 === 0 ? '68%' : '6%',
      top: idx % 2 === 0 ? '66%' : '6%',
      width: '26%',
      height: '26%',
      zIndex: 6 + idx,
    });
  });

  return layout;
}

function slotPlaceholderIcon(slot: DailyPieceSlot) {
  if (slot === 'shoes') {
    return { ios: 'shoe.fill', android: 'hiking', web: 'hiking' } as const;
  }
  if (slot === 'accessory') {
    return { ios: 'handbag.fill', android: 'shopping_bag', web: 'shopping_bag' } as const;
  }
  return { ios: 'tshirt.fill', android: 'checkroom', web: 'checkroom' } as const;
}

function CollagePiece({
  piece,
  rect,
  compact,
  onPress,
  tagShop,
}: {
  piece: DailyOutfitPiece;
  rect: BoxRect;
  compact: boolean;
  onPress?: (piece: DailyOutfitPiece) => void;
  tagShop?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(piece.imageUrl && !failed);
  // Larger than its place when the user made it so. Real width and height, not
  // a transform, so the picture stays sharp.
  const size: DimensionValue = `${Math.round((piece.size ?? sizeOf(piece.imageUrl)) * 100)}%`;

  const place = [
    styles.pieceWrap,
    {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      zIndex: rect.zIndex,
    },
  ];
  const content = (
    <>
      {(!showImage || !loaded) ? (
        <View style={[styles.placeholder, compact && styles.placeholderCompact]}>
          <SymbolView
            name={slotPlaceholderIcon(piece.slot)}
            size={compact ? 18 : 26}
            tintColor={Closet.mutedInk}
          />
        </View>
      ) : null}
      {showImage ? (
        <Image
          source={{ uri: piece.imageUrl! }}
          style={[{ width: size, height: size }, !loaded && styles.imageHidden]}
          contentFit="contain"
          transition={160}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
      {tagShop && !compact && piece.source === 'shop' ? (
        <View style={styles.shopTag}>
          <Text style={styles.shopTagText}>Shop</Text>
        </View>
      ) : null}
    </>
  );

  if (!onPress) return <View style={place}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={piece.name}
      onPress={() => onPress(piece)}
      style={place}>
      {content}
    </Pressable>
  );
}

export function OutfitCollage({ pieces, size, style, onPressPiece, tagShop, light = true }: Props) {
  const { width: screenWidth } = useWindowDimensions();
  const isThumb = size === 'thumb';
  const fullWidth = Math.max(260, screenWidth - PageGutter * 2);
  const containerDimensions = isThumb
    ? { width: 130, height: 140, borderRadius: 14 }
    : { width: fullWidth, height: Math.round(fullWidth * 1.02), borderRadius: 20 };

  const rects = computeLayout(pieces);

  return (
    <View style={[styles.canvas, containerDimensions, style]}>
      {light ? <View pointerEvents="none" style={styles.light} /> : null}
      {pieces.map((piece) => {
        const rect = rects.get(piece.id);
        if (!rect) return null;
        return (
          <CollagePiece
            key={piece.id}
            piece={piece}
            rect={rect}
            compact={isThumb}
            onPress={onPressPiece}
            tagShop={tagShop}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    backgroundColor: Closet.lining,
    overflow: 'hidden',
    position: 'relative',
  },
  light: { position: 'absolute', top: 0, right: 0, left: 0, height: '16%', ...Surface.light },
  pieceWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageHidden: {
    opacity: 0,
  },
  shopTag: {
    position: 'absolute',
    bottom: 0,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9,
    backgroundColor: Closet.ink,
  },
  shopTagText: { fontFamily: Typeface.bodyStrong, fontSize: 10, color: Closet.ivory },
  placeholder: {
    position: 'absolute',
    width: '78%',
    height: '78%',
    borderRadius: 14,
    backgroundColor: 'rgba(232, 221, 202, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderCompact: {
    borderRadius: 10,
  },
});
