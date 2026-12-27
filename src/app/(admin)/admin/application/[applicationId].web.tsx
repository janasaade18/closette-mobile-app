import AdminApplicationDetailScreen from '@/features/admin/screens/AdminApplicationDetailScreen.web';
import { AdminShell } from '@/features/portal/PortalShell';

export default function AdminApplicationDetailRoute() {
  return (
    <AdminShell live={false}>
      <AdminApplicationDetailScreen />
    </AdminShell>
  );
}
