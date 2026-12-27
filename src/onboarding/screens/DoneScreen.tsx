import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClosetButton, HookLoader, LitBox } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage, saveOnboardingProfile } from '@/features/auth/userProfile';
import { useOnboarding } from '@/onboarding/OnboardingContext';

interface DoneScreenProps {
  onOpenCloset: () => void;
  onSignOut?: () => void;
}

export default function DoneScreen({ onOpenCloset, onSignOut }: DoneScreenProps) {
  const { user, setProfile } = useAuth();
  const { preferences, clearDraft } = useOnboarding();
  const [saving, setSaving] = useState(false);

  const handleOpenCloset = async () => {
    if (!user?.id) {
      Alert.alert('Sign in required', 'Create an account before opening your closet.');
      return;
    }

    setSaving(true);
    try {
      const displayName =
        preferences.name?.trim() ||
        (typeof user.user_metadata?.display_name === 'string'
          ? user.user_metadata.display_name.trim()
          : undefined);
      const profile = await saveOnboardingProfile(user.id, {
        ...preferences,
        name: displayName,
      });
      await clearDraft();
      setProfile(profile);
      onOpenCloset();
    } catch (error) {
      Alert.alert('Could not save preferences', authErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const name = preferences.name?.trim();

  return (
    <SafeAreaView style={styles.room}>
      {onSignOut ? (
        <Pressable accessibilityRole="button" onPress={onSignOut} hitSlop={8} style={styles.signOut}>
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      ) : null}
      <LitBox shelf style={styles.closet}>
        <View style={styles.clothes}>
          <Image source={require('@/assets/images/closet/coat.webp')} style={styles.coat} contentFit="contain" />
          <Image source={require('@/assets/images/closet/blouse.webp')} style={styles.blouse} contentFit="contain" />
          <Image source={require('@/assets/images/closet/jeans.webp')} style={styles.jeans} contentFit="contain" />
          <Image source={require('@/assets/images/closet/loafers.webp')} style={styles.loafers} contentFit="contain" />
        </View>
      </LitBox>
      <View style={styles.words}>
        <Text accessibilityRole="header" style={styles.title}>
          {name ? `Your closet is ready, ${name}` : 'Your closet is ready'}
        </Text>
        <Text style={styles.body}>Add your first pieces and Muse will start styling you.</Text>
      </View>
      {saving ? (
        <HookLoader size={34} body="Saving your closet…" />
      ) : (
        <ClosetButton
          label="Open my closet"
          onPress={() => {
            void handleOpenCloset();
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, paddingHorizontal: PageGutter, paddingBottom: 12, gap: 22, ...Surface.room },
  signOut: { alignSelf: 'flex-end', minHeight: 30, justifyContent: 'center' },
  signOutText: { ...Type.smallBold, color: Closet.muted },
  closet: { flex: 1, maxHeight: 420 },
  clothes: { flex: 1 },
  coat: { position: 'absolute', left: '8%', top: '7%', width: '34%', height: '60%' },
  blouse: { position: 'absolute', left: '51%', top: '7%', width: '34%', height: '34%' },
  jeans: { position: 'absolute', left: '57%', top: '45%', width: '25%', height: '54%' },
  loafers: { position: 'absolute', left: '15%', top: '76%', width: '20%', height: '23%' },
  words: { gap: 8, flexGrow: 1 },
  title: { ...Type.display, color: Closet.ivory },
  body: { ...Type.body, color: Closet.muted },
});
