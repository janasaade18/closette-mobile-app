import { SymbolView } from 'expo-symbols';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useWearLabel } from '@/features/calendar/useWearStats';
import {
  garmentCategoryLabel,
  garmentColorHex,
  garmentColorLabel,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import {
  UNKNOWN_PATTERN_COPY,
  UNKNOWN_TEXTURE_COPY,
  bucketLabel,
  garmentPatternLabel,
  garmentTextureLabel,
  resolveClosetBucket,
} from '@/features/closet/utils/closetOrganize';

type Props = {
  garment: ClosetGarment | null;
  deleting: boolean;
  onClose: () => void;
  onDelete: () => void;
  /** Shown for tops, bottoms, dresses and outer layers. */
  onTryOn?: () => void;
};

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

export function ClosetGarmentSheet({
  garment,
  deleting,
  onClose,
  onDelete,
  onTryOn,
}: Props) {
  const insets = useSafeAreaInsets();
  const worn = useWearLabel(garment);
  if (!garment) return null;

  const hex = garmentColorHex(garment);
  const rawPattern = garment.pattern?.primary?.trim().toLowerCase();
  const pattern =
    rawPattern === 'unknown'
      ? UNKNOWN_PATTERN_COPY
      : garmentPatternLabel(garment);
  const rawTexture = garment.texture?.primary?.trim().toLowerCase();
  const texture =
    rawTexture === 'unknown'
      ? UNKNOWN_TEXTURE_COPY
      : garmentTextureLabel(garment);
  const confidence =
    typeof garment.confidence === 'number'
      ? `${Math.round(garment.confidence * 100)}%`
      : null;
  const added = new Date(garment.created_at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.handleRow}>
          <View style={styles.handle} />
        </View>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            style={styles.iconBtn}>
            <SymbolView
              name={{ ios: 'xmark', android: 'close', web: 'close' }}
              size={18}
              tintColor={Colors.light.primary}
            />
          </Pressable>
          <Text style={styles.toolbarTitle}>Piece</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete piece"
            onPress={onDelete}
            disabled={deleting}
            style={[styles.iconBtn, styles.deleteBtn]}>
            {deleting ? (
              <ActivityIndicator color={Colors.light.onPrimary} size="small" />
            ) : (
              <SymbolView
                name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                size={18}
                tintColor={Colors.light.onPrimary}
              />
            )}
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 28 },
          ]}>
          <View style={styles.hero}>
            {garment.cutout_url ? (
              <Image
                source={{ uri: garment.cutout_url }}
                style={styles.heroImage}
                resizeMode="contain"
              />
            ) : (
              <View style={[styles.heroFallback, { backgroundColor: hex }]} />
            )}
          </View>

          <Text style={styles.title}>{garmentDisplayName(garment)}</Text>
          <Text style={styles.subtitle}>
            {garmentColorLabel(garment)} ·{' '}
            {bucketLabel(resolveClosetBucket(garment))}
          </Text>

          <View style={styles.chipRow}>
            <View style={[styles.chip, styles.colorChip]}>
              <View style={[styles.colorDot, { backgroundColor: hex }]} />
              <Text style={styles.chipText}>{garmentColorLabel(garment)}</Text>
            </View>
            {pattern ? (
              <View style={styles.chip}>
                <Text style={styles.chipText}>{pattern}</Text>
              </View>
            ) : null}
            {texture ? (
              <View style={styles.chip}>
                <Text style={styles.chipText}>{texture}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.panel}>
            <MetaRow label="Category" value={garmentCategoryLabel(garment)} />
            <MetaRow
              label="Type"
              value={garmentDisplayName(garment)}
            />
            {confidence ? (
              <MetaRow label="AI confidence" value={confidence} />
            ) : null}
            {worn ? <MetaRow label="Worn" value={worn} /> : null}
            <MetaRow label="Added" value={added} />
          </View>

          {onTryOn ? (
            <Pressable accessibilityRole="button" onPress={onTryOn} style={styles.tryOnButton}>
              <SymbolView
                name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }}
                size={16}
                tintColor={Colors.light.onPrimary}
              />
              <Text style={styles.tryOnText}>See it on me</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  colorChip: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  colorDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  tryOnButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 15,
    borderRadius: 26,
    backgroundColor: Colors.light.primary,
  },
  tryOnText: { fontFamily: Typeface.bodyStrong, fontSize: 16, color: Colors.light.onPrimary },
  sheet: {
    flex: 1,
    backgroundColor: Colors.light.canvas,
  },
  handleRow: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  handle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.light.border,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PageGutter,
    marginBottom: 8,
  },
  toolbarTitle: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 15,
    color: Colors.light.textSecondary,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  deleteBtn: {
    backgroundColor: Colors.light.rust,
    borderColor: Colors.light.rust,
  },
  content: {
    paddingHorizontal: PageGutter,
  },
  hero: {
    width: '100%',
    aspectRatio: 0.9,
    borderRadius: 28,
    backgroundColor: Colors.light.softBlue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    overflow: 'hidden',
  },
  heroImage: {
    width: '78%',
    height: '78%',
  },
  heroFallback: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  title: {
    fontFamily: Typeface.display,
    fontSize: 32,
    color: Colors.light.primary,
    marginBottom: 4,
  },
  subtitle: {
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.textSecondary,
    marginBottom: 16,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.light.backgroundSelected,
  },
  chipText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: Colors.light.primary,
  },
  panel: {
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 0,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.light.border,
  },
  metaLabel: {
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.textSecondary,
  },
  metaValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.primary,
  },
});
