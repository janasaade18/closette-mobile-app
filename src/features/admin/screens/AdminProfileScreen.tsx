import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { Field, PrimaryButton, ProgressLabel, StatusBlock } from '@/components/FormKit';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth/AuthContext';
import { confirmLogout } from '@/features/auth/confirmLogout';
import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';
import { authErrorMessage } from '@/features/auth/userProfile';
import { fetchAdminStats } from '@/features/admin/api';
import { Column, Columns, PhotoCircle, Pill, PortalCard, PortalPage, portalText, TextAction } from '@/features/portal/ui';
import { avatarImageUrl, pickCatalogImage, removeAvatar, uploadAvatar } from '@/features/catalog/api';

export default function AdminProfileScreen() {
  const router = useRouter();
  const { profile, user, signOut, refreshProfile } = useAuth();
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const name = nameDraft ?? profile?.display_name ?? '';
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [stats, setStats] = useState<{ brands: number; users: number; products: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  const load = useCallback(async () => {
    try {
      setError(null);
      setStats(await fetchAdminStats());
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

  const saveName = async () => {
    if (!user?.id || !name.trim()) {
      setError('Enter your name.');
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const { error: updateError } = await supabase.from('users').update({ display_name: name.trim() }).eq('id', user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      setNameDraft(null);
      setSaved('Name saved.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const changeAvatar = async () => {
    if (!user?.id) return;
    try {
      const uri = await pickCatalogImage([1, 1]);
      if (!uri) return;
      setAvatarUri(uri);
      setBusy(true);
      setError(null);
      setProgress(0);
      const path = await uploadAvatar({ userId: user.id, uri, onProgress: setProgress });
      const { error: updateError } = await supabase.from('users').update({ photo_url: path }).eq('id', user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      setAvatarUri(null);
      setSaved('Photo updated.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const clearAvatar = async () => {
    if (!user?.id) return;
    setBusy(true);
    setError(null);
    try {
      await removeAvatar(user.id);
      const { error: updateError } = await supabase.from('users').update({ photo_url: null }).eq('id', user.id);
      if (updateError) throw updateError;
      setAvatarUri(null);
      await refreshProfile();
      setSaved('Photo removed.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    confirmLogout(() => {
      void signOut().then(() => router.replace('/sign-in'));
    });
  };

  const photo = avatarUri || avatarImageUrl(profile?.photo_url ?? null);

  return (
    <PortalPage
      title="Profile"
      subtitle={stats ? `${stats.brands} brands, ${stats.users} users, ${stats.products} products` : undefined}
      actions={<ClosetButton label="Log out" kind="quiet" compact onPress={logout} />}>
      {loading ? <StatusBlock title="Loading profile" /> : null}
      {!loading && error && !stats ? (
        <StatusBlock title="Could not load profile" body={error} actionLabel="Try again" onAction={() => void load()} />
      ) : null}
      <Columns>
        <Column>
          <PortalCard>
            <View style={styles.person}>
              <PhotoCircle uri={photo} letter={name || 'A'} label="Change your photo" onPress={() => void changeAvatar()} />
              <View style={styles.words}>
                <Pill label="Admin" tone="brass" />
                <Text style={portalText.body} numberOfLines={1}>
                  {profile?.email}
                </Text>
                {photo ? <TextAction label="Remove photo" onPress={() => void clearAvatar()} /> : null}
              </View>
            </View>
            <Field label="Name" value={name} onChangeText={setNameDraft} />
            {busy ? <ProgressLabel value={progress} /> : null}
            {saved ? <Text style={portalText.good}>{saved}</Text> : null}
            {error && stats ? <Text style={portalText.error}>{error}</Text> : null}
            <PrimaryButton label="Save name" onPress={() => void saveName()} busy={busy} />
          </PortalCard>
        </Column>
        <Column>
          <PortalCard title="Change password">
            <PasswordChangeForm />
          </PortalCard>
        </Column>
      </Columns>
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  words: { flex: 1, minWidth: 0, gap: 6 },
});
