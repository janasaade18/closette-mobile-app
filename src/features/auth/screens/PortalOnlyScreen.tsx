import { useEffect } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { Closet, PageGutter, Shadow, Surface, Type } from '@/constants/theme';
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
    <SafeAreaView style={styles.safe}>
      <View style={styles.middle}>
        <View style={styles.doors}>
          <View style={styles.door}>
            <View style={styles.panel} />
            <View style={[styles.handle, styles.handleLeft]} />
          </View>
          <View style={styles.door}>
            <View style={styles.panel} />
            <View style={[styles.handle, styles.handleRight]} />
          </View>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          Your workspace is on the web
        </Text>
        <Text style={styles.body}>
          Brand and admin accounts open in a browser, on a computer or on this phone.
        </Text>
      </View>
      <View style={styles.actions}>
        {!portalUrl ? <Text style={styles.hint}>Portal link isn&apos;t set up yet.</Text> : null}
        <ClosetButton
          label="Open the web portal"
          disabled={!portalUrl}
          onPress={() => {
            void Linking.openURL(portalUrl);
          }}
        />
        <ClosetButton
          label="Use another account"
          kind="line"
          onPress={() => {
            void signOut().then(() => router.replace('/sign-in'));
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, ...Surface.room },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: PageGutter },
  doors: { width: 230, height: 290, flexDirection: 'row', gap: 2, borderRadius: 12, marginBottom: 20, ...Shadow.large },
  door: { flex: 1, borderRadius: 8, padding: 12, ...Surface.drawer },
  panel: { flex: 1, borderRadius: 3, borderWidth: 2, borderColor: 'rgba(10, 24, 48, 0.55)' },
  handle: { position: 'absolute', top: 110, width: 6, height: 70, borderRadius: 3, ...Surface.metal },
  handleLeft: { right: 4 },
  handleRight: { left: 4 },
  title: { ...Type.title, color: Closet.ivory, textAlign: 'center' },
  body: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  actions: { paddingHorizontal: PageGutter, paddingBottom: 16, gap: 12 },
  hint: { ...Type.small, color: Closet.muted, textAlign: 'center' },
});
