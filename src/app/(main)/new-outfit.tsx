import { useRouter } from 'expo-router';

import NewOutfitScreen from '@/features/outfitBuilder/screens/NewOutfitScreen';
import { goBackOr } from '@/lib/navigation';

export default function NewOutfitRoute() {
  const router = useRouter();
  return (
    <NewOutfitScreen
      onDone={() => goBackOr(router, '/closet')}
      onAddPiece={() => router.replace('/add-piece')}
    />
  );
}
