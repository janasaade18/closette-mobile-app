import { Slot } from 'expo-router';

import { AdminShell } from '@/features/portal/PortalShell';

export default function AdminTabsLayout() {
  return (
    <AdminShell>
      <Slot />
    </AdminShell>
  );
}
