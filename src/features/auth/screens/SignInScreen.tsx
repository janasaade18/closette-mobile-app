import { Image } from 'expo-image';
import { type ComponentRef, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClosetButton, ClosetField, ClosetPasswordField, Wordmark } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { type PostAuthRoute, useAuth } from '@/features/auth/AuthContext';
import { AuthRoom } from '@/features/auth/components/AuthRoom';
import { authErrorMessage } from '@/features/auth/userProfile';

interface SignInScreenProps {
  /** Title and subtitle show on the portal only. */
  title?: string;
  subtitle?: string;
  variant?: 'app' | 'portal';
  onComplete?: (nextRoute: PostAuthRoute) => void;
  onSignUp?: () => void;
  onForgotPassword?: (email: string) => void;
  /** They signed up but never entered the code we emailed. */
  onConfirmEmail?: (email: string) => void;
  onPartnerApply?: () => void;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function SignInScreen({
  title = 'Portal sign in',
  subtitle = 'For partner brands and the Closette team.',
  variant = 'app',
  onComplete,
  onSignUp,
  onForgotPassword,
  onConfirmEmail,
  onPartnerApply,
}: SignInScreenProps) {
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const portal = variant === 'portal';

  const handleSignIn = async () => {
    if (loading) return;
    setError(null);

    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setLoading(true);
    try {
      const nextRoute = await signIn({ email, password });
      onComplete?.(nextRoute);
    } catch (err) {
      const unconfirmed = err instanceof Error && /email not confirmed/i.test(err.message);
      if (unconfirmed && onConfirmEmail) {
        onConfirmEmail(email.trim());
        return;
      }
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const fields = (
    <>
      <ClosetField
        label="Email"
        onIvory={portal}
        placeholder="Your email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        blurOnSubmit={false}
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!loading}
      />
      <ClosetPasswordField
        ref={passwordRef}
        label="Password"
        onIvory={portal}
        placeholder="Your password"
        value={password}
        onChangeText={setPassword}
        autoComplete="password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={() => {
          void handleSignIn();
        }}
        editable={!loading}
      />
      {onForgotPassword && !portal ? (
        <TextLink
          label="Forgot password?"
          ivory={portal}
          disabled={loading}
          onPress={() => onForgotPassword(email.trim())}
        />
      ) : null}
    </>
  );

  if (portal) {
    return (
      <AuthRoom
        title={title}
        body={subtitle}
        error={error}
        actions={
          <>
            <ClosetButton
              label="Sign in"
              kind="navy"
              busy={loading}
              onPress={() => {
                void handleSignIn();
              }}
            />
            <View style={styles.portalLinks}>
              {onForgotPassword ? (
                <TextLink
                  label="Forgot password?"
                  ivory
                  disabled={loading}
                  onPress={() => onForgotPassword(email.trim())}
                />
              ) : null}
              {onPartnerApply ? (
                <TextLink label="Apply as a partner brand" ivory disabled={loading} onPress={onPartnerApply} />
              ) : null}
            </View>
          </>
        }>
        {fields}
      </AuthRoom>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.room} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.photo}>
          <Image
            source={require('@/assets/images/closet/closet.jpg')}
            style={styles.photoImage}
            contentFit="cover"
            contentPosition={{ top: '36%', left: '50%' }}
          />
          <View style={styles.photoFade} />
        </View>
        <Wordmark size={48} style={styles.wordmark} />
        <View style={styles.form}>
          {fields}
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>
          <ClosetButton
            label="Sign in"
            busy={loading}
            onPress={() => {
              void handleSignIn();
            }}
          />
          {onSignUp ? (
            <ClosetButton label="Create an account" kind="line" disabled={loading} onPress={onSignUp} />
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TextLink({
  label,
  onPress,
  ivory,
  disabled,
}: {
  label: string;
  onPress: () => void;
  ivory: boolean;
  disabled: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} hitSlop={8} onPress={onPress} style={styles.link}>
      <Text style={[Type.smallBold, { color: ivory ? Closet.brassInk : Closet.brass }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  portalLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  room: { flex: 1, ...Surface.room },
  scroll: { flexGrow: 1 },
  photo: { height: 280 },
  photoImage: { width: '100%', height: '100%' },
  photoFade: {
    position: 'absolute',
    top: 80,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundImage: 'linear-gradient(180deg, rgba(20, 43, 82, 0) 0%, #142B52 96%)',
  },
  wordmark: { marginTop: -18, textAlign: 'center' },
  form: { paddingHorizontal: PageGutter, paddingTop: 24, gap: 14 },
  error: { ...Type.small, color: Closet.rust },
  link: { alignSelf: 'flex-end', paddingVertical: 2 },
  actions: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: 12,
    paddingHorizontal: PageGutter,
    paddingTop: 24,
  },
});
