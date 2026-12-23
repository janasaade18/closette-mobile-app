import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import {
  fetchAdminAuditLog,
  fetchAdminUsers,
  type AdminIdentity,
} from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { analyticsDateWindow, type AnalyticsRange } from '@/features/brands/analyticsApi';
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
  if (name && reason) return `${name} — ${reason}`;
  if (name) return name;
  if (reason) return reason;
  return entry.target_id;
}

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

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Activity log</Text>
          <Text style={styles.subtitle}>
            Immutable database record of every admin action
          </Text>
        </View>

        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Date range</Text>
          <View style={styles.chips}>
            {RANGES.map((r) => {
              const on = range === r.id;
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  onPress={() => setRange(r.id)}
                  style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{r.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {admins.length > 0 ? (
          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Admin</Text>
            <View style={styles.chips}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAdminFilter('')}
                style={[styles.chip, adminFilter === '' && styles.chipOn]}>
                <Text style={[styles.chipText, adminFilter === '' && styles.chipTextOn]}>
                  All admins
                </Text>
              </Pressable>
              {admins.map((a) => {
                const on = adminFilter === a.id;
                return (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    onPress={() => setAdminFilter(a.id)}
                    style={[styles.chip, on && styles.chipOn]}>
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>
                      {a.display_name || a.email || a.id.slice(0, 8)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Action</Text>
          <View style={styles.chips}>
            {ACTION_FILTERS.map((a) => {
              const on = actionFilter === a.id;
              return (
                <Pressable
                  key={a.id || 'all'}
                  accessibilityRole="button"
                  onPress={() => setActionFilter(a.id)}
                  style={[styles.chip, on && styles.chipOn]}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{a.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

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
          <StatusBlock title="No matching activity" body="Admin actions will appear here automatically." />
        ) : null}

        <View style={styles.list}>
          {entries.map((entry) => {
            const admin = entry.admin_id ? adminById.get(entry.admin_id) : null;
            const adminLabel =
              admin?.display_name || admin?.email || (entry.admin_id ? entry.admin_id.slice(0, 8) : 'System');
            return (
              <Pressable
                key={entry.id}
                accessibilityRole="link"
                onPress={() => openTarget(entry)}
                style={styles.row}>
                <View style={styles.rowTop}>
                  <Text style={styles.actionText}>
                    {ACTION_LABELS[entry.action] ?? entry.action}
                  </Text>
                  <Text style={styles.timeText}>
                    {new Date(entry.created_at).toLocaleString()}
                  </Text>
                </View>
                <Text style={styles.detailText}>{detailSummary(entry)}</Text>
                <Text style={styles.actorText}>
                  By {adminLabel} · Open {entry.target_type} →
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 14 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
  filterGroup: { gap: 6 },
  filterLabel: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.primary },
  chipTextOn: { color: Colors.light.onPrimary },
  list: { gap: 8 },
  row: {
    borderRadius: 18,
    padding: 14,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  actionText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  timeText: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  detailText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary },
  actorText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.textSecondary, marginTop: 2 },
});
