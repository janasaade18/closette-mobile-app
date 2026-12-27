import AddUserScreen from '@/features/admin/screens/AddUserScreen';
import { AdminShell } from '@/features/portal/PortalShell';

export default function AddUserRoute() {
  return (
    <AdminShell live={false}>
      <AddUserScreen />
    </AdminShell>
  );
}
