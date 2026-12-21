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

interface SignUpScreenProps {
  onComplete?: (nextRoute: PostAuthRoute) => void;
  onSignIn?: () => void;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function SignUpScreen({ onComplete, onSignIn }: SignUpScreenProps) {
  const { signUp, refreshProfile } = useAuth();
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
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

        {needsCode ? (
          <View style={styles.content}>
            <Text style={styles.title}>Check your email</Text>
            <Text style={styles.subtitle}>
              Enter the 6-digit code we emailed to {email.trim()}.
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
                <Text style={styles.buttonText}>Verify email</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signInButton}
              onPress={() => {
                void handleResendCode();
              }}
              activeOpacity={0.7}
              disabled={resending || loading}>
              <Text style={styles.signInBold}>
                {resending ? 'Sending…' : 'Resend code'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signInButton}
              onPress={() => {
                setNeedsCode(false);
                setCode('');
                setError(null);
                setInfo(null);
              }}
              activeOpacity={0.7}
              disabled={loading}>
              <Text style={styles.signInText}>Use a different email</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.content}>
            <Text style={styles.title}>Create your account</Text>
            <Text style={styles.subtitle}>
              Save your preferences and make Closette feel like yours.
            </Text>

            <Text style={styles.label}>Display name</Text>
            <TextInput
              style={styles.input}
              placeholder="What should we call you?"
              placeholderTextColor={Colors.light.textSecondary}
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

            <Text style={styles.label}>Email</Text>
            <TextInput
              ref={emailRef}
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
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordRef.current?.focus()}
              editable={!loading}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              ref={passwordRef}
              style={styles.input}
              placeholder="Create a password"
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

            <Text style={styles.label}>Confirm password</Text>
            <TextInput
              ref={confirmRef}
              style={styles.input}
              placeholder="Confirm your password"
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
                void handleSignUp();
              }}
              editable={!loading}
            />

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide passwords' : 'Show passwords'}
              style={styles.toggleRow}
              onPress={() => setShowPassword((current) => !current)}>
              <Text style={styles.signInBold}>
                {showPassword ? 'Hide passwords' : 'Show passwords'}
              </Text>
            </TouchableOpacity>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            {info ? <Text style={styles.infoText}>{info}</Text> : null}

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => {
                void handleSignUp();
              }}
              activeOpacity={0.8}
              disabled={loading}>
              {loading ? (
                <ActivityIndicator color={Colors.light.background} />
              ) : (
                <Text style={styles.buttonText}>Create account</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signInButton}
              onPress={onSignIn}
              activeOpacity={0.7}
              disabled={loading}>
              <Text style={styles.signInText}>
                Already have an account?{' '}
                <Text style={styles.signInBold}>Sign In</Text>
              </Text>
            </TouchableOpacity>
          </View>
        )}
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
    marginBottom: 32,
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
    marginBottom: 20,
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
  signInButton: {
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  signInText: {
    fontSize: 14,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
  signInBold: {
    color: Colors.light.text,
    fontFamily: Typeface.bodyStrong,
  },
});
