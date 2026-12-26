import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Icons, type ClosetIcon } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { Closet } from '@/constants/theme';
import { SymbolView } from 'expo-symbols';

import {
  fetchAdminAuditLog,
  fetchAdminUsers,
  type AdminIdentity,
} from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { analyticsDateWindow, type AnalyticsRange } from '@/features/brands/analyticsApi';
import { DataTable, PortalCard, PortalPage, Select, TwoLines, type TableColumn } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import type { AdminAuditLogRow } from '@/lib/database.types';

const ACTION_LABELS: Record<string, string> = {
  brand_created: 'Created brand',
  brand_password_reset: 'Reset brand password',
  brand_activated: 'Turned brand on',
  brand_deactivated: 'Turned brand off',
  application_approved: 'Approved application',
  application_rejected: 'Rejected application',
  product_hidden: 'Hid product',
  product_unhidden: 'Unhid product',
  product_photo_approved: 'Approved product photo',
  product_photo_rejected: 'Rejected product photo',
  product_unfeatured: 'Unfeatured product',
  user_deactivated: 'Deactivated user',
  user_activated: 'Reactivated user',
  user_deleted: 'Deleted user',
  user_password_reset: 'Reset user password',
  payout_recorded: 'Recorded payout',
  payouts_paused: 'Paused payouts',
  payouts_resumed: 'Resumed payouts',
  commission_changed: 'Changed commission',
  order_refunded: 'Refunded order',
  problem_released: 'Closed order problem',
};

const ACTION_FILTERS = [
  { id: '', label: 'All actions' },
  { id: 'brand_created', label: 'Brand created' },
  { id: 'brand_password_reset', label: 'Brand password reset' },
  { id: 'brand_deactivated', label: 'Brand off' },
  { id: 'brand_activated', label: 'Brand on' },
  { id: 'application_approved', label: 'App approved' },
  { id: 'application_rejected', label: 'App rejected' },
  { id: 'product_hidden', label: 'Product hidden' },
  { id: 'product_unhidden', label: 'Product unhidden' },
  { id: 'product_photo_approved', label: 'Photo approved' },
  { id: 'product_photo_rejected', label: 'Photo rejected' },
  { id: 'product_unfeatured', label: 'Product unfeatured' },
  { id: 'user_deactivated', label: 'User deactivated' },
  { id: 'user_deleted', label: 'User deleted' },
  { id: 'payout_recorded', label: 'Payout recorded' },
  { id: 'commission_changed', label: 'Commission changed' },
  { id: 'order_refunded', label: 'Order refunded' },
];

const RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

function detailSummary(entry: AdminAuditLogRow): string {
  const d = entry.details ?? {};
  const name =
    typeof d.name === 'string'
      ? d.name
      : typeof d.brand_name === 'string'
        ? d.brand_name
        : typeof d.display_name === 'string'
          ? d.display_name
          : typeof d.email === 'string'
            ? d.email
            : '';
  const reason =
    typeof d.reason === 'string'
      ? d.reason
      : typeof d.reject_reason === 'string'
        ? d.reject_reason
        : typeof d.from === 'number' && typeof d.to === 'number'
          ? `${d.from}% to ${d.to}%`
          : typeof d.amount === 'number'
            ? `$${d.amount.toFixed(2)}`
            : '';
  if (name && reason) return `${name}, ${reason}`;
  if (name) return name;
  if (reason) return reason;
  return entry.target_id;
}

const TARGET_ICONS: Record<AdminAuditLogRow['target_type'], ClosetIcon> = {
  brand: { ios: 'storefront', android: 'storefront', web: 'storefront' },
  product: Icons.hanger,
  user: { ios: 'person', android: 'person', web: 'person' },
  application: { ios: 'person.crop.rectangle', android: 'assignment_ind', web: 'assignment_ind' },
  order: { ios: 'shippingbox', android: 'package_2', web: 'package_2' },
};

