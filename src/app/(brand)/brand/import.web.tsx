import BrandImportProductsScreen from '@/features/brands/screens/BrandImportProductsScreen.web';
import { BrandShell } from '@/features/portal/PortalShell';

export default function BrandImportProductsRoute() {
  return (
    <BrandShell live={false}>
      <BrandImportProductsScreen />
    </BrandShell>
  );
}
