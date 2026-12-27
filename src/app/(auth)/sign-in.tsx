import { type Href, useRouter } from 'expo-router';

import SignInScreen from '@/features/auth/screens/SignInScreen';

export default function SignInRoute() {
  const router = useRouter();
  return (
    <SignInScreen
      onComplete={(nextRoute) => router.replace(nextRoute as Href)}
      onSignUp={() => router.replace('/sign-up')}
      onConfirmEmail={(email) =>
        router.push({ pathname: '/sign-up', params: { confirm: email } } as Href)
      }
      onForgotPassword={(email) =>
        router.push({
          pathname: '/forgot-password',
          params: email ? { email } : undefined,
        } as Href)
      }
    />
  );
}
