import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ClosetteUserProfile } from './types';

const KEY = 'closette:account';

export type SavedAccount = {
  profile: ClosetteUserProfile;
  brandId: string | null;
  brandActive: boolean;
};

/** The account as it last loaded, so the app still opens without internet. */
export async function saveAccount(account: SavedAccount): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(account)).catch(() => undefined);
}

export async function readSavedAccount(userId: string): Promise<SavedAccount | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as SavedAccount | null;
    return saved?.profile?.id === userId ? saved : null;
  } catch {
    return null;
  }
}

export async function forgetAccount(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}
