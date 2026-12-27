import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClosetButton, EmptyHangers, HookLoader, Icons, LitBox, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { OutfitSheet, SheetButton } from '@/features/calendar/components/SheetKit';
import { goBackOr } from '@/lib/navigation';

import {
  fetchTrashedGarments,
  garmentColorHex,
  garmentDisplayName,
} from '../services/closetApi';
import {
  confirmPermanentDelete,
  daysLeftText,
  restoreTrashedItem,
  trashErrorMessage,
} from '../trash';
import type { ClosetGarment } from '../types';

export default function TrashScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<ClosetGarment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ClosetGarment | null>(null);
  const [busy, setBusy] = useState<'restore' | 'delete' | 'empty' | null>(null);
  const [now, setNow] = useState(() => new Date());
  const active = useRef(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!userId) return;
    latest.current += 1;
    const request = latest.current;
    try {
      const rows = await fetchTrashedGarments(userId);
      if (request !== latest.current) return;
      setItems(rows);
      setNow(new Date());
      setError(null);
    } catch (err) {
      if (request !== latest.current) return;
      setError(trashErrorMessage(err));
    } finally {
      if (request === latest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const restore = async () => {
    if (!userId || !selected || active.current) return;
    active.current = true;
    setBusy('restore');
    const id = selected.id;
    try {
      const restored = await restoreTrashedItem(userId, id, profile);
      if (restored) {
        setSelected(null);
        setItems((current) => current.filter((item) => item.id !== id));
        await load();
      }
    } finally {
      active.current = false;
      setBusy(null);
    }
  };

  const remove = async (target: string[] | 'all') => {
    if (!userId || active.current) return;
    active.current = true;
    try {
      const done = await confirmPermanentDelete(userId, target, {
        profile,
        onConfirmed: () => setBusy(target === 'all' ? 'empty' : 'delete'),
        onDeleted: () => setSelected(null),
      });
      if (done) await load();
    } finally {
      active.current = false;
      setBusy(null);
    }
  };

  const timeLeft = (garment: ClosetGarment) =>
    garment.trashed_at ? daysLeftText(garment.trashed_at, now) : '';

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right', 'bottom']}>
      <TopBar
        title="Trash"
        onBack={() => goBackOr(router, '/closet')}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Empty Trash"
            accessibilityState={{ disabled: items.length === 0 || busy !== null }}
            disabled={items.length === 0 || busy !== null}
            onPress={() => void remove('all')}
            hitSlop={8}
            style={styles.emptyButton}>
            <Text
              style={[
                styles.emptyButtonText,
                (items.length === 0 || busy !== null) && styles.disabled,
              ]}>
              Empty Trash
            </Text>
          </Pressable>
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={Closet.brass}
          />
        }>
        {error ? (
          <View style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
            <ClosetButton
              label="Try again"
              kind="line"
              compact
              onPress={() => {
                if (!items.length) setLoading(true);
                void load();
              }}
            />
          </View>
        ) : null}

        {loading ? (
          <HookLoader body="Loading Trash…" />
        ) : items.length === 0 ? (
          error ? null : (
            <View style={styles.empty}>
              <EmptyHangers count={3} lit={1} onNavy />
              <Text style={styles.emptyText}>Trash is empty. Deleted items stay here for 10 days.</Text>
            </View>
          )
        ) : (
          items.map((garment) => {
            const name = garmentDisplayName(garment);
            const left = timeLeft(garment);
            return (
              <Pressable
                key={garment.id}
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${left}`}
                disabled={busy !== null}
                onPress={() => {
                  setNow(new Date());
                  setSelected(garment);
                }}
                style={({ pressed }) => [styles.item, pressed && styles.disabled]}>
                <View style={styles.photoBox}>
                  {garment.cutout_url ? (
                    <Image
                      source={{ uri: garment.cutout_url }}
                      style={styles.photo}
                      contentFit="contain"
                      accessibilityLabel={name}
                    />
                  ) : (
                    <SymbolView name={Icons.hanger} size={36} tintColor={garmentColorHex(garment)} />
                  )}
                </View>
                <View style={styles.words}>
                  <Text style={styles.name}>{name}</Text>
                  <Text style={[styles.time, left === 'Deleted today' && styles.urgent]}>{left}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {selected ? (
        <OutfitSheet
          title={garmentDisplayName(selected)}
          subtitle={timeLeft(selected)}
          onClose={() => {
            if (!busy) setSelected(null);
          }}>
          <LitBox shelf>
            <View style={styles.hero}>
              {selected.cutout_url ? (
                <Image
                  source={{ uri: selected.cutout_url }}
                  style={styles.heroImage}
                  contentFit="contain"
                />
              ) : (
                <SymbolView name={Icons.hanger} size={96} tintColor={garmentColorHex(selected)} />
              )}
            </View>
          </LitBox>
          <SheetButton
            label="Restore"
            kind="primary"
            busy={busy === 'restore'}
            disabled={busy !== null}
            onPress={() => void restore()}
          />
          <SheetButton
            label="Delete permanently"
            kind="danger"
            busy={busy === 'delete'}
            disabled={busy !== null}
            onPress={() => void remove([selected.id])}
          />
        </OutfitSheet>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 40, gap: 12 },
  emptyButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 4 },
  emptyButtonText: { ...Type.smallBold, color: Closet.brass },
  disabled: { opacity: 0.5 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  photoBox: {
    width: 76,
    height: 84,
    borderRadius: 12,
    backgroundColor: Closet.ivory,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '86%', height: '86%' },
  words: { flex: 1, gap: 4 },
  name: { ...Type.label, color: Closet.ivory },
  time: { ...Type.small, color: Closet.muted },
  urgent: { color: Closet.rust },
  empty: { alignItems: 'center', gap: 20, paddingTop: 48 },
  emptyText: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  error: { gap: 10 },
  errorText: { ...Type.body, color: Closet.rust },
  hero: { height: 280, alignItems: 'center', justifyContent: 'center', padding: 16 },
  heroImage: { width: '78%', height: '100%' },
});
