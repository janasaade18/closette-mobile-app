import { useEffect } from 'react';
import { useRouter } from 'expo-router';

import { AuthRoom } from '@/features/auth/components/AuthRoom';
import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import { isPortal } from '@/features/auth/surface';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { session, profile, loading, isAdmin, brandId } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace(isPortal ? '/' : '/sign-in');
      return;
    }
    if (!isPortal && (isAdmin || brandId)) {
      router.replace('/portal-only');
      return;
    }
    if (isPortal && !isAdmin && !brandId) {
      router.replace('/get-the-app');
      return;
    }
    if (profile && !profile.must_change_password) {
      router.replace(roleHome(isAdmin, brandId));
    }
  }, [loading, session, profile, isAdmin, brandId, router]);

  if (!isPortal && (isAdmin || brandId)) {
    return null;
  }

  if (isPortal && (!session || (!isAdmin && !brandId))) {
    return null;
  }

  return (
    <AuthRoom
      title="Choose a new password"
      body="This sign-in was given a temporary password. Set your own before continuing."
      actions={null}>
      <PasswordChangeForm onChanged={() => router.replace(roleHome(isAdmin, brandId))} />
    </AuthRoom>
  );
}
