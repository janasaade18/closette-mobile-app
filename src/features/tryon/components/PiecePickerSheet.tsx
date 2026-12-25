import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { formatPrice } from '@/features/catalog/types';
import type { CatalogProduct } from '@/features/catalog/types';
import type { ClosetGarment } from '@/features/closet/types';

import {
  SLOT_TITLES,
  extraFromGarment,
  extraFromProduct,
  selectionFromGarment,
  selectionFromProduct,
} from '../slots';
import type {
  TryOnExtra,
  TryOnExtraKind,
  TryOnSelection,
  TryOnSlot,
  TryOnSource,
} from '../types';

const KIND_TITLES: { kind: TryOnExtraKind; title: string; one: string; many: string }[] = [
  { kind: 'shoes', title: 'Shoes', one: 'shoes', many: 'shoes' },
  { kind: 'bag', title: 'Bags', one: 'a bag', many: 'bags' },
  { kind: 'accessory', title: 'Accessories', one: 'an accessory', many: 'accessories' },
];

type Props = {
  /** "extras" picks shoes, a bag or an accessory. */
  slot: TryOnSlot | 'extras' | null;
  closet: ClosetGarment[];
  catalog: CatalogProduct[];
  loading: boolean;
  selectedIds: readonly string[];
  onSelect: (piece: TryOnSelection) => void;
  onSelectExtra: (extra: TryOnExtra) => void;
  onClose: () => void;
};

export function PiecePickerSheet({ slot, closet, catalog, loading, selectedIds, onSelect, onSelectExtra, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TryOnSource>('closet');
  const [kind, setKind] = useState<TryOnExtraKind>('shoes');

  const closetPieces = useMemo(
    (): (TryOnSelection | TryOnExtra)[] =>
      slot === 'extras'
        ? closet
            .map(extraFromGarment)
            .filter((piece): piece is TryOnExtra => piece?.kind === kind)
        : closet
            .map(selectionFromGarment)
            .filter((piece): piece is TryOnSelection => Boolean(piece && piece.slot === slot)),
    [closet, slot, kind],
  );
  const shopPieces = useMemo(
    (): (TryOnSelection | TryOnExtra)[] =>
      slot === 'extras'
        ? catalog
            .map(extraFromProduct)
            .filter((piece): piece is TryOnExtra => piece?.kind === kind)
        : catalog
            .map(selectionFromProduct)
            .filter((piece): piece is TryOnSelection => Boolean(piece && piece.slot === slot)),
    [catalog, slot, kind],
  );

  if (!slot) return null;
  const words =
    slot === 'extras'
      ? KIND_TITLES.find((item) => item.kind === kind)!
      : { one: `a ${SLOT_TITLES[slot].toLowerCase()}`, many: `${SLOT_TITLES[slot].toLowerCase()}s` };
  const items = tab === 'closet' ? closetPieces : shopPieces;

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.toolbar}>
          <Text style={styles.title}>Choose {words.one}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
            <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} tintColor={Colors.light.primary} />
          </Pressable>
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
                  {value === 'closet' ? 'My closet' : 'Shop'} · {count}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {slot === 'extras' ? (
          <View style={styles.kinds}>
            {KIND_TITLES.map((item) => {
              const active = item.kind === kind;
              return (
                <Pressable
                  key={item.kind}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setKind(item.kind)}
                  style={[styles.kind, active && styles.kindActive]}>
                  <Text style={[styles.kindText, active && styles.kindTextActive]}>{item.title}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={Colors.light.primary} />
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
                  {tab === 'closet' ? `No ${words.many} in your closet yet` : `No ${words.many} in the shop yet`}
                </Text>
                <Text style={styles.emptyText}>
                  {tab === 'closet'
                    ? 'Add one from the home screen, or pick one from the shop.'
                    : 'Brands add new pieces all the time. Check back soon.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const selected = selectedIds.includes(item.id);
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Choose ${item.name}`}
                  accessibilityState={{ selected }}
                  onPress={() => ('slot' in item ? onSelect(item) : onSelectExtra(item))}
                  style={({ pressed }) => [styles.item, selected && styles.itemSelected, pressed && styles.pressed]}>
                  <View style={styles.itemArt}>
                    {item.imageUrl ? (
                      <Image source={{ uri: item.imageUrl }} style={styles.itemImage} contentFit="contain" transition={120} />
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={styles.itemName}>
                    {item.name}
                  </Text>
                  {item.source === 'shop' ? (
                    <Text numberOfLines={1} style={styles.itemMeta}>
                      {[item.brandName, formatPrice(item.price)].filter(Boolean).join(' · ')}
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
  sheet: { flex: 1, backgroundColor: Colors.light.canvas },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PageGutter,
    paddingVertical: 12,
  },
  title: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: PageGutter,
    padding: 4,
    borderRadius: 14,
    backgroundColor: Colors.light.softBlue,
    gap: 4,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: Colors.light.backgroundElement },
  tabText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  tabTextActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  kinds: { flexDirection: 'row', gap: 8, paddingHorizontal: PageGutter, paddingTop: 12 },
  kind: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: Colors.light.backgroundElement,
  },
  kindActive: { backgroundColor: Colors.light.primary },
  kindText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  kindTextActive: { color: Colors.light.onPrimary },
  grid: { paddingHorizontal: PageGutter, paddingTop: 16, gap: 12 },
  row: { gap: 12 },
  item: {
    flex: 1 / 3,
    padding: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: Colors.light.backgroundElement,
    gap: 4,
  },
  itemSelected: { borderColor: Colors.light.primary },
  pressed: { opacity: 0.8 },
  itemArt: {
    aspectRatio: 3 / 4,
    borderRadius: 10,
    backgroundColor: Colors.light.canvas,
    overflow: 'hidden',
  },
  itemImage: { width: '100%', height: '100%' },
  itemName: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.text },
  itemMeta: { fontFamily: Typeface.body, fontSize: 11, color: Colors.light.textSecondary },
  center: { paddingVertical: 48, paddingHorizontal: 24, alignItems: 'center', gap: 6 },
  emptyTitle: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary, textAlign: 'center' },
  emptyText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary, textAlign: 'center' },
});
