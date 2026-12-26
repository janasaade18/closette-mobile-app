import BrandAdminDetailScreen from '@/features/brands/screens/BrandAdminDetailScreen';
import { AdminShell } from '@/features/portal/PortalShell';

export default function BrandAdminDetailRoute() {
  return (
    <AdminShell live={false}>
      <BrandAdminDetailScreen />
    </AdminShell>
  );
}
