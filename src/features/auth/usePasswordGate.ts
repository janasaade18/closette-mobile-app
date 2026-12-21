import { useEffect } from 'react';
import { useRouter } from 'expo-router';

import { useAuth } from './AuthContext';
import { isPortal } from './surface';

export function usePasswordGate() {
  const router = useRouter();
  const { loading, profile, isAdmin, brandId } = useAuth();

  useEffect(() => {
    if (loading || !profile?.must_change_password) {
      return;
    }
    if (!isPortal && (isAdmin || brandId)) {
      router.replace('/portal-only');
      return;
    }
    router.replace('/change-password');
  }, [loading, profile?.must_change_password, isAdmin, brandId, router]);
}
