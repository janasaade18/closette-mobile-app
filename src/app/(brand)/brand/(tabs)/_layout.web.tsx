import { Slot } from 'expo-router';

import { BrandShell } from '@/features/portal/PortalShell';

export default function BrandTabsLayout() {
  return (
    <BrandShell>
      <Slot />
    </BrandShell>
  );
}
