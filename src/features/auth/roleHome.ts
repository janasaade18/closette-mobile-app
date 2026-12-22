import { isPortal } from '@/features/auth/surface';

export function roleHome(isAdmin: boolean, brandId: string | null) {
  if (isPortal) {
    if (isAdmin) return '/admin/dashboard' as const;
    if (brandId) return '/brand/dashboard' as const;
    return '/get-the-app' as const;
  }
  if (isAdmin || brandId) return '/portal-only' as const;
  return '/home' as const;
}
