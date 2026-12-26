import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { ClosetButton, ClosetPasswordField } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import { useAuth } from '@/features/auth/AuthContext';
import { isPortal } from '@/features/auth/surface';

import { changeOwnPassword, PASSWORD_TOO_SHORT, passwordMismatch, passwordTooShort } from '../password';

export function PasswordChangeForm({ onChanged }: { onChanged?: () => void }) {
  const { refreshProfile } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (passwordTooShort(newPassword)) {
      setError(PASSWORD_TOO_SHORT);
      return;
    }
    if (passwordMismatch(newPassword, confirmPassword)) {
      setError('Those passwords do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Choose a different password.');
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await changeOwnPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refreshProfile();
      setSuccess('Password updated. You are still signed in.');
      onChanged?.();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ClosetPasswordField onIvory={isPortal} label="Current password" value={currentPassword} onChangeText={setCurrentPassword} />
      <ClosetPasswordField onIvory={isPortal} label="New password" value={newPassword} onChangeText={setNewPassword} />
      <ClosetPasswordField onIvory={isPortal} label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {success ? <Text style={styles.success}>{success}</Text> : null}
      <ClosetButton
        label="Save new password"
        kind={isPortal ? 'navy' : 'brass'}
        onPress={() => void submit()}
        busy={busy}
      />
    </>
  );
}

const styles = StyleSheet.create({
  error: { ...Type.small, color: isPortal ? Closet.rustInk : Closet.rust },
  success: { ...Type.small, color: isPortal ? Closet.oliveInk : Closet.olive },
});