export default function AdminActivityScreen() {
  const router = useRouter();
  const [entries, setEntries] = useState<AdminAuditLogRow[]>([]);
  const [admins, setAdmins] = useState<AdminIdentity[]>([]);
  const [adminFilter, setAdminFilter] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('');
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const win = analyticsDateWindow(range);
      const [logRows, adminRows] = await Promise.all([
        fetchAdminAuditLog({
          adminId: adminFilter || null,
          action: actionFilter || null,
          from: win.from,
          to: win.to,
        }),
        fetchAdminUsers(),
      ]);
      setEntries(logRows);
      setAdmins(adminRows);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [adminFilter, actionFilter, range]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'admin-activity-live',
    tables: ['admin_audit_log'],
    onChange: () => void load(),
  });

  const adminById = useMemo(() => {
    const map = new Map<string, AdminIdentity>();
    for (const a of admins) map.set(a.id, a);
    return map;
  }, [admins]);

  const openTarget = (entry: AdminAuditLogRow) => {
    if (entry.target_type === 'order') {
      router.navigate('/admin/orders');
    } else if (entry.target_type === 'brand') {
      router.push({ pathname: '/admin/brand/[brandId]', params: { brandId: entry.target_id } });
    } else if (entry.target_type === 'user') {
      router.push({ pathname: '/admin/user/[userId]', params: { userId: entry.target_id } });
    } else if (entry.target_type === 'application') {
      router.push({
        pathname: '/admin/application/[applicationId]',
        params: { applicationId: entry.target_id },
      });
    } else if (entry.target_type === 'product') {
      const q = typeof entry.details?.name === 'string' ? entry.details.name : '';
      router.push({ pathname: '/admin/products', params: q ? { q } : undefined });
    }
  };

  const columns: TableColumn<AdminAuditLogRow>[] = [
    {
      key: 'action',
      title: 'Action',
      flex: 1.6,
      render: (entry) => (
        <TwoLines
          title={ACTION_LABELS[entry.action] ?? entry.action}
          before={
            <View style={styles.icon}>
              <SymbolView name={TARGET_ICONS[entry.target_type] ?? Icons.check} size={18} tintColor={Closet.ink} />
            </View>
          }
        />
      ),
    },
    { key: 'on', title: 'On', flex: 1.4, render: detailSummary },
    {
      key: 'by',
      title: 'By',
      width: 130,
      render: (entry) => {
        const admin = entry.admin_id ? adminById.get(entry.admin_id) : null;
        return admin?.display_name || admin?.email || (entry.admin_id ? entry.admin_id.slice(0, 8) : 'System');
      },
    },
    { key: 'when', title: 'When', width: 180, render: (entry) => new Date(entry.created_at).toLocaleString() },
  ];

  return (
    <PortalPage
      title="Activity log"
      subtitle="Every admin action, kept for good"
      actions={
        <>
          <Select label="Date range" options={RANGES} value={range} onChange={setRange} />
          <Select
            label="Admin"
            options={[
              { id: '', label: 'All admins' },
              ...admins.map((admin) => ({
                id: admin.id,
                label: admin.display_name || admin.email || admin.id.slice(0, 8),
              })),
            ]}
            value={adminFilter}
            onChange={setAdminFilter}
          />
          <Select label="Action" options={ACTION_FILTERS} value={actionFilter} onChange={setActionFilter} />
        </>
      }>
      <PortalCard>
        {loading ? <StatusBlock title="Loading activity log" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load activity log"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}
        {!loading && !error && entries.length === 0 ? (
          <StatusBlock title="No matching activity" body="Admin actions appear here on their own." />
        ) : null}
        {!loading && !error && entries.length > 0 ? (
          <DataTable columns={columns} rows={entries} keyOf={(entry) => entry.id} onOpen={openTarget} />
        ) : null}
      </PortalCard>
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.linen,
  },
});
