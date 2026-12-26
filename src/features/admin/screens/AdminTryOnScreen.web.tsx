import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import {
  fetchAdminTryOnStatus,
  type AdminTryOnStatus,
  type AdminTryOnWorkerHealth,
  type AdminTryOnWorkerRole,
} from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { Column, Columns, DataTable, Fact, Pill, PortalCard, PortalIcons, PortalPage, portalText, Stats, type TableColumn, type Tone } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

type Look = AdminTryOnStatus['recentLooks'][number];
type Failure = AdminTryOnStatus['recentFailures'][number];

function formatWorkerLabel(worker: AdminTryOnWorkerRole | null, engine: string | null): string {
  const role = worker === 'main' ? 'Main' : worker === 'backup' ? 'Backup' : null;
  return [role, engine].filter(Boolean).join(', ') || 'Unknown';
}

const LOOK_STATUS: Record<Look['status'], { label: string; tone: Tone }> = {
  queued: { label: 'Waiting', tone: 'grey' },
  running: { label: 'Running', tone: 'brass' },
  succeeded: { label: 'Succeeded', tone: 'olive' },
  failed: { label: 'Failed', tone: 'rust' },
};

const when = (job: Look | Failure) => new Date(job.finishedAt ?? job.createdAt).toLocaleString();
const pieces = (job: Look | Failure) => `${job.totalSteps} ${job.totalSteps === 1 ? 'piece' : 'pieces'}`;

const LOOK_COLUMNS: TableColumn<Look>[] = [
  { key: 'when', title: 'When', flex: 1.4, render: when },
  { key: 'pieces', title: 'Pieces', render: pieces },
  { key: 'server', title: 'Server', flex: 1.2, render: (job) => formatWorkerLabel(job.worker, job.engine) },
  {
    key: 'status',
    title: 'Status',
    width: 110,
    render: (job) => <Pill label={LOOK_STATUS[job.status].label} tone={LOOK_STATUS[job.status].tone} />,
  },
];

const FAILURE_COLUMNS: TableColumn<Failure>[] = [
  { key: 'when', title: 'When', render: when },
  { key: 'pieces', title: 'Pieces', width: 90, render: pieces },
  { key: 'server', title: 'Server', width: 150, render: (job) => formatWorkerLabel(job.worker, job.engine) },
  {
    key: 'why',
    title: 'Why',
    flex: 2,
    render: (job) => <Text style={portalText.error}>{job.error || 'Unknown error'}</Text>,
  },
];

export default function AdminTryOnScreen() {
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
    <PortalPage
      title="Try-on monitoring"
      subtitle="See it on me server health, refreshed every 30 seconds"
      actions={
        <ClosetButton
          label="Refresh now"
          kind="quiet"
          compact
          icon={PortalIcons.refresh}
          onPress={() => void load()}
        />
      }>
      {loading ? <StatusBlock title="Loading try-on servers" /> : null}
      {!loading && error ? (
        <StatusBlock
          title="Could not reach the Closette server"
          body={error}
          actionLabel="Try again"
          onAction={() => void load()}
        />
      ) : null}

      {!loading && !error && status && mainWorker && backupWorker ? (
        <>
          <Columns>
            <Column>
              <WorkerCard name="Main server" worker={mainWorker} checkedAt={status.checkedAt} />
            </Column>
            <Column>
              <WorkerCard name="Backup server" worker={backupWorker} checkedAt={status.checkedAt} />
            </Column>
          </Columns>

          <Stats
            items={[
              { label: 'Waiting today', value: status.today.queued },
              { label: 'Running today', value: status.today.running },
              { label: 'Finished today', value: status.today.succeeded },
              { label: 'Failed today', value: status.today.failed },
              { label: 'Seconds per piece', value: status.avgSecondsPerPiece ?? 'No data' },
            ]}
          />

          <PortalCard title="Recent looks">
            {recentLooks.length === 0 ? (
              <Text style={portalText.muted}>No try-on looks yet.</Text>
            ) : (
              <DataTable
                columns={LOOK_COLUMNS}
                rows={recentLooks}
                keyOf={(job) => job.id}
                more={(job) => (job.error ? <Text style={[portalText.error, styles.reason]}>{job.error}</Text> : null)}
              />
            )}
          </PortalCard>

          <PortalCard title="Last 10 failed looks">
            {status.recentFailures.length === 0 ? (
              <Text style={portalText.good}>No try-on has failed.</Text>
            ) : (
              <DataTable columns={FAILURE_COLUMNS} rows={status.recentFailures} keyOf={(job) => job.id} />
            )}
          </PortalCard>
        </>
      ) : null}
    </PortalPage>
  );
}

function WorkerCard({
  name,
  worker,
  checkedAt,
}: {
  name: string;
  worker: AdminTryOnWorkerHealth;
  checkedAt: string;
}) {
  const configured = worker.configured !== false;
  const loadingModel = configured && worker.online && worker.modelLoaded === false;
  const state: { label: string; tone: Tone } = !configured
    ? { label: 'Not set up', tone: 'grey' }
    : loadingModel
      ? { label: 'Loading model', tone: 'brass' }
      : worker.online
        ? { label: 'Online', tone: 'olive' }
        : { label: 'Offline', tone: 'rust' };

  return (
    <PortalCard title={name} right={<Pill label={state.label} tone={state.tone} />}>
      {configured ? (
        <View>
          <Fact label="Engine" value={worker.engine ?? 'Unavailable'} />
          <Fact
            label="Model loaded"
            value={worker.modelLoaded == null ? 'Unknown' : worker.modelLoaded ? 'Yes' : 'No'}
          />
          {worker.version ? <Fact label="Version" value={worker.version} /> : null}
          <Fact label="Last checked" value={new Date(checkedAt).toLocaleTimeString()} last />
        </View>
      ) : (
        <Text style={portalText.muted}>Set TRYON_BACKUP_URL in the backend .env to turn it on.</Text>
      )}
    </PortalCard>
  );
}

const styles = StyleSheet.create({
  reason: { paddingHorizontal: 6, paddingBottom: 12 },
});
