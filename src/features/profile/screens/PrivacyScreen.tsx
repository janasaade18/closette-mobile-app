import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ReactNode, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { ClosetButton, type ClosetIcon, ClosetPasswordField, Icons } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { invokeFunction } from '@/features/auth/functions';
import { authErrorMessage } from '@/features/auth/userProfile';
import { OutfitSheet } from '@/features/calendar/components/SheetKit';
import { clearMuseHistory } from '@/features/muse/services/museChatStore';
import { formatDeletedLooksMessage } from '@/features/tryon/lookMedia';
import { deleteAllTryOnJobs, deleteTryOnPhoto } from '@/features/tryon/services/tryOnApi';

import { SettingsPage } from '../components/SettingsPage';

type Action = 'photo' | 'looks' | 'muse';

export default function PrivacyScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  /** The delete-account sheet. Null while it's closed. */
  const [closing, setClosing] = useState<{ password: string; busy: boolean; error: string | null } | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [doneMessages, setDoneMessages] = useState<Partial<Record<Action, string>>>({});

  const deleteAccount = async () => {
    if (!closing || closing.busy) return;
    if (!closing.password) {
      setClosing({ ...closing, error: 'Enter your password.' });
      return;
    }
    setClosing({ ...closing, busy: true, error: null });
    try {
      await invokeFunction('delete-account', { password: closing.password });
    } catch (error) {
      setClosing({ ...closing, busy: false, error: authErrorMessage(error) });
      return;
    }
    setClosing(null);
    await signOut();
    router.replace('/');
    Alert.alert('Account deleted', 'Your closet, photos and chats are gone. Thank you for using Closette.');
  };

  const confirm = (
    action: Action,
    title: string,
    message: string,
    run: () => Promise<string | void>,
  ) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setBusy(action);
          run()
            .then((resultMessage) =>
              setDoneMessages((current) => ({
                ...current,
                [action]: typeof resultMessage === 'string' && resultMessage ? resultMessage : 'Deleted',
              })),
            )
            .catch((error: unknown) => Alert.alert('Could not delete', authErrorMessage(error)))
            .finally(() => setBusy(null));
        },
      },
    ]);
  };

  const button = (action: Action, label: string, onPress: () => void) =>
    doneMessages[action] ? (
      <Text style={styles.done}>{doneMessages[action]}</Text>
    ) : (
      <ClosetButton
        label={label}
        kind="danger"
        compact
        busy={busy === action}
        disabled={busy !== null}
        onPress={onPress}
        style={styles.button}
      />
    );

  return (
    <SettingsPage title="Privacy and data" subtitle="What Closette keeps, and how to remove it.">
      <Kept
        icon={Icons.hanger}
        title="Your closet"
        body="Your pieces, saved outfits and calendar. The photo of each piece is kept privately, so you can fix its cutout later. Delete a piece by opening it in My closet. Deleted items stay in Trash for 10 days, then they're deleted for good, with their photos."
      />

      <Kept
        icon={Icons.person}
        title="Your try-on photo and looks"
        body="The full-body photo used by See it on me, and the looks in your gallery.">
        <View style={styles.actionRow}>
          {button('photo', 'Delete photo', () =>
            confirm('photo', 'Delete your try-on photo?', 'You can add a new one any time.', async () => {
              await deleteTryOnPhoto();
            }),
          )}
          {button('looks', 'Delete looks', () =>
            confirm(
              'looks',
              'Delete all your looks?',
              "This removes every look in your gallery. This can't be undone.",
              async () => {
                const { deleted } = await deleteAllTryOnJobs();
                return formatDeletedLooksMessage(deleted);
              },
            ),
          )}
        </View>
      </Kept>

      <Kept
        icon={{ ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }}
        title="Muse chats"
        body="Your conversations and the notes Muse keeps about you from them. Google’s Gemini writes Muse’s replies, so it receives your messages and your closet details.">
        {button('muse', 'Delete chats and notes', () =>
          confirm('muse', 'Delete all Muse chats?', 'Muse will forget what you told it. This can’t be undone.', async () => {
            if (!user?.id) throw new Error('Sign in first.');
            await clearMuseHistory(user.id);
          }),
        )}
      </Kept>

      <Kept
        icon={{ ios: 'person.crop.circle.badge.minus', android: 'person_remove', web: 'person_remove' }}
        title="Your account"
        body="Deletes your closet, photos, looks, calendar, chats and login for good. Brands keep the orders you placed, so anything on its way still arrives.">
        <ClosetButton
          label="Delete my account"
          kind="danger"
          compact
          disabled={busy !== null}
          onPress={() => setClosing({ password: '', busy: false, error: null })}
          style={styles.button}
        />
      </Kept>

      {closing ? (
        <OutfitSheet
          title="Delete your account?"
          subtitle="This can’t be undone. Enter your password to confirm."
          onClose={() => {
            if (!closing.busy) setClosing(null);
          }}>
          <ClosetPasswordField
            label="Password"
            onIvory
            value={closing.password}
            onChangeText={(password) => setClosing({ ...closing, password, error: null })}
            autoComplete="password"
            textContentType="password"
            editable={!closing.busy}
          />
          {closing.error ? <Text style={styles.problem}>{closing.error}</Text> : null}
          <ClosetButton
            label="Delete my account"
            kind="dangerInk"
            busy={closing.busy}
            onPress={() => void deleteAccount()}
          />
        </OutfitSheet>
      ) : null}
    </SettingsPage>
  );
}

/** One thing Closette keeps, with the buttons that remove it. */
function Kept({
  icon,
  title,
  body,
  children,
}: {
  icon: ClosetIcon;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <SymbolView name={icon} size={22} tintColor={Closet.brassLight} />
        <View style={styles.words}>
          <Text style={styles.heading}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  problem: { ...Type.small, color: Closet.rustInk },
  card: { gap: 14, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: Closet.edge, ...Surface.drawer },
  top: { flexDirection: 'row', gap: 14 },
  words: { flex: 1, gap: 2 },
  heading: { ...Type.label, color: Closet.ivory },
  body: { ...Type.small, color: Closet.muted },
  actionRow: { flexDirection: 'row', gap: 10 },
  button: { flex: 1 },
  done: { flex: 1, ...Type.smallBold, color: Closet.olive, textAlign: 'center', paddingVertical: 12 },
});
