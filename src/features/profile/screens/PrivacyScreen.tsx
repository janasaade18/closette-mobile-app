import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { clearMuseHistory } from '@/features/muse/services/museChatStore';
import { deleteTryOnPhoto } from '@/features/tryon/services/tryOnApi';

import { SettingsPage } from '../components/SettingsPage';

type Action = 'photo' | 'muse';

export default function PrivacyScreen() {
  const { user } = useAuth();
  const [busy, setBusy] = useState<Action | null>(null);
  const [done, setDone] = useState<Action[]>([]);

  const confirm = (action: Action, title: string, message: string, run: () => Promise<unknown>) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setBusy(action);
          run()
            .then(() => setDone((list) => [...list, action]))
            .catch((error: unknown) => Alert.alert('Could not delete', authErrorMessage(error)))
            .finally(() => setBusy(null));
        },
      },
    ]);
  };

  const button = (action: Action, label: string, onPress: () => void) =>
    done.includes(action) ? (
      <Text style={styles.done}>Deleted</Text>
    ) : (
      <Pressable accessibilityRole="button" disabled={busy !== null} onPress={onPress} hitSlop={8} style={styles.button}>
        {busy === action ? (
          <ActivityIndicator color={Colors.light.primary} />
        ) : (
          <Text style={styles.buttonText}>{label}</Text>
        )}
      </Pressable>
    );

  return (
    <SettingsPage title="Privacy & data" subtitle="What Closette keeps, and how to remove it.">
      <View style={styles.card}>
        <Text style={styles.heading}>Your closet</Text>
        <Text style={styles.body}>
          Your pieces, saved outfits and calendar. Delete a piece by opening it in My Closet.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>Your try-on photo</Text>
        <Text style={styles.body}>
          The full-body photo used by See it on me. Looks you already made stay in your gallery.
        </Text>
        {button('photo', 'Delete my photo', () =>
          confirm('photo', 'Delete your try-on photo?', 'You can add a new one any time.', deleteTryOnPhoto),
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>Muse chats</Text>
        <Text style={styles.body}>
          Your conversations and the notes Muse keeps about you from them. Google’s Gemini writes Muse’s replies, so it
          receives your messages and your closet details.
        </Text>
        {button('muse', 'Delete chats and notes', () =>
          confirm('muse', 'Delete all Muse chats?', 'Muse will forget what you told it. This can’t be undone.', async () => {
            if (!user?.id) throw new Error('Sign in first.');
            await clearMuseHistory(user.id);
          }),
        )}
      </View>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, borderRadius: 24, padding: 18, backgroundColor: Colors.light.backgroundElement },
  heading: { fontFamily: Typeface.bodyStrong, fontSize: 16, color: Colors.light.primary },
  body: { fontFamily: Typeface.body, fontSize: 14, lineHeight: 20, color: Colors.light.textSecondary },
  button: { alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center' },
  buttonText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.primary,
    textDecorationLine: 'underline',
  },
  done: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.textSecondary },
});
