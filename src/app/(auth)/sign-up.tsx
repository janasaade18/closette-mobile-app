import { type Href, useRouter } from 'expo-router';

import SignUpScreen from '@/features/auth/screens/SignUpScreen';

export default function SignUpRoute() {
  const router = useRouter();
  return (
    <SignUpScreen
      onComplete={(nextRoute) => router.replace(nextRoute as Href)}
      onSignIn={() => router.replace('/sign-in')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
    />
  );
}
