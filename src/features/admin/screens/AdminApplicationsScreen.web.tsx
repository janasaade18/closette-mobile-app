import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { fetchBrandApplications, type BrandApplication } from '@/features/admin/portalApi';
import { APPLICATION_STATUS } from '@/features/admin/applicationStatus';
import { authErrorMessage } from '@/features/auth/userProfile';
import { DataTable, Pill, PortalCard, PortalPage, portalText, Segments, TwoLines, type TableColumn } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import type { BrandApplicationStatus } from '@/lib/database.types';

const STATUSES: { id: BrandApplicationStatus | 'all'; label: string }[] = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];

const COLUMNS: TableColumn<BrandApplication>[] = [
  { key: 'brand', title: 'Brand', flex: 1.2, render: (app) => <Text style={portalText.strong}>{app.brand_name}</Text> },
  {
    key: 'website',
    title: 'Website',
    render: (app) => app.website?.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') ?? 'None',
  },
  { key: 'contact', title: 'Contact', flex: 1.3, render: (app) => <TwoLines title={app.contact_name} detail={app.contact_email} /> },
  { key: 'categories', title: 'Categories', flex: 1.2, render: (app) => app.product_categories.join(', ') || 'None listed' },
  {
    key: 'date',
    title: 'Submitted',
    width: 84,
    render: (app) => new Date(app.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  },
  {
    key: 'status',
    title: 'Status',
    width: 92,
    render: (app) => <Pill label={APPLICATION_STATUS[app.status].label} tone={APPLICATION_STATUS[app.status].tone} />,
  },
];

export default function AdminApplicationsScreen() {
  const router = useRouter();
  const [status, setStatus] = useState<BrandApplicationStatus | 'all'>('pending');
  const [rows, setRows] = useState<BrandApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setRows(await fetchBrandApplications(status));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'admin-applications-live',
    tables: ['brand_applications'],
    onChange: () => void load(),
  });

  return (
    <PortalPage
      title="Partner applications"
      subtitle="Brands that applied from the partner page"
      actions={
        <Segments
          options={STATUSES}
          value={status}
          onChange={(next) => {
            if (next === status) return;
            setLoading(true);
            setStatus(next);
          }}
        />
      }>
      <PortalCard>
        {loading ? <StatusBlock title="Loading applications" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load applications"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}
        {!loading && !error && rows.length === 0 ? (
          <StatusBlock title="No applications" body="Nothing matches this status right now." />
        ) : null}
        {!loading && !error && rows.length > 0 ? (
          <DataTable
            columns={COLUMNS}
            rows={rows}
            keyOf={(app) => app.id}
            onOpen={(app) =>
              router.push({ pathname: '/admin/application/[applicationId]', params: { applicationId: app.id } })
            }
          />
        ) : null}
      </PortalCard>
    </PortalPage>
  );
}
