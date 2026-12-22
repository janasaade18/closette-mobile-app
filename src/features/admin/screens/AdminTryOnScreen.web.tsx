import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import {
  fetchAdminTryOnStatus,
  type AdminTryOnStatus,
} from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { usePortalLayout } from '@/features/portal/useLayout';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

export default function AdminTryOnScreen() {
  const { isWide } = usePortalLayout();
  const [status, setStatus] = useState<AdminTryOnStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setStatus(await fetchAdminTryOnStatus());
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Auto-refresh every 30 seconds per PORTAL-7 Part E.
  useEffect(() => {
    const id = setInterval(() => {
      void load();
    }, 30_000);
    return () => clearInterval(id);
  }, [load]);

  // Also refresh live whenever a try-on job updates in Supabase.
  useRealtimeRefresh({
    channel: 'admin-tryon-live',
    tables: ['tryon_jobs'],
    onChange: () => void load(),
  });

  const online = Boolean(status?.server.online);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Try-on monitoring</Text>
            <Text style={styles.subtitle}>
              See it on me server health · refreshes every 30 seconds
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void load()}
            style={styles.refreshBtn}>
            <Text style={styles.refreshText}>Refresh now</Text>
          </Pressable>
        </View>

        {loading ? <StatusBlock title="Checking try-on server" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not reach Nest server"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}

        {!loading && !error && status ? (
          <>
            <View style={[styles.statusCard, online ? styles.cardOnline : styles.cardOffline]}>
              <View style={styles.statusHeader}>
                <View style={[styles.dot, online ? styles.dotOnline : styles.dotOffline]} />
                <Text style={[styles.statusTitle, online ? styles.textOnline : styles.textOffline]}>
                  {online ? 'Online' : 'Offline'}
                </Text>
              </View>
              <Text style={[styles.statusMeta, online ? styles.textOnline : styles.textOffline]}>
                Engine: {status.server.engine ?? 'Unavailable'} · Model loaded:{' '}
                {status.server.modelLoaded == null
                  ? 'Unknown'
                  : status.server.modelLoaded
                    ? 'Yes'
                    : 'No'}
                {status.server.version ? ` · Version: ${status.server.version}` : ''}
              </Text>
              <Text style={styles.checkedAt}>
                Last checked: {new Date(status.checkedAt).toLocaleTimeString()}
              </Text>
            </View>

            <View style={styles.tiles}>
              <MetricTile label="Queued today" value={String(status.today.queued)} isWide={isWide} />
              <MetricTile label="Running today" value={String(status.today.running)} isWide={isWide} />
              <MetricTile label="Succeeded today" value={String(status.today.succeeded)} isWide={isWide} />
              <MetricTile label="Failed today" value={String(status.today.failed)} isWide={isWide} />
              <MetricTile
                label="Avg sec / piece"
                value={status.avgSecondsPerPiece != null ? `${status.avgSecondsPerPiece}s` : '—'}
                isWide={isWide}
              />
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Last 10 failed jobs</Text>
              {status.recentFailures.length === 0 ? (
                <Text style={styles.emptyText}>No failed try-on jobs recorded.</Text>
              ) : (
                <View style={styles.failList}>
                  {status.recentFailures.map((job) => (
                    <View key={job.id} style={styles.failRow}>
                      <View style={styles.failTop}>
                        <Text style={styles.failTime}>
                          {new Date(job.finishedAt ?? job.createdAt).toLocaleString()}
                        </Text>
                        <Text style={styles.failMeta}>
                          {job.engine ?? 'unknown'} · {job.totalSteps}{' '}
                          {job.totalSteps === 1 ? 'piece' : 'pieces'}
                        </Text>
                      </View>
                      <Text style={styles.failError}>
                        {job.error || 'Unknown error'}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function MetricTile({
  label,
  value,
  isWide,
}: {
  label: string;
  value: string;
  isWide: boolean;
}) {
  return (
    <View style={[styles.tile, isWide ? styles.tileWide : styles.tileNarrow]}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
  refreshBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  statusCard: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    gap: 6,
  },
  cardOnline: { backgroundColor: '#ECFDF3', borderColor: '#ABEFC6' },
  cardOffline: { backgroundColor: '#FFF5F5', borderColor: '#F3C6C6' },
  statusHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotOnline: { backgroundColor: '#12B76A' },
  dotOffline: { backgroundColor: '#D92D20' },
  statusTitle: { fontFamily: Typeface.display, fontSize: 24 },
  statusMeta: { fontFamily: Typeface.bodyStrong, fontSize: 14 },
  textOnline: { color: '#067647' },
  textOffline: { color: '#B42318' },
  checkedAt: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    borderRadius: 20,
    padding: 16,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 6,
  },
  tileWide: { flex: 1, minWidth: 135 },
  tileNarrow: { width: '48%' },
  tileLabel: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  tileValue: { fontFamily: Typeface.display, fontSize: 26, color: Colors.light.primary },
  panel: {
    borderRadius: 24,
    padding: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  panelTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  emptyText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  failList: { gap: 10 },
  failRow: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: Colors.light.canvas,
    gap: 4,
  },
  failTop: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  failTime: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  failMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  failError: { fontFamily: Typeface.body, fontSize: 14, color: '#B42318' },
});
