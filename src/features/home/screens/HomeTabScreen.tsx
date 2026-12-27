import { useRouter } from 'expo-router';

import ClosetHomeScreen from './ClosetHomeScreen';

export default function HomeTabScreen() {
  const router = useRouter();
  return <ClosetHomeScreen onAddPiece={() => router.push('/add-piece')} />;
}
