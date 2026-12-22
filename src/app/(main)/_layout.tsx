import { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import { isPortal } from '@/features/auth/surface';
import { usePasswordGate } from '@/features/auth/usePasswordGate';

export default function MainLayout() {
  const router = useRouter();
  const { session, profile, profileStatus, loading, isAdmin, brandId } = useAuth();
  usePasswordGate();

  useEffect(() => {
    if (loading) {
      return;
    }
    if (isPortal) {
      router.replace(session ? '/get-the-app' : '/sign-in');
      return;
    }
    if (!session) {
      router.replace('/sign-in');
      return;
    }
    if (profile?.must_change_password) {
      return;
    }
    if (isAdmin || brandId) {
      router.replace(roleHome(isAdmin, brandId));
      return;
    }
    // Only bounce incomplete onboarding when the profile has loaded cleanly.
    if (profileStatus === 'ready' && profile && !profile.onboarding_completed_at) {
      router.replace('/onboarding');
    }
  }, [loading, session, profile, profileStatus, isAdmin, brandId, router]);

  if (loading || !session || profile?.must_change_password || isAdmin || brandId || isPortal) {
    return (
      <View style={styles.waiting}>
        <ActivityIndicator color={Colors.light.primary} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: styles.scene,
        animation: 'slide_from_right',
      }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="today" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="calendar" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="muse-chat" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="miroir" options={{ animation: 'fade' }} />
      <Stack.Screen name="see-it-on-me" options={{ animation: 'slide_from_bottom' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  scene: { backgroundColor: Colors.light.canvas },
  waiting: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.canvas,
  },
});
