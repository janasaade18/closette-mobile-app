import { useEffect } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { PrimaryButton } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';

export default function GetTheAppScreen() {
  const router = useRouter();
  const { session, loading, isAdmin, brandId, signOut } = useAuth();
  const iosUrl = process.env.EXPO_PUBLIC_IOS_APP_URL?.trim() ?? '';
  const androidUrl = process.env.EXPO_PUBLIC_ANDROID_APP_URL?.trim() ?? '';

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace('/sign-in');
      return;
    }
    if (isAdmin || brandId) {
      router.replace(roleHome(isAdmin, brandId));
    }
  }, [loading, session, isAdmin, brandId, router]);

  if (loading || !session || isAdmin || brandId) {
    return <View style={styles.safe} />;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <Text style={styles.title}>Closette is a mobile app</Text>
        <Text style={styles.body}>Download it to use your closet, Muse and the Shop.</Text>
        {iosUrl ? (
          <PrimaryButton label="Download for iPhone" onPress={() => void Linking.openURL(iosUrl)} />
        ) : null}
        {androidUrl ? (
          <PrimaryButton label="Download for Android" onPress={() => void Linking.openURL(androidUrl)} />
        ) : null}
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
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
});
