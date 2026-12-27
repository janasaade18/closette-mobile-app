import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import FixCutoutScreen from '@/features/cutout/screens/FixCutoutScreen';
import { goBackOr } from '@/lib/navigation';

export default function FixCutoutRoute() {
  const router = useRouter();
  const { garment } = useLocalSearchParams<{ garment?: string }>();
  if (!garment) return <Redirect href="/home" />;
  return <FixCutoutScreen key={garment} garmentId={garment} onDone={() => goBackOr(router, '/home')} />;
}
