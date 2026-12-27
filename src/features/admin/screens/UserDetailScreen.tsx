import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { PasswordField, StatusBlock } from '@/components/FormKit';
import { goBackOr } from '@/lib/navigation';
import { fetchClients, resetClientPassword, setClientActive, type ClientRow } from '@/features/admin/api';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { confirmAsync, notify } from '@/features/portal/dialog';
import { Column, Columns, Fact, Line, Pill, PortalCard, PortalPage, portalText } from '@/features/portal/ui';

export default function UserDetailScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const [person, setPerson] = useState<ClientRow | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setError(null);
      const people = await fetchClients();
      setPerson(people.find((item) => item.id === userId) ?? null);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const resetPassword = async () => {
    if (!person) return;
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await resetClientPassword(person.id, password);
      setPassword('');
      notify(
        'Password updated',
        `${result.ownerEmail ?? person.email} can sign in with the password you typed. They will be asked to choose a new one.`,
      );
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    if (!person) return;
    if (person.id === user?.id) {
      setError('You cannot change your own access.');
      return;
    }
    const active = Boolean(person.disabled_at);
    void confirmAsync(
      active ? 'Activate user?' : 'Deactivate user?',
      active ? 'This person can sign in again.' : 'This person stays in the database but cannot sign in.',
      active ? 'Activate' : 'Deactivate',
      !active,
    ).then((ok) => {
      if (!ok) return;
      setBusy(true);
      void setClientActive(person.id, active)
        .then(() => load())
        .catch((err) => setError(authErrorMessage(err)))
        .finally(() => setBusy(false));
    });
  };

  const inactive = Boolean(person?.disabled_at);

  return (
    <PortalPage
      title={person ? person.display_name || 'Closette member' : 'User'}
      subtitle={person?.email ?? undefined}
      back={{ label: 'Users', onPress: () => goBackOr(router, '/admin/users') }}
      actions={person ? <Pill label={inactive ? 'Inactive' : 'Active'} tone={inactive ? 'grey' : 'olive'} /> : null}>
      {loading ? <StatusBlock title="Loading user" /> : null}
      {!loading && !person ? <StatusBlock title="User not found" body={error ?? undefined} /> : null}
      {person ? (
        <>
          {error ? <Text style={portalText.error}>{error}</Text> : null}
          <Columns>
            <Column flex={1.4}>
              <PortalCard title="Account">
                <View>
                  <Fact label="Role" value={person.role === 'admin' ? 'Admin' : 'Client'} />
                  <Fact
                    label="Joined"
                    value={new Date(person.created_at).toLocaleDateString('en-US', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  />
                  <Fact label="Status" value={inactive ? 'Inactive' : 'Active'} last />
                </View>
              </PortalCard>
            </Column>
            <Column>
              <PortalCard title="Reset password" meta="They choose a new one the next time they sign in.">
                <PasswordField label="New temporary password" value={password} onChangeText={setPassword} />
                <Line>
                  <ClosetButton label="Reset password" kind="navy" compact busy={busy} onPress={() => void resetPassword()} />
                </Line>
              </PortalCard>
              <PortalCard
                title={inactive ? 'Turn this account back on' : 'Turn off this account'}
                meta={
                  inactive
                    ? 'They can sign in again. Their closet is still saved.'
                    : 'They won’t be able to sign in. Their closet stays saved, and you can turn the account back on.'
                }>
                <Line>
                  <ClosetButton
                    label={inactive ? 'Activate user' : 'Deactivate user'}
                    kind={inactive ? 'navy' : 'dangerInk'}
                    compact
                    busy={busy}
                    onPress={toggle}
                  />
                </Line>
              </PortalCard>
            </Column>
          </Columns>
        </>
      ) : null}
    </PortalPage>
  );
}
