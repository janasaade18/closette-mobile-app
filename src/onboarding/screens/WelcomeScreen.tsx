import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClosetButton, Wordmark } from '@/components/closet';
import { Closet, PageGutter, Type } from '@/constants/theme';

interface WelcomeScreenProps {
  onGetStarted: () => void;
  onSignIn: () => void;
}

export default function WelcomeScreen({
  onGetStarted,
  onSignIn,
}: WelcomeScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.container}>
      <View style={styles.photo}>
        <Image
          source={require('@/assets/images/closet/closet.jpg')}
          style={styles.photoImage}
          contentFit="cover"
        />
        <View style={styles.photoFade} />
      </View>

      <View style={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Wordmark size={58} style={styles.wordmark} />
        <Text style={styles.tagline}>Your closet, styled every morning.</Text>
        <ClosetButton label="Get started" onPress={onGetStarted} />
        <ClosetButton label="Sign in" kind="line" onPress={onSignIn} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Closet.navy },
  photo: { flex: 1 },
  photoImage: { width: '100%', height: '100%' },
  photoFade: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
    height: '46%',
    backgroundImage: 'linear-gradient(180deg, rgba(17, 38, 74, 0) 0%, #11264A 92%)',
  },
  content: { paddingHorizontal: PageGutter, gap: 14 },
  wordmark: { textAlign: 'center' },
  tagline: { ...Type.body, color: Closet.muted, textAlign: 'center', marginBottom: 12 },
});
