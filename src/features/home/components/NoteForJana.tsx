import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

/**
 * Hi Jana! Only an account whose name starts with "Jana" sees this.
 *
 * To hide it: tap "Hide" on the note. It stays hidden on that phone.
 * To delete it for good: delete this file, then delete the two lines that say
 * NoteForJana in src/features/home/screens/ClosetHomeScreen.tsx.
 */
const HIDDEN_KEY = 'closette:note-for-jana:hidden';

export function NoteForJana({ name }: { name: string }) {
  const [visible, setVisible] = useState(false);
  const isJana = name.trim().split(/\s+/)[0]?.toLowerCase() === 'jana';

  useEffect(() => {
    if (!isJana) return;
    let cancelled = false;
    AsyncStorage.getItem(HIDDEN_KEY)
      .then((hidden) => {
        if (!cancelled) setVisible(!hidden);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isJana]);

  if (!isJana || !visible) return null;

  const hide = () => {
    setVisible(false);
    void AsyncStorage.setItem(HIDDEN_KEY, '1').catch(() => undefined);
  };

  return (
    <View style={styles.note}>
      <Text style={styles.text}>Ali loves you, Jana ❤️</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Hide this note" hitSlop={12} onPress={hide}>
        <Text style={styles.hide}>Hide</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: Colors.light.softBlue,
  },
  text: { flex: 1, fontFamily: Typeface.display, fontSize: 18, color: Colors.light.primary },
  hide: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
});
