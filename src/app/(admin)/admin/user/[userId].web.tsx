import UserDetailScreen from '@/features/admin/screens/UserDetailScreen';
import { AdminShell } from '@/features/portal/PortalShell';

export default function UserDetailRoute() {
  return (
    <AdminShell live={false}>
      <UserDetailScreen />
    </AdminShell>
  );
}
