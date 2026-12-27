import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClosetButton, EmptyHangers, HookLoader, Icons, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { goBackOr } from '@/lib/navigation';

import {
  fetchTrashedGarments,
  garmentColorHex,
  garmentDisplayName,
} from '../services/closetApi';
import {
  confirmPermanentDelete,
  daysLeft,
  daysLeftText,
  deletedText,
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
  /** What is running, and on which piece. Emptying has no piece. */
  const [busy, setBusy] = useState<{ kind: 'restore' | 'delete' | 'empty'; id?: string } | null>(null);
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

  const restore = async (id: string) => {
    if (!userId || active.current) return;
    active.current = true;
    setBusy({ kind: 'restore', id });
    try {
      const restored = await restoreTrashedItem(userId, id, profile);
      if (restored) {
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
        onConfirmed: () =>
          setBusy(target === 'all' ? { kind: 'empty' } : { kind: 'delete', id: target[0] }),
      });
      if (done) await load();
    } finally {
      active.current = false;
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right', 'bottom']}>
      <TopBar title="Trash" onBack={() => goBackOr(router, '/closet')} />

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
          <>
            <Text style={styles.intro}>
              Pieces stay here for 10 days, then they’re removed for good.
            </Text>
            {items.map((garment) => {
              const name = garmentDisplayName(garment);
              const ending = garment.trashed_at ? daysLeft(garment.trashed_at, now) <= 2 : false;
              return (
                <View key={garment.id} style={styles.item}>
                  <View style={styles.itemTop}>
                    <View style={styles.photoBox}>
                      {garment.cutout_url ? (
                        <Image
                          source={{ uri: garment.cutout_url }}
                          style={styles.photo}
                          contentFit="contain"
                          accessibilityLabel={name}
                        />
                      ) : (
                        <SymbolView name={Icons.hanger} size={32} tintColor={garmentColorHex(garment)} />
                      )}
                    </View>
                    <View style={styles.words}>
                      <Text style={styles.name} numberOfLines={2}>
                        {name}
                      </Text>
                      {garment.trashed_at ? (
                        <Text style={styles.time}>{deletedText(garment.trashed_at, now)}</Text>
                      ) : null}
                    </View>
                    {garment.trashed_at ? (
                      <Text style={[styles.pill, ending && styles.pillEnding]}>
                        {daysLeftText(garment.trashed_at, now)}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.actions}>
                    <ClosetButton
                      label="Restore"
                      accessibilityLabel={`Restore ${name}`}
                      kind="line"
                      compact
                      busy={busy?.kind === 'restore' && busy.id === garment.id}
                      disabled={busy !== null}
                      onPress={() => void restore(garment.id)}
                      style={styles.action}
                    />
                    <ClosetButton
                      label="Delete now"
                      accessibilityLabel={`Delete ${name} now`}
                      kind="danger"
                      compact
                      busy={busy?.kind === 'delete' && busy.id === garment.id}
                      disabled={busy !== null}
                      onPress={() => void remove([garment.id])}
                      style={styles.action}
                    />
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      {items.length ? (
        <View style={styles.footer}>
          <ClosetButton
            label="Empty trash"
            kind="danger"
            busy={busy?.kind === 'empty'}
            disabled={busy !== null}
            onPress={() => void remove('all')}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 24, gap: 14 },
  intro: { ...Type.body, color: Closet.muted, marginBottom: 4 },
  item: {
    gap: 12,
    padding: 13,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photoBox: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: Closet.lining,
    ...Surface.light,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '86%', height: '86%' },
  words: { flex: 1, gap: 2 },
  name: { ...Type.label, color: Closet.ivory },
  time: { ...Type.small, color: Closet.muted },
  pill: {
    ...Type.tiny,
    color: Closet.muted,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: Closet.panel,
  },
  pillEnding: { color: Closet.rust, backgroundColor: Closet.rustTint },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
  footer: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 12 },
  empty: { alignItems: 'center', gap: 20, paddingTop: 48 },
  emptyText: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  error: { gap: 10 },
  errorText: { ...Type.body, color: Closet.rust },
});
