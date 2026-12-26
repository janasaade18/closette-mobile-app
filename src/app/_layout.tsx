import {
  Fredoka_300Light,
  Fredoka_400Regular,
} from '@expo-google-fonts/fredoka';
import {
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
} from '@expo-google-fonts/nunito';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Closet } from '@/constants/theme';
import { AuthProvider } from '@/features/auth/AuthContext';
import { EventReminderSync, NotificationRouter } from '@/features/notifications';
import { CartProvider } from '@/features/orders/CartContext';
import { OnboardingProvider } from '@/onboarding/OnboardingContext';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Navy behind every screen, so nothing flashes white between two of them. */
const closetTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Closet.brass,
    background: Closet.navy,
    card: Closet.night,
    text: Closet.ivory,
    border: Closet.edge,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fredoka_300Light,
    Fredoka_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  const ready = fontsLoaded || Boolean(fontError);

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <ThemeProvider value={closetTheme}>
      <StatusBar style="light" />
      <AnimatedSplashOverlay />
      <AuthProvider>
        <CartProvider>
          <OnboardingProvider>
            <NotificationRouter />
            <EventReminderSync />
            <Stack screenOptions={{ headerShown: false }} />
          </OnboardingProvider>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
