import ProductFormScreen from '@/features/brands/screens/ProductFormScreen';
import { BrandShell } from '@/features/portal/PortalShell';

export default function ProductFormRoute() {
  return (
    <BrandShell live={false}>
      <ProductFormScreen />
    </BrandShell>
  );
}
