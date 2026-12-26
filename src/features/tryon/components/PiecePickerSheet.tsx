import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HookLoader, SheetHandle, SheetHeading } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { formatPrice } from '@/features/catalog/types';
import type { CatalogProduct } from '@/features/catalog/types';
import type { ClosetGarment } from '@/features/closet/types';

import { SLOT_TITLES, selectionFromGarment, selectionFromProduct } from '../slots';
import type { TryOnSelection, TryOnSlot, TryOnSource } from '../types';

type Props = {
  slot: TryOnSlot | null;
  closet: ClosetGarment[];
  catalog: CatalogProduct[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (piece: TryOnSelection) => void;
  onClose: () => void;
};

export function PiecePickerSheet({ slot, closet, catalog, loading, selectedId, onSelect, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TryOnSource>('closet');

  const closetPieces = useMemo(
    () =>
      closet
        .map(selectionFromGarment)
        .filter((piece): piece is TryOnSelection => Boolean(piece && piece.slot === slot)),
    [closet, slot],
  );
  const shopPieces = useMemo(
    () =>
      catalog
        .map(selectionFromProduct)
        .filter((piece): piece is TryOnSelection => Boolean(piece && piece.slot === slot)),
    [catalog, slot],
  );

  if (!slot) return null;
  const title = SLOT_TITLES[slot].toLowerCase();
  const items = tab === 'closet' ? closetPieces : shopPieces;

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.toolbar}>
          <SheetHandle />
          <SheetHeading title={`Choose a ${title}`} onClose={onClose} />
        </View>

        <View style={styles.tabs}>
          {(['closet', 'shop'] as const).map((value) => {
            const active = tab === value;
            const count = value === 'closet' ? closetPieces.length : shopPieces.length;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(value)}
                style={[styles.tab, active && styles.tabActive]}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {value === 'closet' ? 'My closet' : 'Shop'} ({count})
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? (
          <View style={styles.center}>
            <HookLoader onIvory />
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => `${item.source}:${item.id}`}
            numColumns={3}
            columnWrapperStyle={styles.row}
            contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + 24 }]}
            ListEmptyComponent={
              <View style={styles.center}>
                <Text style={styles.emptyTitle}>
                  {tab === 'closet' ? `No ${title}s in your closet yet` : `No ${title}s in the shop yet`}
                </Text>
                <Text style={styles.emptyText}>
                  {tab === 'closet'
                    ? 'Add one from the home screen, or pick one from the shop.'
                    : 'Brands add new pieces all the time. Check back soon.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const selected = item.id === selectedId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Choose ${item.name}`}
                  accessibilityState={{ selected }}
                  onPress={() => onSelect(item)}
                  style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
                  <View style={[styles.itemArt, selected && styles.itemSelected]}>
                    <View style={styles.light} />
                    {item.imageUrl ? (
                      <Image source={{ uri: item.imageUrl }} style={styles.itemImage} contentFit="contain" transition={120} />
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={styles.itemName}>
                    {item.name}
                  </Text>
                  {item.source === 'shop' ? (
                    <Text numberOfLines={1} style={styles.itemMeta}>
                      {[item.brandName, formatPrice(item.price)].filter(Boolean).join(', ')}
                    </Text>
                  ) : null}
                </Pressable>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: Closet.lining },
  toolbar: { paddingHorizontal: PageGutter, gap: 16, paddingBottom: 14 },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: PageGutter,
    height: 44,
    padding: 4,
    borderRadius: 22,
    backgroundColor: Closet.linen,
  },
  tab: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: Closet.ink },
  tabText: { ...Type.smallBold, color: Closet.ink },
  tabTextActive: { color: Closet.ivory },
  grid: { paddingHorizontal: PageGutter, paddingTop: 18, gap: 16 },
  row: { gap: 14 },
  item: { width: '30.6%', gap: 2 },
  itemArt: {
    height: 112,
    borderRadius: 14,
    padding: 10,
    marginBottom: 5,
    overflow: 'hidden',
    backgroundColor: Closet.paper,
    borderWidth: 1.25,
    borderColor: Closet.linen,
  },
  itemSelected: { borderWidth: 2.5, borderColor: Closet.ink },
  light: { position: 'absolute', top: 0, right: 0, left: 0, height: 22, ...Surface.light },
  pressed: { opacity: 0.8 },
  itemImage: { width: '100%', height: '100%' },
  itemName: { ...Type.tiny, color: Closet.ink },
  itemMeta: { ...Type.tiny, color: Closet.mutedInk },
  center: { paddingVertical: 48, paddingHorizontal: 24, alignItems: 'center', gap: 6 },
  emptyTitle: { ...Type.headingSmall, color: Closet.ink, textAlign: 'center' },
  emptyText: { ...Type.small, color: Closet.mutedInk, textAlign: 'center' },
});
