import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type TextInput, View } from 'react-native';

import { ClosetButton, ClosetField, ClosetPasswordField, CodeField } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import {
  type PostAuthRoute,
  resolvePostAuthRoute,
  useAuth,
} from '@/features/auth/AuthContext';
import { AuthRoom } from '@/features/auth/components/AuthRoom';
import { authErrorMessage } from '@/features/auth/userProfile';
import { supabase } from '@/lib/supabase';

interface SignUpScreenProps {
  /** Opens on the code step for this address, with a new code on its way. */
  confirmEmail?: string;
  onComplete?: (nextRoute: PostAuthRoute) => void;
  onSignIn?: () => void;
  onBack?: () => void;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function SignUpScreen({ confirmEmail, onComplete, onSignIn, onBack }: SignUpScreenProps) {
  const { signUp, refreshProfile } = useAuth();
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState(confirmEmail ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [needsCode, setNeedsCode] = useState(Boolean(confirmEmail));
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSignUp = async () => {
    if (loading) return;
    setError(null);
    setInfo(null);

    if (!displayName.trim()) {
      setError('Add a display name so Closette can greet you.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const result = await signUp({
        email,
        password,
        displayName,
      });
      if (result.needsEmailConfirmation) {
        setNeedsCode(true);
        setInfo(`We emailed a 6-digit code to ${email.trim()}.`);
        return;
      }
      onComplete?.(result.nextRoute);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async () => {
    if (loading) return;
    setError(null);
    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Enter the 6-digit code we emailed you.');
      return;
    }

    setLoading(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: cleaned,
        type: 'signup',
      });
      if (verifyError) {
        throw verifyError;
      }
      const loaded = await refreshProfile();
      onComplete?.(resolvePostAuthRoute(loaded));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resending || loading) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
      });
      if (resendError) {
        throw resendError;
      }
      setInfo(`Sent a fresh code to ${email.trim()}.`);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  const sentFor = useRef<string | null>(null);
  useEffect(() => {
    if (!confirmEmail || sentFor.current === confirmEmail) return;
    sentFor.current = confirmEmail;
    supabase.auth
      .resend({ type: 'signup', email: confirmEmail })
      .then(({ error: resendError }) => {
        if (resendError) setError(authErrorMessage(resendError));
        else setInfo('Your email isn’t confirmed yet, so we sent you a new code.');
      })
      .catch((err: unknown) => setError(authErrorMessage(err)));
  }, [confirmEmail]);

  const editDetails = () => {
    setNeedsCode(false);
    setCode('');
    setError(null);
    setInfo(null);
  };

  if (needsCode) {
    return (
      <AuthRoom
        title="Check your email"
        body={`We sent a 6-digit code to ${email.trim()}.`}
        onBack={loading ? undefined : editDetails}
        error={error}
        info={info}
        actions={
          <ClosetButton
            label="Verify email"
            busy={loading}
            onPress={() => {
              void handleVerifyCode();
            }}
          />
        }>
        <CodeField
          value={code}
          onChange={setCode}
          editable={!loading}
          onSubmit={() => {
            void handleVerifyCode();
          }}
        />
        <View style={styles.links}>
          <Pressable
            accessibilityRole="button"
            disabled={resending || loading}
            hitSlop={8}
            onPress={() => {
              void handleResendCode();
            }}>
            <Text style={styles.brass}>{resending ? 'Sending…' : 'Resend code'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={loading} hitSlop={8} onPress={editDetails}>
            <Text style={styles.brass}>Use a different email</Text>
          </Pressable>
        </View>
      </AuthRoom>
    );
  }

  return (
    <AuthRoom
      title="Create your account"
      body="Save your preferences and make Closette feel like yours."
      onBack={onBack}
      error={error}
      info={info}
      actions={
        <>
          <ClosetButton
            label="Create account"
            busy={loading}
            onPress={() => {
              void handleSignUp();
            }}
          />
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            hitSlop={6}
            onPress={onSignIn}
            style={styles.footer}>
            <Text style={styles.muted}>Already have an account?</Text>
            <Text style={styles.brass}>Sign in</Text>
          </Pressable>
        </>
      }>
      <ClosetField
        label="Display name"
        placeholder="What should we call you?"
        value={displayName}
        onChangeText={setDisplayName}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        blurOnSubmit={false}
        onSubmitEditing={() => emailRef.current?.focus()}
        editable={!loading}
      />
      <ClosetField
        ref={emailRef}
        label="Email"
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
        placeholder="At least 6 characters"
        value={password}
        onChangeText={setPassword}
        hidden={!showPassword}
        onToggle={() => setShowPassword((current) => !current)}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        blurOnSubmit={false}
        onSubmitEditing={() => confirmRef.current?.focus()}
        editable={!loading}
      />
      <ClosetPasswordField
        ref={confirmRef}
        label="Confirm password"
        placeholder="Type it again"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        hidden={!showPassword}
        onToggle={() => setShowPassword((current) => !current)}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={() => {
          void handleSignUp();
        }}
        editable={!loading}
      />
    </AuthRoom>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingTop: 8 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingVertical: 4 },
  muted: { ...Type.small, color: Closet.muted },
  brass: { ...Type.smallBold, color: Closet.brass },
});
