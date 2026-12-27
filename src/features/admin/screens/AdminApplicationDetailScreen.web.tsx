import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { ClosetButton, ClosetField } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { goBackOr } from '@/lib/navigation';
import {
  approveBrandApplication,
  fetchBrandApplication,
  rejectBrandApplication,
  type BrandApplication,
} from '@/features/admin/portalApi';
import { APPLICATION_STATUS } from '@/features/admin/applicationStatus';
import { authErrorMessage } from '@/features/auth/userProfile';
import { notify } from '@/features/portal/dialog';
import { Column, Columns, Fact, Line, Pill, PortalCard, PortalPage, portalText, TextAction } from '@/features/portal/ui';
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
    <PortalPage
      title={app?.brand_name ?? 'Application'}
      subtitle={
        app
          ? `Submitted on ${new Date(app.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}`
          : undefined
      }
      back={{ label: 'Applications', onPress: () => goBackOr(router, '/admin/applications') }}
      actions={
        app ? <Pill label={APPLICATION_STATUS[app.status].label} tone={APPLICATION_STATUS[app.status].tone} /> : null
      }>
      {loading ? <StatusBlock title="Loading application" /> : null}
      {!loading && error ? (
        <StatusBlock
          title="Could not load application"
          body={error}
          actionLabel="Try again"
          onAction={() => void load()}
        />
      ) : null}
      {!loading && !error && !app ? <StatusBlock title="Application not found" /> : null}

      {app ? (
        <Columns>
          <Column flex={1.5}>
            <PortalCard title="Their details">
              <View>
                <Fact label="Contact" value={app.contact_name} />
                <Fact label="Email" value={app.contact_email} />
                {app.website ? (
                  <Fact
                    label="Website"
                    value={<TextAction label={app.website} onPress={() => void Linking.openURL(app.website!)} />}
                  />
                ) : null}
                <Fact label="Categories" value={app.product_categories.join(', ') || 'None listed'} last />
              </View>
              {app.message ? (
                <View>
                  <Text style={portalText.muted}>Message</Text>
                  <Text style={portalText.body}>{app.message}</Text>
                </View>
              ) : null}
            </PortalCard>
            {app.status === 'rejected' && app.reject_reason ? (
              <PortalCard title="Why it was rejected" tone="alert">
                <Text style={portalText.body}>{app.reject_reason}</Text>
              </PortalCard>
            ) : null}
          </Column>

          {approvedCreds || app.status === 'pending' ? (
            <Column>
              {approvedCreds ? (
                <PortalCard
                  title="Brand account created"
                  meta="Share this login with them. They have to change the password the first time they sign in.">
                  <View>
                    <Fact label="Email" value={approvedCreds.email} />
                    <Fact label="Temporary password" value={approvedCreds.password} last />
                  </View>
                  <Line>
                    <ClosetButton label="Copy details" kind="navy" compact onPress={() => void copyCredentials()} />
                    <ClosetButton
                      label="Open brand"
                      kind="quiet"
                      compact
                      onPress={() =>
                        router.push({ pathname: '/admin/brand/[brandId]', params: { brandId: approvedCreds.brandId } })
                      }
                    />
                  </Line>
                </PortalCard>
              ) : null}
              {actionError ? <Text style={portalText.error}>{actionError}</Text> : null}
              {app.status === 'pending' ? (
                <>
                  <PortalCard
                    title="Approve"
                    meta="This creates the brand’s login. You’ll get a temporary password to share with them.">
                    <ClosetButton
                      label={busy ? 'Working…' : 'Approve and create account'}
                      kind="navy"
                      disabled={busy}
                      onPress={() => void handleApprove()}
                    />
                  </PortalCard>
                  <PortalCard title="Or reject with a reason">
                    <ClosetField
                      onIvory
                      multiline
                      accessibilityLabel="Why the application is rejected"
                      value={rejectReason}
                      onChangeText={(v) => {
                        setRejectReason(v);
                        setActionError(null);
                      }}
                      placeholder="Explain why the application wasn’t accepted"
                    />
                    <Line>
                      <ClosetButton
                        label="Reject application"
                        kind="dangerInk"
                        compact
                        disabled={busy}
                        onPress={() => void handleReject()}
                      />
                    </Line>
                  </PortalCard>
                </>
              ) : null}
            </Column>
          ) : null}
        </Columns>
      ) : null}
    </PortalPage>
  );
}
