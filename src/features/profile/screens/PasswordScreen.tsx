import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';

import { SettingsPage } from '../components/SettingsPage';

export default function PasswordScreen() {
  return (
    <SettingsPage title="Change password" subtitle="Use at least 6 characters. You stay signed in on this phone.">
      <PasswordChangeForm />
    </SettingsPage>
  );
}
