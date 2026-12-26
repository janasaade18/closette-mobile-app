import AddBrandScreen from '@/features/brands/screens/AddBrandScreen';
import { AdminShell } from '@/features/portal/PortalShell';

export default function AddBrandRoute() {
  return (
    <AdminShell live={false}>
      <AddBrandScreen />
    </AdminShell>
  );
}
