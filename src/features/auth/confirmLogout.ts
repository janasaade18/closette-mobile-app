import { Alert, Platform } from 'react-native';

export function confirmLogout(onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm('Log out?\n\nYou can sign in again whenever you want.')) {
      onConfirm();
    }
    return;
  }

  Alert.alert('Log out?', 'You can sign in again whenever you want.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Log out',
      style: 'destructive',
      onPress: onConfirm,
    },
  ]);
}
