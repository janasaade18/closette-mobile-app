import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';

import { Colors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import SignInScreen from '@/features/auth/screens/SignInScreen';

export default function PortalIndexRoute() {
  const router = useRouter();
  const { session, profile, loading, isAdmin, brandId } = useAuth();

  useEffect(() => {
    if (loading || !session) {
      return;
    }
    if (profile?.must_change_password) {
      router.replace('/change-password');
      return;
    }
    router.replace(roleHome(isAdmin, brandId));
  }, [loading, session, profile, isAdmin, brandId, router]);

  if (loading || session) {
    return (
      <View style={styles.waiting}>
        <Head>
          <title>Closette Partner Portal</title>
        </Head>
        <ActivityIndicator color={Colors.light.primary} />
      </View>
    );
  }

  return (
    <>
      <Head>
        <title>Closette Partner Portal</title>
      </Head>
      <SignInScreen
        variant="portal"
        title="Closette Partner Portal"
        subtitle="Sign in to manage your brand or Closette."
        onComplete={() => router.replace('/')}
        onPartnerApply={() => router.push('/partner')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  waiting: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.canvas,
  },
});
