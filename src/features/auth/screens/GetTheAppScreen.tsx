import { useEffect } from 'react';
import { Image } from 'expo-image';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ClosetButton, LitBox, Wordmark } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import { TextAction } from '@/features/portal/ui';
import { usePortalLayout } from '@/features/portal/useLayout';

const OUTFIT = [
  require('@/assets/images/closet/coat.webp'),
  require('@/assets/images/closet/blouse.webp'),
  require('@/assets/images/closet/loafers.webp'),
  require('@/assets/images/closet/jeans.webp'),
];

export default function GetTheAppScreen() {
  const router = useRouter();
  const { isWide } = usePortalLayout();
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
    return <View style={styles.blank} />;
  }

  return (
    <View style={[styles.page, isWide && styles.pageWide]}>
      <View style={styles.words}>
        <Wordmark size={44} color={Closet.ink} />
        <Text accessibilityRole="header" style={styles.title}>
          Closette lives on your phone
        </Text>
        <Text style={styles.body}>
          Your closet, daily outfits and See it on me are in the app. This site is only for brands and the Closette
          team.
        </Text>
        <View style={styles.buttons}>
          {iosUrl ? (
            <ClosetButton
              label="App Store"
              kind="navy"
              accessibilityLabel="Download for iPhone"
              icon={{ ios: 'iphone', android: 'phone_iphone', web: 'phone_iphone' }}
              onPress={() => void Linking.openURL(iosUrl)}
            />
          ) : null}
          {androidUrl ? (
            <ClosetButton
              label="Google Play"
              kind="navy"
              accessibilityLabel="Download for Android"
              icon={{ ios: 'iphone', android: 'android', web: 'android' }}
              onPress={() => void Linking.openURL(androidUrl)}
            />
          ) : null}
        </View>
        <TextAction
          label="Sign in with another account"
          onPress={() => {
            void signOut().then(() => router.replace('/sign-in'));
          }}
        />
      </View>
      {isWide ? (
        <View style={styles.side}>
          <View style={styles.phone}>
            <Text style={styles.hello}>Good morning, Layla</Text>
            <LitBox shelf>
              <View style={styles.outfit}>
                {OUTFIT.map((source, index) => (
                  <Image key={index} source={source} style={styles.piece} contentFit="contain" />
                ))}
              </View>
            </LitBox>
            <View style={styles.fakeButton}>
              <Text style={styles.fakeText}>Wear today</Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: Closet.ivory },
  page: { flex: 1, justifyContent: 'center', backgroundColor: Closet.ivory },
  pageWide: { flexDirection: 'row' },
  words: { flex: 1, justifyContent: 'center', alignItems: 'flex-start', gap: 18, padding: PageGutter * 2 },
  title: { ...Type.display, color: Closet.ink },
  body: { ...Type.body, color: Closet.mutedInk, maxWidth: 470 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  side: { flex: 1, alignItems: 'center', justifyContent: 'center', ...Surface.room },
  phone: {
    width: 300,
    gap: 16,
    paddingHorizontal: 18,
    paddingTop: 44,
    paddingBottom: 40,
    borderRadius: 44,
    borderWidth: 9,
    borderColor: Closet.night,
    ...Surface.room,
  },
  hello: { ...Type.heading, color: Closet.ivory },
  outfit: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, rowGap: 8 },
  piece: { width: '50%', height: 128 },
  fakeButton: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', ...Surface.brass },
  fakeText: { ...Type.label, color: Closet.ink },
});
