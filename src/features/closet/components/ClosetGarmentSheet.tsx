import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip, ClosetButton, IconButton, Icons, LitBox, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useWearLabel } from '@/features/calendar/useWearStats';
import { DEFAULT_FIT, FITS, fitLabel, hasFit, type GarmentFit } from '@/features/closet/fit';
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
  garmentPatternLabel,
  garmentTextureLabel,
} from '@/features/closet/utils/closetOrganize';

const FIX_ICON = { ios: 'paintbrush.pointed', android: 'brush', web: 'brush' } as const;

type Props = {
  garment: ClosetGarment | null;
  deleting: boolean;
  onClose: () => void;
  onDelete: () => void;
  /** Shown for tops, bottoms, dresses and outer layers. */
  onTryOn?: () => void;
  onFixCutout?: () => void;
  /** Left out where the piece can only be looked at. */
  onChangeFit?: (fit: GarmentFit) => void;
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
  onFixCutout,
  onChangeFit,
}: Props) {
  const insets = useSafeAreaInsets();
  const worn = useWearLabel(garment);
  if (!garment) return null;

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
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: Platform.OS === 'ios' ? 8 : insets.top }]}>
        <TopBar
          title={garmentDisplayName(garment)}
          close
          onBack={onClose}
          right={
            <IconButton
              icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
              label="Delete piece"
              busy={deleting}
              onPress={onDelete}
            />
          }
        />

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <LitBox rail shelf>
            <View style={styles.hero}>
              {garment.cutout_url ? (
                <Image source={{ uri: garment.cutout_url }} style={styles.heroImage} contentFit="contain" />
              ) : (
                <SymbolView name={Icons.hanger} size={96} tintColor={garmentColorHex(garment)} />
              )}
            </View>
          </LitBox>

          {onFixCutout && garment.cutout_url ? (
            <ClosetButton label="Fix cutout" kind="line" compact icon={FIX_ICON} onPress={onFixCutout} />
          ) : null}

          {onChangeFit && hasFit(garment.category) ? (
            <View style={styles.fit}>
              <Text style={styles.metaLabel}>Fit</Text>
              <View style={styles.fits}>
                {FITS.map((option) => (
                  <Chip
                    key={option}
                    label={fitLabel(option)}
                    on={(garment.fit ?? DEFAULT_FIT) === option}
                    onPress={() => onChangeFit(option)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.panel}>
            <MetaRow label="Category" value={garmentCategoryLabel(garment)} />
            <MetaRow label="Type" value={garmentDisplayName(garment)} />
            <MetaRow label="Color" value={garmentColorLabel(garment)} />
            {pattern ? <MetaRow label="Pattern" value={pattern} /> : null}
            {texture ? <MetaRow label="Texture" value={texture} /> : null}
            {worn ? <MetaRow label="Worn" value={worn} /> : null}
            <MetaRow label="Added" value={added} />
            {confidence ? <MetaRow label="AI confidence" value={confidence} /> : null}
          </View>
        </ScrollView>

        {onTryOn ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
            <ClosetButton label="See it on me" onPress={onTryOn} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 6, paddingBottom: 28, gap: 20 },
  hero: { height: 340, alignItems: 'center', justifyContent: 'center', paddingTop: 50, paddingBottom: 10 },
  heroImage: { width: '78%', height: '100%' },
  panel: {
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  metaRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  fit: { gap: 10 },
  fits: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaLabel: { ...Type.body, color: Closet.muted },
  metaValue: { flexShrink: 1, ...Type.label, color: Closet.ivory, textAlign: 'right' },
  footer: { paddingHorizontal: PageGutter, paddingTop: 10 },
});
