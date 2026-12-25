import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import { catalogProductById } from '@/features/catalog/api';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import PrimaryButton from '@/onboarding/components/PrimaryButton';

import { saveLookToPhotos, shareLookPicture } from '../lookMedia';
import { photoSource } from '../photoSource';
import type { TryOnJob } from '../types';
import { ExtrasRow } from './ExtrasRow';

type Props = {
  job: TryOnJob;
  onChangePieces: () => void;
  onNewLook: () => void;
  onDelete: (jobId: string) => Promise<void>;
};

type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saved'; message: string }
  | { kind: 'denied'; message: string }
  | { kind: 'error'; message: string };

export function TryOnResult({ job, onChangePieces, onNewLook, onDelete }: Props) {
  const router = useRouter();
  const [opened, setOpened] = useState<CatalogProduct | null>(null);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: 'idle' });
  const [actionError, setActionError] = useState<string | null>(null);
  const extras = job.extras ?? [];
  const shopPieces = [...job.pieces, ...extras].filter((piece) => piece.source === 'shop');

  const handleShare = async () => {
    if (!job.resultUrl || sharing) return;
    setSharing(true);
    setActionError(null);
    try {
      await shareLookPicture(job);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not share this look.');
    } finally {
      setSharing(false);
    }
  };

  const handleSave = async () => {
    if (!job.resultUrl || saving) return;
    setSaving(true);
    setActionError(null);
    setSaveStatus({ kind: 'idle' });
    try {
      const result = await saveLookToPhotos(job);
      if (result.status === 'saved') {
        setSaveStatus({ kind: 'saved', message: result.message });
      } else {
        setSaveStatus({ kind: 'denied', message: result.message });
      }
    } catch (error) {
      setSaveStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not save this look.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (deleting) return;
    Alert.alert('Delete look', "Delete this look? This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setDeleting(true);
          setActionError(null);
          onDelete(job.id)
            .catch((error: unknown) => {
              setActionError(error instanceof Error ? error.message : 'Could not delete this look.');
            })
            .finally(() => setDeleting(false));
        },
      },
    ]);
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
        {job.resultUrl ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share this look"
            disabled={sharing}
            onPress={() => void handleShare()}
            style={styles.share}>
            {sharing ? (
              <ActivityIndicator size="small" color={Colors.light.primary} />
            ) : (
              <SymbolView name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} size={18} tintColor={Colors.light.primary} />
            )}
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.caption}>{job.pieces.map((piece) => piece.name).join(' · ')}</Text>

      {extras.length ? (
        <View style={styles.extras}>
          <Text style={styles.panelTitle}>Goes with this look</Text>
          <ExtrasRow extras={extras} />
        </View>
      ) : null}

      {job.resultUrl ? (
        <View style={styles.mediaActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save to photos"
            disabled={saving}
            onPress={() => void handleSave()}
            style={styles.mediaButton}>
            {saving ? (
              <ActivityIndicator size="small" color={Colors.light.primary} />
            ) : (
              <SymbolView name={{ ios: 'arrow.down.to.line', android: 'download', web: 'download' }} size={16} tintColor={Colors.light.primary} />
            )}
            <Text style={styles.mediaButtonText}>Save to photos</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share picture"
            disabled={sharing}
            onPress={() => void handleShare()}
            style={styles.mediaButton}>
            {sharing ? (
              <ActivityIndicator size="small" color={Colors.light.primary} />
            ) : (
              <SymbolView name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} size={16} tintColor={Colors.light.primary} />
            )}
            <Text style={styles.mediaButtonText}>Share</Text>
          </Pressable>
        </View>
      ) : null}

      {saveStatus.kind === 'saved' ? (
        <View style={styles.infoBanner}>
          <Text style={styles.infoBannerText}>{saveStatus.message}</Text>
        </View>
      ) : null}

      {saveStatus.kind === 'denied' ? (
        <View style={styles.warningBanner}>
          <Text style={styles.warningBannerText}>{saveStatus.message}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void Linking.openSettings()}
            style={styles.settingsButton}>
            <Text style={styles.settingsButtonText}>Open Settings</Text>
          </Pressable>
        </View>
      ) : null}

      {saveStatus.kind === 'error' || actionError ? (
        <View style={styles.warningBanner}>
          <Text style={styles.warningBannerText}>{saveStatus.kind === 'error' ? saveStatus.message : actionError}</Text>
        </View>
      ) : null}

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

      <View style={styles.footerActions}>
        <PrimaryButton title="Change pieces" onPress={onChangePieces} bottomSpacing={10} />
        <PrimaryButton title="Start a new look" tone="outlineNavy" onPress={onNewLook} bottomSpacing={12} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete look"
          disabled={deleting}
          onPress={handleDelete}
          style={styles.deleteButton}>
          {deleting ? (
            <ActivityIndicator size="small" color={Colors.light.rust} />
          ) : (
            <Text style={styles.deleteButtonText}>Delete look</Text>
          )}
        </Pressable>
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
  extras: { gap: 10 },
  mediaActions: {
    flexDirection: 'row',
    gap: 10,
  },
  mediaButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  mediaButtonText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.primary,
  },
  infoBanner: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.light.backgroundSelected,
  },
  infoBannerText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: Colors.light.primary,
    textAlign: 'center',
  },
  warningBanner: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.warningBorder,
    backgroundColor: Colors.light.warningBg,
    gap: 10,
    alignItems: 'center',
  },
  warningBannerText: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.warningText,
    textAlign: 'center',
  },
  settingsButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: Colors.light.primary,
  },
  settingsButtonText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: Colors.light.onPrimary,
  },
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
  footerActions: {
    alignItems: 'stretch',
  },
  deleteButton: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  deleteButtonText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.rust,
    textDecorationLine: 'underline',
  },
});
