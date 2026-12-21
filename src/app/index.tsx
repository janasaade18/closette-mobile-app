import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import { isPortal } from '@/features/auth/surface';
import { authErrorMessage } from '@/features/auth/userProfile';
import IntroCarouselScreen from '@/onboarding/screens/IntroCarouselScreen';
import SplashScreen from '@/onboarding/screens/SplashScreen';
import WelcomeScreen from '@/onboarding/screens/WelcomeScreen';

/** Module-level flag so the launch splash only plays once per app launch. */
let hasShownLaunchSplash = false;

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

  const handleSplashFinish = () => {
    hasShownLaunchSplash = true;
    setSplashDone(true);
  };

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
    return <SplashScreen onFinish={handleSplashFinish} />;
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={Colors.light.primary} />
      </View>
    );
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
        <Text style={styles.errorTitle}>Couldn&apos;t load your profile</Text>
        <Text style={styles.errorBody}>
          Check your connection and try again, or sign out to switch accounts.
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={retrying}
          onPress={() => {
            void handleRetryProfile();
          }}
          style={[styles.primaryBtn, retrying && styles.btnDisabled]}>
          {retrying ? (
            <ActivityIndicator color={Colors.light.onPrimary} />
          ) : (
            <Text style={styles.primaryBtnText}>Try again</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={retrying}
          onPress={() => {
            void handleSignOut();
          }}
          style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Sign out</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.centered}>
      <ActivityIndicator color={Colors.light.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.canvas,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: Colors.light.canvas,
    paddingHorizontal: PageGutter,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  errorTitle: {
    fontFamily: Typeface.display,
    fontSize: 24,
    color: Colors.light.primary,
    textAlign: 'center',
  },
  errorBody: {
    fontFamily: Typeface.body,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  primaryBtn: {
    width: '100%',
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    fontFamily: Typeface.display,
    fontSize: 16,
    color: Colors.light.onPrimary,
  },
  secondaryBtn: {
    width: '100%',
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 15,
    color: Colors.light.primary,
  },
});
