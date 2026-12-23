import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import { catalogProductById } from '@/features/catalog/api';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import PrimaryButton from '@/onboarding/components/PrimaryButton';

import { photoSource } from '../photoSource';
import type { TryOnJob } from '../types';

type Props = {
  job: TryOnJob;
  onChangePieces: () => void;
  onNewLook: () => void;
};

export function TryOnResult({ job, onChangePieces, onNewLook }: Props) {
  const router = useRouter();
  const [opened, setOpened] = useState<CatalogProduct | null>(null);
  const shopPieces = job.pieces.filter((piece) => piece.source === 'shop');

  const share = () => {
    if (!job.resultUrl) return;
    void Share.share({
      message: `My Closette look: ${job.pieces.map((piece) => piece.name).join(', ')}\n${job.resultUrl}`,
      url: job.resultUrl,
    });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.stage}>
        {job.resultUrl ? (
          <Image
            source={photoSource(job.resultUrl)}
            // The gallery already has the small copy, so the look shows at once.
            placeholder={job.thumbUrl ? photoSource(job.thumbUrl) : null}
            placeholderContentFit="cover"
            style={styles.result}
            contentFit="cover"
            transition={250}
          />
        ) : (
          <Text style={styles.missing}>This look has expired. Make it again to see it.</Text>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Share this look" onPress={share} style={styles.share}>
          <SymbolView name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} size={18} tintColor={Colors.light.primary} />
        </Pressable>
      </View>

      <Text style={styles.caption}>{job.pieces.map((piece) => piece.name).join(' · ')}</Text>

      {shopPieces.length ? (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Complete the look</Text>
          {shopPieces.map((piece) => (
            <View key={piece.id} style={styles.shopRow}>
              <View style={styles.thumb}>
                {piece.imageUrl ? <Image source={{ uri: piece.imageUrl }} style={styles.thumbImage} contentFit="contain" /> : null}
              </View>
              <View style={styles.shopCopy}>
                <Text numberOfLines={1} style={styles.shopName}>
                  {piece.name}
                </Text>
                <Text numberOfLines={1} style={styles.shopMeta}>
                  {[piece.brandName, formatPrice(piece.price)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {catalogProductById(piece.id) || piece.brandId ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Shop ${piece.name}`}
                  onPress={() => {
                    const product = catalogProductById(piece.id);
                    if (product) setOpened(product);
                    else router.push({ pathname: '/brands/[brandId]', params: { brandId: piece.brandId as string } });
                  }}
                  style={styles.shopButton}>
                  <Text style={styles.shopButtonText}>Shop</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <View>
        <PrimaryButton title="Change pieces" onPress={onChangePieces} bottomSpacing={10} />
        <PrimaryButton title="Start a new look" tone="outline" onPress={onNewLook} bottomSpacing={0} />
      </View>

      <FeaturedProductSheet product={opened} source="try_on" onClose={() => setOpened(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  stage: {
    aspectRatio: 3 / 4,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  result: { ...StyleSheet.absoluteFill },
  missing: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, padding: 24, textAlign: 'center' },
  share: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  caption: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, textAlign: 'center' },
  panel: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    gap: 12,
  },
  panelTitle: { fontFamily: Typeface.display, fontSize: 18, color: Colors.light.primary },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 64, borderRadius: 10, backgroundColor: Colors.light.canvas, overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
  shopCopy: { flex: 1 },
  shopName: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.text },
  shopMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  shopButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: Colors.light.primary,
  },
  shopButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.onPrimary },
});
