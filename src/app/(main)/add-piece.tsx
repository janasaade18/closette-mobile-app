import { useRouter } from 'expo-router';

import GarmentClassificationScreen from '@/features/garmentClassification/screens/GarmentClassificationScreen';
import { goBackOr } from '@/lib/navigation';

export default function AddPieceRoute() {
  const router = useRouter();
  return (
    <GarmentClassificationScreen
      onBack={() => goBackOr(router, '/home')}
      onFixCutout={(garment) => router.replace({ pathname: '/fix-cutout', params: { garment } })}
    />
  );
}
