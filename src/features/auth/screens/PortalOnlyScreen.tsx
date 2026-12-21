import { useEffect } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { PrimaryButton } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export default function PortalOnlyScreen() {
  const router = useRouter();
  const { session, loading, isAdmin, brandId, signOut } = useAuth();
  const portalUrl = process.env.EXPO_PUBLIC_PORTAL_URL?.trim() ?? '';

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace('/sign-in');
      return;
    }
    if (!isAdmin && !brandId) {
      router.replace('/home');
    }
  }, [loading, session, isAdmin, brandId, router]);

  if (loading || !session || (!isAdmin && !brandId)) {
    return <View style={styles.safe} />;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <Text style={styles.title}>This is a brand or admin account</Text>
        <Text style={styles.body}>Manage it on the Closette portal.</Text>
        <PrimaryButton
          label="Open portal"
          disabled={!portalUrl}
          onPress={() => {
            void Linking.openURL(portalUrl);
          }}
        />
        {!portalUrl ? <Text style={styles.hint}>Portal link isn&apos;t set up yet.</Text> : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void signOut().then(() => router.replace('/sign-in'));
          }}
          style={styles.secondary}>
          <Text style={styles.secondaryText}>Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 28, gap: 12 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  body: { fontFamily: Typeface.body, fontSize: 16, lineHeight: 22, color: Colors.light.textSecondary },
  hint: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
});
