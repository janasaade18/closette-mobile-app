import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import {
  fetchAdminTryOnStatus,
  type AdminTryOnStatus,
  type AdminTryOnWorkerHealth,
  type AdminTryOnWorkerRole,
} from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { usePortalLayout } from '@/features/portal/useLayout';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

function formatWorkerLabel(worker: AdminTryOnWorkerRole | null, engine: string | null): string {
  const roleLabel =
    worker === 'main' ? 'Main' : worker === 'backup' ? 'Backup' : null;
  if (roleLabel && engine) return `${roleLabel} · ${engine}`;
  if (roleLabel) return roleLabel;
  return engine ?? 'Unknown';
}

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

  const mainWorker: AdminTryOnWorkerHealth | null = status
    ? (status.workers?.main ?? status.server)
    : null;
  const backupWorker: AdminTryOnWorkerHealth | null = status
    ? (status.workers?.backup ?? {
        configured: false,
        online: false,
        engine: null,
        modelLoaded: null,
        version: null,
      })
    : null;
  const recentLooks = status?.recentLooks ?? [];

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

        {loading ? <StatusBlock title="Checking try-on servers" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not reach Nest server"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}

        {!loading && !error && status && mainWorker && backupWorker ? (
          <>
            <View style={[styles.workerRow, isWide ? styles.workerRowWide : styles.workerRowNarrow]}>
              <WorkerCard
                name="Main worker (GPU)"
                worker={mainWorker}
                checkedAt={status.checkedAt}
                isWide={isWide}
              />
              <WorkerCard
                name="Backup worker (Space)"
                worker={backupWorker}
                checkedAt={status.checkedAt}
                isWide={isWide}
              />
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
              <Text style={styles.panelTitle}>Recent looks</Text>
              {recentLooks.length === 0 ? (
                <Text style={styles.emptyText}>No try-on looks recorded yet.</Text>
              ) : (
                <View style={styles.failList}>
                  {recentLooks.map((job) => (
                    <View key={job.id} style={styles.failRow}>
                      <View style={styles.failTop}>
                        <Text style={styles.failTime}>
                          {new Date(job.finishedAt ?? job.createdAt).toLocaleString()}
                        </Text>
                        <View style={styles.badges}>
                          <WorkerPill worker={job.worker} engine={job.engine} />
                          <StatusPill status={job.status} />
                          <Text style={styles.failMeta}>
                            {job.totalSteps} {job.totalSteps === 1 ? 'piece' : 'pieces'}
                          </Text>
                        </View>
                      </View>
                      {job.error ? (
                        <Text style={styles.failError}>{job.error}</Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              )}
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
                          {formatWorkerLabel(job.worker, job.engine)} · {job.totalSteps}{' '}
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

function WorkerCard({
  name,
  worker,
  checkedAt,
  isWide,
}: {
  name: string;
  worker: AdminTryOnWorkerHealth;
  checkedAt: string;
  isWide: boolean;
}) {
  const configured = worker.configured !== false;
  const ready = configured && worker.online && worker.modelLoaded !== false;
  const loadingModel = configured && worker.online && worker.modelLoaded === false;

  const stateLabel = !configured
    ? 'Not configured'
    : ready
      ? 'Online'
      : loadingModel
        ? 'Loading model'
        : 'Offline';

  const cardStyle = !configured
    ? styles.cardMuted
    : ready
      ? styles.cardOnline
      : loadingModel
        ? styles.cardWarn
        : styles.cardOffline;
  const dotStyle = !configured
    ? styles.dotMuted
    : ready
      ? styles.dotOnline
      : loadingModel
        ? styles.dotWarn
        : styles.dotOffline;
  const textStyle = !configured
    ? styles.textMuted
    : ready
      ? styles.textOnline
      : loadingModel
        ? styles.textWarn
        : styles.textOffline;

  return (
    <View style={[styles.statusCard, cardStyle, isWide ? styles.workerCardWide : null]}>
      <Text style={styles.workerName}>{name}</Text>
      <View style={styles.statusHeader}>
        <View style={[styles.dot, dotStyle]} />
        <Text style={[styles.statusTitle, textStyle]}>{stateLabel}</Text>
      </View>
      {configured ? (
        <Text style={[styles.statusMeta, textStyle]}>
          Engine: {worker.engine ?? 'Unavailable'} · Model loaded:{' '}
          {worker.modelLoaded == null ? 'Unknown' : worker.modelLoaded ? 'Yes' : 'No'}
          {worker.version ? ` · Version: ${worker.version}` : ''}
        </Text>
      ) : (
        <Text style={[styles.statusMeta, styles.textMuted]}>
          Set TRYON_BACKUP_URL in the backend .env to enable.
        </Text>
      )}
      <Text style={styles.checkedAt}>
        Last checked: {new Date(checkedAt).toLocaleTimeString()}
      </Text>
    </View>
  );
}

function WorkerPill({
  worker,
  engine,
}: {
  worker: AdminTryOnWorkerRole | null;
  engine: string | null;
}) {
  const pillStyle =
    worker === 'main'
      ? styles.pillMain
      : worker === 'backup'
        ? styles.pillBackup
        : styles.pillNeutral;
  const textStyle =
    worker === 'main'
      ? styles.pillMainText
      : worker === 'backup'
        ? styles.pillBackupText
        : styles.pillNeutralText;
  return (
    <View style={[styles.pill, pillStyle]}>
      <Text style={[styles.pillText, textStyle]}>
        {formatWorkerLabel(worker, engine)}
      </Text>
    </View>
  );
}

function StatusPill({ status }: { status: 'queued' | 'running' | 'succeeded' | 'failed' }) {
  const label =
    status === 'succeeded'
      ? 'Succeeded'
      : status === 'failed'
        ? 'Failed'
        : status === 'running'
          ? 'Running'
          : 'Queued';
  const pillStyle =
    status === 'succeeded'
      ? styles.pillOk
      : status === 'failed'
        ? styles.pillFail
        : styles.pillNeutral;
  const textStyle =
    status === 'succeeded'
      ? styles.pillOkText
      : status === 'failed'
        ? styles.pillFailText
        : styles.pillNeutralText;
  return (
    <View style={[styles.pill, pillStyle]}>
      <Text style={[styles.pillText, textStyle]}>{label}</Text>
    </View>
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
  workerRow: { gap: 12 },
  workerRowWide: { flexDirection: 'row' },
  workerRowNarrow: { flexDirection: 'column' },
  workerCardWide: { flex: 1 },
  workerName: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: Colors.light.textSecondary,
  },
  statusCard: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    gap: 6,
  },
  cardOnline: { backgroundColor: '#ECFDF3', borderColor: '#ABEFC6' },
  cardWarn: { backgroundColor: '#FFFAEB', borderColor: '#FEDF89' },
  cardOffline: { backgroundColor: '#FFF5F5', borderColor: '#F3C6C6' },
  cardMuted: { backgroundColor: Colors.light.backgroundElement, borderColor: Colors.light.border },
  statusHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotOnline: { backgroundColor: '#12B76A' },
  dotWarn: { backgroundColor: '#F79009' },
  dotOffline: { backgroundColor: '#D92D20' },
  dotMuted: { backgroundColor: '#98A2B3' },
  statusTitle: { fontFamily: Typeface.display, fontSize: 24 },
  statusMeta: { fontFamily: Typeface.bodyStrong, fontSize: 14 },
  textOnline: { color: '#067647' },
  textWarn: { color: '#B54708' },
  textOffline: { color: '#B42318' },
  textMuted: { color: Colors.light.textSecondary },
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
    gap: 6,
  },
  failTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  failTime: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  failMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  failError: { fontFamily: Typeface.body, fontSize: 14, color: '#B42318' },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontFamily: Typeface.bodyStrong, fontSize: 11 },
  pillMain: { backgroundColor: '#EFF8FF' },
  pillMainText: { color: '#175CD3' },
  pillBackup: { backgroundColor: '#F4F3FF' },
  pillBackupText: { color: '#5925DC' },
  pillOk: { backgroundColor: '#ECFDF3' },
  pillOkText: { color: '#067647' },
  pillFail: { backgroundColor: '#FEF3F2' },
  pillFailText: { color: '#B42318' },
  pillNeutral: { backgroundColor: Colors.light.backgroundElement },
  pillNeutralText: { color: Colors.light.textSecondary },
});
