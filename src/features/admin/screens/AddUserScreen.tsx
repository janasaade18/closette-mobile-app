import { useState } from 'react';
import { Text } from 'react-native';
import { useRouter } from 'expo-router';

import { Field, PasswordField, PrimaryButton } from '@/components/FormKit';
import { goBackOr } from '@/lib/navigation';
import { createClientAccount } from '@/features/admin/api';
import { authErrorMessage } from '@/features/auth/userProfile';
import { notify } from '@/features/portal/dialog';
import { PortalCard, PortalPage, portalText } from '@/features/portal/ui';

export default function AddUserScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      setError('Enter a name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email.');
      return;
    }
    if (password.length < 6) {
      setError('Temporary password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createClientAccount({ name: name.trim(), email, password });
      notify(
        'User ready',
        `${created.user.email} can sign in with the password you typed. They will be asked to choose a new one. It is not stored in the app.`,
      );
      goBackOr(router, '/admin/users');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalPage
      narrow
      title="Add user"
      subtitle="Create a login for someone. They choose their own password the first time they sign in."
      back={{ label: 'Users', onPress: () => goBackOr(router, '/admin/users') }}>
      <PortalCard>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <PasswordField label="Temporary password" value={password} onChangeText={setPassword} />
        {error ? <Text style={portalText.error}>{error}</Text> : null}
        <PrimaryButton label="Create user" onPress={() => void submit()} busy={busy} />
      </PortalCard>
    </PortalPage>
  );
}
