import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { ClosetButton, type ClosetIcon, IconButton } from '@/components/closet';
import { Closet, Shadow, Surface, Type } from '@/constants/theme';
import { catalogProductById } from '@/features/catalog/api';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';

import { saveLookToPhotos, shareLookPicture } from '../lookMedia';
import { photoSource } from '../photoSource';
import type { TryOnJob } from '../types';

const DOWNLOAD: ClosetIcon = { ios: 'square.and.arrow.down', android: 'download', web: 'download' };
const SHARE: ClosetIcon = { ios: 'square.and.arrow.up', android: 'share', web: 'share' };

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
  const shopPieces = job.pieces.filter((piece) => piece.source === 'shop');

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

  const problem = saveStatus.kind === 'error' ? saveStatus.message : actionError;

  return (
    <View style={styles.wrap}>
      <View style={styles.frame}>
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
        </View>
      </View>

      <Text style={styles.caption}>{job.pieces.map((piece) => piece.name).join(', ')}</Text>

      <View style={styles.actions}>
        <ClosetButton label="Change pieces" onPress={onChangePieces} style={styles.mainAction} />
        {job.resultUrl ? (
          <>
            <IconButton icon={DOWNLOAD} label="Save to photos" size={54} busy={saving} onPress={() => void handleSave()} />
            <IconButton icon={SHARE} label="Share this look" size={54} busy={sharing} onPress={() => void handleShare()} />
          </>
        ) : null}
      </View>

      {saveStatus.kind === 'saved' ? <Text style={styles.saved}>{saveStatus.message}</Text> : null}
      {saveStatus.kind === 'denied' ? (
        <View style={styles.warning}>
          <Text style={styles.warningText}>{saveStatus.message}</Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void Linking.openSettings()}>
            <Text style={styles.link}>Open Settings</Text>
          </Pressable>
        </View>
      ) : null}
      {problem ? (
        <View style={styles.warning}>
          <Text style={styles.warningText}>{problem}</Text>
        </View>
      ) : null}

      {shopPieces.length ? (
        <View style={styles.shop}>
          <Text accessibilityRole="header" style={styles.shopTitle}>
            Complete the look
          </Text>
          {shopPieces.map((piece) => (
            <View key={piece.id} style={styles.shopRow}>
              <View style={styles.thumb}>
                {piece.imageUrl ? (
                  <Image source={{ uri: piece.imageUrl }} style={styles.thumbImage} contentFit="contain" />
                ) : null}
              </View>
              <View style={styles.shopCopy}>
                <Text numberOfLines={1} style={styles.shopName}>
                  {piece.name}
                </Text>
                <Text numberOfLines={1} style={styles.shopMeta}>
                  {[piece.brandName, formatPrice(piece.price)].filter(Boolean).join(', ')}
                </Text>
              </View>
              {catalogProductById(piece.id) || piece.brandId ? (
                <ClosetButton
                  label="Shop"
                  kind="line"
                  compact
                  accessibilityLabel={`Shop ${piece.name}`}
                  onPress={() => {
                    const product = catalogProductById(piece.id);
                    if (product) setOpened(product);
                    else router.push({ pathname: '/brands/[brandId]', params: { brandId: piece.brandId as string } });
                  }}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <ClosetButton label="Start a new look" kind="line" onPress={onNewLook} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete look"
        disabled={deleting}
        onPress={handleDelete}
        style={styles.delete}>
        {deleting ? (
          <ActivityIndicator size="small" color={Closet.rust} />
        ) : (
          <Text style={styles.link}>Delete look</Text>
        )}
      </Pressable>

      <FeaturedProductSheet product={opened} source="try_on" onClose={() => setOpened(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  frame: { padding: 6, borderRadius: 24, ...Surface.metal, ...Shadow.large },
  stage: {
    aspectRatio: 3 / 4,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.lining,
  },
  result: { ...StyleSheet.absoluteFill },
  missing: { ...Type.body, color: Closet.mutedInk, padding: 24, textAlign: 'center' },
  caption: { ...Type.small, color: Closet.muted, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 12 },
  mainAction: { flex: 1 },
  saved: { ...Type.smallBold, color: Closet.olive, textAlign: 'center' },
  warning: {
    gap: 6,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.brass,
    backgroundColor: Closet.brassTint,
  },
  warningText: { ...Type.small, color: Closet.brassLight },
  link: { ...Type.label, color: Closet.brass },
  shop: { gap: 12 },
  shopTitle: { ...Type.heading, color: Closet.ivory },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  thumb: { width: 68, height: 68, borderRadius: 12, padding: 6, backgroundColor: Closet.lining },
  thumbImage: { width: '100%', height: '100%' },
  shopCopy: { flex: 1, gap: 1 },
  shopName: { ...Type.label, color: Closet.ivory },
  shopMeta: { ...Type.small, color: Closet.muted },
  delete: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
