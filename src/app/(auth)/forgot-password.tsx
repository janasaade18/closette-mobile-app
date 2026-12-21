import { type Href, useLocalSearchParams, useRouter } from 'expo-router';

import ForgotPasswordScreen from '@/features/auth/screens/ForgotPasswordScreen';

export default function ForgotPasswordRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const initialEmail = typeof params.email === 'string' ? params.email : '';

  return (
    <ForgotPasswordScreen
      initialEmail={initialEmail}
      onComplete={(nextRoute) => router.replace(nextRoute as Href)}
      onBack={() => router.back()}
    />
  );
}
