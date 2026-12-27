import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type TextInput, View } from 'react-native';

import { ClosetButton, ClosetField, ClosetPasswordField, CodeField } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import {
  type PostAuthRoute,
  resolvePostAuthRoute,
  useAuth,
} from '@/features/auth/AuthContext';
import { AuthRoom } from '@/features/auth/components/AuthRoom';
import { isPortal } from '@/features/auth/surface';
import { authErrorMessage } from '@/features/auth/userProfile';
import { supabase } from '@/lib/supabase';

interface ForgotPasswordScreenProps {
  initialEmail?: string;
  onComplete?: (nextRoute: PostAuthRoute) => void;
  onBack?: () => void;
}

type ResetStep = 'email' | 'code' | 'password';

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function ForgotPasswordScreen({
  initialEmail = '',
  onComplete,
  onBack,
}: ForgotPasswordScreenProps) {
  const { refreshProfile } = useAuth();
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [step, setStep] = useState<ResetStep>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSendCode = async () => {
    if (loading) return;
    setError(null);
    setInfo(null);

    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
      );
      if (resetError) {
        throw resetError;
      }
      setStep('code');
      setInfo(`We sent a 6-digit code to ${email.trim()}.`);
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
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
      );
      if (resetError) {
        throw resetError;
      }
      setInfo(`Sent a fresh code to ${email.trim()}.`);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  const handleVerifyCode = async () => {
    if (loading) return;
    setError(null);
    setInfo(null);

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
        type: 'recovery',
      });
      if (verifyError) {
        throw verifyError;
      }
      setStep('password');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSetPassword = async () => {
    if (loading) return;
    setError(null);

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
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) {
        throw updateError;
      }
      const loaded = await refreshProfile();
      onComplete?.(resolvePostAuthRoute(loaded));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const mainButton = isPortal ? 'navy' : 'brass';

  if (step === 'email') {
    return (
      <AuthRoom
        title="Reset your password"
        body="Enter your email and we’ll send you a code to set a new one."
        onBack={onBack}
        error={error}
        actions={
          <>
            <ClosetButton
              label="Send code"
              kind={mainButton}
              busy={loading}
              onPress={() => {
                void handleSendCode();
              }}
            />
            {onBack ? (
              <Pressable accessibilityRole="button" disabled={loading} onPress={onBack} style={styles.back}>
                <Text style={styles.backText}>Back to sign in</Text>
              </Pressable>
            ) : null}
          </>
        }>
        <ClosetField
          label="Email"
          onIvory={isPortal}
          placeholder="Your email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="done"
          onSubmitEditing={() => {
            void handleSendCode();
          }}
          editable={!loading}
        />
      </AuthRoom>
    );
  }

  if (step === 'code') {
    const changeEmail = () => {
      setStep('email');
      setCode('');
      setError(null);
      setInfo(null);
    };
    return (
      <AuthRoom
        title="Check your email"
        body={`Enter the 6-digit code we sent to ${email.trim()}.`}
        onBack={loading ? undefined : changeEmail}
        error={error}
        info={info}
        actions={
          <ClosetButton
            label="Verify code"
            kind={mainButton}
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
          onIvory={isPortal}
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
            <Text style={styles.link}>{resending ? 'Sending…' : 'Resend code'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={loading} hitSlop={8} onPress={changeEmail}>
            <Text style={styles.link}>Use a different email</Text>
          </Pressable>
        </View>
      </AuthRoom>
    );
  }

  return (
    <AuthRoom
      title="Choose a new password"
      body="Pick a new password for your Closette account."
      error={error}
      actions={
        <ClosetButton
          label="Save new password"
          kind={mainButton}
          busy={loading}
          onPress={() => {
            void handleSetPassword();
          }}
        />
      }>
      <ClosetPasswordField
        label="New password"
        onIvory={isPortal}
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
        label="Confirm new password"
        onIvory={isPortal}
        placeholder="Type it again"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        hidden={!showPassword}
        onToggle={() => setShowPassword((current) => !current)}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={() => {
          void handleSetPassword();
        }}
        editable={!loading}
      />
    </AuthRoom>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingTop: 8 },
  link: { ...Type.smallBold, color: isPortal ? Closet.brassInk : Closet.brass },
  back: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  backText: { ...Type.label, color: isPortal ? Closet.brassInk : Closet.brass },
});
