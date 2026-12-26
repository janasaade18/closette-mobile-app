import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

/** Keep this trivial on native — complex splash worklets have blanked Expo Go. */
export function AnimatedSplashOverlay() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return null;
}
