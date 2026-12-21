import { useEffect } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Colors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { roleHome } from '@/features/auth/roleHome';
import { authErrorMessage } from '@/features/auth/userProfile';
import { useOnboarding } from '@/onboarding/OnboardingContext';
import AccentScreen from '@/onboarding/screens/AccentScreen';
import BasicInfoScreen from '@/onboarding/screens/BasicInfoScreen';
import DoneScreen from '@/onboarding/screens/DoneScreen';
import FitScreen from '@/onboarding/screens/FitScreen';
import OccasionPreferencesScreen from '@/onboarding/screens/OccasionPreferencesScreen';
import StylePreferencesScreen from '@/onboarding/screens/StylePreferencesScreen';

export default function OnboardingRoute() {
  const router = useRouter();
  const {
    session,
    profile,
    profileStatus,
    loading,
    isAdmin,
    brandId,
    signOut,
  } = useAuth();
  const { step, hydrated, setStep } = useOnboarding();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace('/');
      return;
    }
    if (profileStatus === 'ready' && profile) {
      if (profile.must_change_password) {
        router.replace('/change-password');
        return;
      }
      if (isAdmin || brandId) {
        router.replace(roleHome(isAdmin, brandId));
        return;
      }
      if (profile.onboarding_completed_at) {
        router.replace('/home');
      }
    }
  }, [loading, session, profile, profileStatus, isAdmin, brandId, router]);

  const confirmSignOut = () => {
    Alert.alert(
      'Sign out and start over?',
      'Your progress on this phone will stay saved if you sign back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => {
            void signOut()
              .then(() => {
                router.replace('/');
              })
              .catch((error) => {
                Alert.alert('Could not sign out', authErrorMessage(error));
              });
          },
        },
      ],
    );
  };

  if (loading || !session || !hydrated) {
    return (
      <View style={styles.waiting}>
        <ActivityIndicator color={Colors.light.primary} />
      </View>
    );
  }

  return (
    <>
      {step === 1 && (
        <BasicInfoScreen
          onBack={confirmSignOut}
          onSignOut={confirmSignOut}
          onContinue={() => setStep(2)}
        />
      )}
      {step === 2 && (
        <StylePreferencesScreen
          onBack={() => setStep(1)}
          onSignOut={confirmSignOut}
          onContinue={() => setStep(3)}
        />
      )}
      {step === 3 && (
        <FitScreen
          onBack={() => setStep(2)}
          onSignOut={confirmSignOut}
          onContinue={() => setStep(4)}
        />
      )}
      {step === 4 && (
        <OccasionPreferencesScreen
          onBack={() => setStep(3)}
          onSignOut={confirmSignOut}
          onContinue={() => setStep(5)}
        />
      )}
      {step === 5 && (
        <AccentScreen
          onBack={() => setStep(4)}
          onSignOut={confirmSignOut}
          onContinue={() => setStep(6)}
        />
      )}
      {step === 6 && (
        <DoneScreen
          onSignOut={confirmSignOut}
          onOpenCloset={() => router.replace('/home')}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  waiting: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.canvas,
  },
});
