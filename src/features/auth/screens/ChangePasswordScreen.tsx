import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import { isPortal } from '@/features/auth/surface';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { session, profile, loading, isAdmin, brandId } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace(isPortal ? '/' : '/sign-in');
      return;
    }
    if (!isPortal && (isAdmin || brandId)) {
      router.replace('/portal-only');
      return;
    }
    if (isPortal && !isAdmin && !brandId) {
      router.replace('/get-the-app');
      return;
    }
    if (profile && !profile.must_change_password) {
      router.replace(roleHome(isAdmin, brandId));
    }
  }, [loading, session, profile, isAdmin, brandId, router]);

  if (!isPortal && (isAdmin || brandId)) {
    return null;
  }

  if (isPortal && (!session || (!isAdmin && !brandId))) {
    return null;
  }

  const form = (
    <>
      <Text style={styles.title}>Choose a new password</Text>
      <Text style={styles.body}>
        This sign-in was given a temporary password. Set your own before continuing.
      </Text>
      <PasswordChangeForm onChanged={() => router.replace(roleHome(isAdmin, brandId))} />
    </>
  );

  if (isPortal) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.portalScroll} keyboardShouldPersistTaps="handled">
          <View style={styles.portalCard}>{form}</View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>{form}</ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 28, paddingBottom: 40, gap: 12 },
  portalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: PageGutter,
  },
  portalCard: {
    width: '100%',
    maxWidth: 420,
    padding: 28,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
    gap: 12,
  },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  body: { fontFamily: Typeface.body, fontSize: 16, lineHeight: 22, color: Colors.light.textSecondary },
});
