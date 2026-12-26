import { StatusBlock } from '@/components/FormKit';
import { useAuth } from '@/features/auth/AuthContext';
import { PortalCard, PortalPage } from '@/features/portal/ui';

export function InactiveBrandNotice() {
  const { signOut } = useAuth();
  return (
    <PortalPage title="Your catalog is off">
      <PortalCard>
        <StatusBlock
          title="This brand is inactive"
          body="An admin has turned this catalog off. You can open your profile, or log out until the brand is active again."
          actionLabel="Log out"
          onAction={() => void signOut()}
        />
      </PortalCard>
    </PortalPage>
  );
}
