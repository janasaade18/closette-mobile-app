import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { ClosetButton, EmptyHangers, LoadingRoom } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import { isPortal } from '@/features/auth/surface';
import { authErrorMessage } from '@/features/auth/userProfile';
import FirstOpenScreen from '@/onboarding/screens/FirstOpenScreen';
import IntroCarouselScreen from '@/onboarding/screens/IntroCarouselScreen';
import SplashScreen from '@/onboarding/screens/SplashScreen';
import WelcomeScreen from '@/onboarding/screens/WelcomeScreen';

/** Module-level flag so the launch splash only plays once per app launch. */
let hasShownLaunchSplash = false;

/** Set once the first-open film has played on this phone. */
const FILM_SEEN_KEY = 'closette:first-open-film';

export default function IndexRoute() {
  const router = useRouter();
  const {
    session,
    profile,
    profileStatus,
    loading,
    isAdmin,
    brandId,
    refreshProfile,
    signOut,
  } = useAuth();

  const [splashDone, setSplashDone] = useState(hasShownLaunchSplash);
  /** `null` until we know whether the film has played before. */
  const [showFilm, setShowFilm] = useState<boolean | null>(hasShownLaunchSplash ? false : null);
  const [showingIntro, setShowingIntro] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!splashDone || loading || !session) {
      return;
    }
    if (profileStatus !== 'ready' || !profile) {
      return;
    }

    if (!isPortal && (isAdmin || brandId)) {
      router.replace('/portal-only');
      return;
    }

    if (profile.must_change_password) {
      router.replace('/change-password');
      return;
    }

    if (isAdmin || brandId) {
      router.replace(roleHome(isAdmin, brandId));
      return;
    }

    if (!profile.onboarding_completed_at) {
      router.replace('/onboarding');
      return;
    }

    router.replace('/home');
  }, [
    splashDone,
    loading,
    session,
    profile,
    profileStatus,
    isAdmin,
    brandId,
    router,
  ]);

  useEffect(() => {
    if (showFilm !== null) return;
    AsyncStorage.getItem(FILM_SEEN_KEY)
      .then((seen) => setShowFilm(!seen))
      .catch(() => setShowFilm(false));
  }, [showFilm]);

  const handleFilmFinish = () => {
    AsyncStorage.setItem(FILM_SEEN_KEY, '1').catch(() => undefined);
    handleSplashFinish();
  };

  // The same function every time, or a re-render would start the splash again.
  const handleSplashFinish = useCallback(() => {
    hasShownLaunchSplash = true;
    setSplashDone(true);
  }, []);

  const handleIntroDone = () => {
    router.push('/sign-up');
    setTimeout(() => {
      setShowingIntro(false);
    }, 400);
  };

  const handleRetryProfile = async () => {
    setRetrying(true);
    try {
      await refreshProfile();
    } finally {
      setRetrying(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      Alert.alert('Could not sign out', authErrorMessage(error));
    }
  };

  if (!splashDone) {
    if (showFilm) return <FirstOpenScreen onFinish={handleFilmFinish} />;
    return <SplashScreen waiting={showFilm === null} onFinish={handleSplashFinish} />;
  }

  if (loading) {
    return <LoadingRoom />;
  }

  if (!session) {
    if (showingIntro) {
      return (
        <IntroCarouselScreen
          onDone={handleIntroDone}
          onExit={() => setShowingIntro(false)}
        />
      );
    }
    return (
      <WelcomeScreen
        onGetStarted={() => setShowingIntro(true)}
        onSignIn={() => router.push('/sign-in')}
      />
    );
  }

  if (profileStatus === 'error' || profileStatus === 'missing') {
    return (
      <View style={styles.errorContainer}>
        <EmptyHangers count={3} lit={1} onNavy />
        <Text accessibilityRole="header" style={styles.errorTitle}>
          Couldn’t load your profile
        </Text>
        <Text style={styles.errorBody}>
          Your closet is safe. Check your internet and try again.
        </Text>
        <ClosetButton
          label="Try again"
          busy={retrying}
          onPress={() => {
            void handleRetryProfile();
          }}
          style={styles.wide}
        />
        <ClosetButton
          label="Sign out"
          kind="line"
          disabled={retrying}
          onPress={() => {
            void handleSignOut();
          }}
          style={styles.wide}
        />
      </View>
    );
  }

  return <LoadingRoom />;
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: PageGutter,
    ...Surface.room,
  },
  errorTitle: { ...Type.title, color: Closet.ivory, textAlign: 'center' },
  errorBody: { ...Type.body, color: Closet.muted, textAlign: 'center', marginBottom: 12 },
  wide: { alignSelf: 'stretch' },
});
