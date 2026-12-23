import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { PrimaryButton, StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { goBackOr } from '@/lib/navigation';
import {
  approveBrandApplication,
  fetchBrandApplication,
  rejectBrandApplication,
  type BrandApplication,
} from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { notify } from '@/features/portal/dialog';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

export default function AdminApplicationDetailScreen() {
  const router = useRouter();
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  const [app, setApp] = useState<BrandApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [approvedCreds, setApprovedCreds] = useState<{
    email: string;
    password: string;
    brandId: string;
  } | null>(null);

  const load = useCallback(async () => {
    if (!applicationId) return;
    try {
      setError(null);
      setApp(await fetchBrandApplication(applicationId));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: `admin-app-detail-${applicationId ?? 'none'}`,
    tables: ['brand_applications'],
    onChange: () => void load(),
    enabled: Boolean(applicationId),
  });

  const handleApprove = async () => {
    if (!app || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = await approveBrandApplication(app);
      setApp(result.application);
      setApprovedCreds({
        email: result.ownerEmail,
        password: result.tempPassword,
        brandId: result.brand.id,
      });
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!app || busy) return;
    if (!rejectReason.trim()) {
      setActionError('Enter a reason before rejecting this application.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const updated = await rejectBrandApplication(app.id, rejectReason);
      setApp(updated);
      setRejectReason('');
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copyCredentials = async () => {
    if (!approvedCreds) return;
    const text = `Closette Partner Portal\nEmail: ${approvedCreds.email}\nTemporary password: ${approvedCreds.password}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      notify('Copied', 'Login details copied to clipboard.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => goBackOr(router, '/admin/applications')}
          style={styles.back}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
            tintColor={Colors.light.primary}
            size={20}
          />
          <Text style={styles.backText}>Applications</Text>
        </Pressable>

        {loading ? <StatusBlock title="Loading application" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load application"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}
        {!loading && !error && !app ? (
          <StatusBlock title="Application not found" />
        ) : null}

        {app ? (
          <View style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.title}>{app.brand_name}</Text>
              <View style={styles.pill}>
                <Text style={styles.pillText}>{app.status}</Text>
              </View>
            </View>

            <DetailRow label="Contact" value={`${app.contact_name} (${app.contact_email})`} />
            {app.website ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(app.website!)}>
                <DetailRow label="Website" value={app.website} isLink />
              </Pressable>
            ) : null}
            <DetailRow
              label="Categories"
              value={app.product_categories.length ? app.product_categories.join(', ') : 'None listed'}
            />
            {app.message ? <DetailRow label="Message" value={app.message} /> : null}
            <DetailRow label="Submitted" value={new Date(app.created_at).toLocaleString()} />

            {app.status === 'rejected' && app.reject_reason ? (
              <View style={styles.rejectBox}>
                <Text style={styles.rejectBoxTitle}>Rejection reason</Text>
                <Text style={styles.rejectBoxBody}>{app.reject_reason}</Text>
              </View>
            ) : null}

            {approvedCreds ? (
              <View style={styles.credsBox}>
                <Text style={styles.credsTitle}>Brand account created</Text>
                <Text style={styles.credsBody}>
                  Share these login details with the applicant. They will be required to change their password on first sign-in.
                </Text>
                <Text style={styles.credsLine}>Email: {approvedCreds.email}</Text>
                <Text style={styles.credsLine}>Temporary password: {approvedCreds.password}</Text>
                <View style={styles.credsActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void copyCredentials()}
                    style={styles.smallPrimary}>
                    <Text style={styles.smallPrimaryText}>Copy details</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({
                        pathname: '/admin/brand/[brandId]',
                        params: { brandId: approvedCreds.brandId },
                      })
                    }
                    style={styles.smallGhost}>
                    <Text style={styles.smallGhostText}>Open brand</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {actionError ? <Text style={styles.error}>{actionError}</Text> : null}

            {app.status === 'pending' ? (
              <View style={styles.actionsSection}>
                <PrimaryButton
                  label={busy ? 'Working…' : 'Approve & create brand account'}
                  disabled={busy}
                  onPress={() => void handleApprove()}
                />

                <View style={styles.rejectForm}>
                  <Text style={styles.rejectLabel}>Or reject with a reason</Text>
                  <TextInput
                    value={rejectReason}
                    onChangeText={(v) => {
                      setRejectReason(v);
                      setActionError(null);
                    }}
                    placeholder="Explain why the application wasn't approved"
                    placeholderTextColor={Colors.light.textSecondary}
                    multiline
                    style={styles.textarea}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void handleReject()}
                    style={[styles.rejectButton, busy && styles.disabled]}>
                    <Text style={styles.rejectButtonText}>Reject application</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function DetailRow({ label, value, isLink = false }: { label: string; value: string; isLink?: boolean }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, isLink && styles.link]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, maxWidth: 680, width: '100%', alignSelf: 'center', gap: 14 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  card: {
    borderRadius: 24,
    padding: 24,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 14,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: Typeface.display, fontSize: 28, color: Colors.light.primary },
  pill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: Colors.light.canvas },
  pillText: { fontFamily: Typeface.bodyStrong, fontSize: 12, textTransform: 'capitalize', color: Colors.light.primary },
  detailRow: { gap: 2 },
  detailLabel: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.textSecondary },
  detailValue: { fontFamily: Typeface.body, fontSize: 15, lineHeight: 22, color: Colors.light.primary },
  link: { textDecorationLine: 'underline' },
  rejectBox: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#F3C6C6',
    gap: 4,
  },
  rejectBoxTitle: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  rejectBoxBody: { fontFamily: Typeface.body, fontSize: 14, color: '#7A271A' },
  credsBox: {
    borderRadius: 18,
    padding: 16,
    backgroundColor: '#ECFDF3',
    borderWidth: 1,
    borderColor: '#ABEFC6',
    gap: 6,
  },
  credsTitle: { fontFamily: Typeface.display, fontSize: 18, color: '#067647' },
  credsBody: { fontFamily: Typeface.body, fontSize: 13, color: '#067647' },
  credsLine: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  credsActions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  smallPrimary: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimaryText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.onPrimary },
  smallGhost: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallGhostText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  error: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  actionsSection: { gap: 18, marginTop: 6 },
  rejectForm: {
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingTop: 16,
    gap: 10,
  },
  rejectLabel: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  textarea: {
    minHeight: 84,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    padding: 12,
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.primary,
    textAlignVertical: 'top',
  },
  rejectButton: {
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F3C6C6',
    backgroundColor: '#FFF5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  disabled: { opacity: 0.45 },
});
