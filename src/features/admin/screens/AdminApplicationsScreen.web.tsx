import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { fetchBrandApplications, type BrandApplication } from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import type { BrandApplicationStatus } from '@/lib/database.types';

const STATUSES: { id: BrandApplicationStatus | 'all'; label: string }[] = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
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
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Partner applications</Text>
          <Text style={styles.subtitle}>Review brands applying via /partner</Text>
        </View>

        <View style={styles.filters}>
          {STATUSES.map((item) => {
            const on = status === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setLoading(true);
                  setStatus(item.id);
                }}
                style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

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

        <View style={styles.list}>
          {rows.map((app) => (
            <Pressable
              key={app.id}
              accessibilityRole="link"
              onPress={() =>
                router.push({
                  pathname: '/admin/application/[applicationId]',
                  params: { applicationId: app.id },
                })
              }
              style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.brandName}>{app.brand_name}</Text>
                <View
                  style={[
                    styles.statusPill,
                    app.status === 'approved'
                      ? styles.pillApproved
                      : app.status === 'rejected'
                        ? styles.pillRejected
                        : styles.pillPending,
                  ]}>
                  <Text style={styles.statusText}>{app.status}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {app.contact_name} · {app.contact_email}
              </Text>
              {app.product_categories.length ? (
                <Text style={styles.meta}>{app.product_categories.join(', ')}</Text>
              ) : null}
              <Text style={styles.date}>{new Date(app.created_at).toLocaleString()}</Text>
            </Pressable>
          ))}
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
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  chipTextOn: { color: Colors.light.onPrimary },
  list: { gap: 10 },
  card: {
    borderRadius: 22,
    padding: 16,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 5,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brandName: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  statusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  pillPending: { backgroundColor: '#FEF0C7' },
  pillApproved: { backgroundColor: '#DCFAE6' },
  pillRejected: { backgroundColor: '#FEE4E2' },
  statusText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
    textTransform: 'capitalize',
    color: Colors.light.primary,
  },
  meta: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  date: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary, marginTop: 2 },
});
