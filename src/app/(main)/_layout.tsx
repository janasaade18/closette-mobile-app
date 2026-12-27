import { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { LoadingRoom } from '@/components/closet';
import { Closet } from '@/constants/theme';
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
    return <LoadingRoom />;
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
      {/* No swipe back: a photo that isn't saved yet would be lost. */}
      <Stack.Screen name="add-piece" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      {/* No swipe back: a finger painting near the edge would close it. */}
      <Stack.Screen name="fix-cutout" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      <Stack.Screen name="new-outfit" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      <Stack.Screen name="see-it-on-me" options={{ animation: 'slide_from_bottom' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  scene: { backgroundColor: Closet.navy },
});
