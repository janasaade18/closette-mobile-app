import { type ComponentRef, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import {
  type PostAuthRoute,
  resolvePostAuthRoute,
  useAuth,
} from '@/features/auth/AuthContext';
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

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.brand}>CLOSETTE</Text>
        </View>

        {step === 'email' ? (
          <View style={styles.content}>
            <Text style={styles.title}>Reset your password</Text>
            <Text style={styles.subtitle}>
              Enter your email and we&apos;ll send a 6-digit code to reset your password.
            </Text>

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="Your email"
              placeholderTextColor={Colors.light.textSecondary}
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

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => {
                void handleSendCode();
              }}
              activeOpacity={0.8}
              disabled={loading}>
              {loading ? (
                <ActivityIndicator color={Colors.light.background} />
              ) : (
                <Text style={styles.buttonText}>Send code</Text>
              )}
            </TouchableOpacity>

            {onBack ? (
              <TouchableOpacity
                style={styles.linkButton}
                onPress={onBack}
                disabled={loading}>
                <Text style={styles.linkText}>Back to Sign In</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {step === 'code' ? (
          <View style={styles.content}>
            <Text style={styles.title}>Enter your code</Text>
            <Text style={styles.subtitle}>
              Check {email.trim()} for the 6-digit recovery code.
            </Text>

            <Text style={styles.label}>6-digit code</Text>
            <TextInput
              style={[styles.input, styles.codeInput]}
              placeholder="123456"
              placeholderTextColor={Colors.light.textSecondary}
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleVerifyCode();
              }}
              editable={!loading}
            />

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            {info ? <Text style={styles.infoText}>{info}</Text> : null}

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => {
                void handleVerifyCode();
              }}
              activeOpacity={0.8}
              disabled={loading}>
              {loading ? (
                <ActivityIndicator color={Colors.light.background} />
              ) : (
                <Text style={styles.buttonText}>Verify code</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.linkButton}
              onPress={() => {
                void handleResendCode();
              }}
              disabled={resending || loading}>
              <Text style={styles.linkBold}>
                {resending ? 'Sending…' : 'Resend code'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.linkButton}
              onPress={() => {
                setStep('email');
                setCode('');
                setError(null);
                setInfo(null);
              }}
              disabled={loading}>
              <Text style={styles.linkText}>Change email</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {step === 'password' ? (
          <View style={styles.content}>
            <Text style={styles.title}>Choose a new password</Text>
            <Text style={styles.subtitle}>
              Pick a new password for your Closette account.
            </Text>

            <Text style={styles.label}>New password</Text>
            <TextInput
              style={styles.input}
              placeholder="At least 6 characters"
              placeholderTextColor={Colors.light.textSecondary}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => confirmRef.current?.focus()}
              editable={!loading}
            />

            <Text style={styles.label}>Confirm new password</Text>
            <TextInput
              ref={confirmRef}
              style={styles.input}
              placeholder="Confirm your new password"
              placeholderTextColor={Colors.light.textSecondary}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleSetPassword();
              }}
              editable={!loading}
            />

            <TouchableOpacity
              accessibilityRole="button"
              style={styles.toggleRow}
              onPress={() => setShowPassword((current) => !current)}>
              <Text style={styles.linkBold}>
                {showPassword ? 'Hide passwords' : 'Show passwords'}
              </Text>
            </TouchableOpacity>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => {
                void handleSetPassword();
              }}
              activeOpacity={0.8}
              disabled={loading}>
              {loading ? (
                <ActivityIndicator color={Colors.light.background} />
              ) : (
                <Text style={styles.buttonText}>Save new password</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: PageGutter,
    paddingTop: 54,
    paddingBottom: 36,
  },
  header: {
    alignItems: 'center',
    marginBottom: 36,
  },
  brand: {
    fontSize: 18,
    fontFamily: Typeface.display,
    letterSpacing: 5,
    color: Colors.light.text,
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: Typeface.display,
    color: Colors.light.text,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontFamily: Typeface.body,
    color: Colors.light.text,
    marginBottom: 8,
    marginTop: 14,
  },
  input: {
    height: 54,
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: 16,
    fontFamily: Typeface.body,
    color: Colors.light.text,
    backgroundColor: Colors.light.backgroundElement,
  },
  codeInput: {
    letterSpacing: 8,
    textAlign: 'center',
    fontSize: 22,
    fontFamily: Typeface.display,
  },
  toggleRow: {
    alignSelf: 'flex-end',
    marginTop: 10,
    paddingVertical: 4,
  },
  errorText: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Typeface.body,
    color: Colors.light.rust,
  },
  infoText: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Typeface.body,
    color: Colors.light.primary,
  },
  button: {
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.light.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: Colors.light.background,
    fontSize: 16,
    fontFamily: Typeface.display,
  },
  linkButton: {
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  linkText: {
    fontSize: 14,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
  linkBold: {
    fontSize: 14,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.text,
  },
});
