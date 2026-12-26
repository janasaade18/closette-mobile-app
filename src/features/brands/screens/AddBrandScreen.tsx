import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Field, PasswordField, PrimaryButton, ProgressLabel } from '@/components/FormKit';
import { goBackOr } from '@/lib/navigation';
import { authErrorMessage } from '@/features/auth/userProfile';
import { createBrandAccount } from '@/features/brands/adminApi';
import { pickCatalogImage, updateBrandProfile } from '@/features/catalog/api';
import { notify } from '@/features/portal/dialog';
import { PhotoCircle, PortalCard, PortalPage, portalText, TextAction } from '@/features/portal/ui';

export default function AddBrandScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  const chooseLogo = async () => {
    try {
      const uri = await pickCatalogImage();
      if (uri) setLogoUri(uri);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  const submit = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a brand name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid login email.');
      return;
    }
    if (password.length < 6) {
      setError('Temporary password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    setError(null);
    setProgress(logoUri ? 0.05 : 0);
    try {
      const created = await createBrandAccount({
        name: trimmedName,
        description: description.trim(),
        email,
        password,
      });

      if (logoUri) {
        await updateBrandProfile({
          brandId: created.brand.id,
          name: trimmedName,
          description: description.trim() || null,
          logoUri,
          onProgress: setProgress,
        });
      }

      notify(
        'Brand ready',
        `${created.ownerEmail} can sign in with the password you typed. They will be asked to choose a new one. It is not stored in the app.`,
      );
      router.replace({ pathname: '/admin/brand/[brandId]', params: { brandId: created.brand.id } });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalPage
      narrow
      title="Add brand"
      subtitle="Create the brand and its login. They choose their own password the first time they sign in."
      back={{ label: 'Brands', onPress: () => goBackOr(router, '/admin/brands') }}>
      <PortalCard>
        <View style={styles.logo}>
          <PhotoCircle uri={logoUri} letter={name || 'B'} label="Choose the logo" onPress={() => void chooseLogo()} />
          <TextAction label={logoUri ? 'Change logo' : 'Add logo'} onPress={() => void chooseLogo()} />
        </View>
        <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
        <Field label="Description" value={description} onChangeText={setDescription} multiline />
        <Field
          label="Login email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
        <PasswordField label="Temporary password" value={password} onChangeText={setPassword} />
        {busy && logoUri ? <ProgressLabel value={progress} /> : null}
        {error ? <Text style={portalText.error}>{error}</Text> : null}
        <PrimaryButton label="Create brand login" onPress={() => void submit()} busy={busy} />
      </PortalCard>
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  logo: { flexDirection: 'row', alignItems: 'center', gap: 18 },
});
