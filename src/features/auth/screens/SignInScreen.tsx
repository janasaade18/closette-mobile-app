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
import { type PostAuthRoute, useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';

interface SignInScreenProps {
  title?: string;
  subtitle?: string;
  variant?: 'app' | 'portal';
  onComplete?: (nextRoute: PostAuthRoute) => void;
  onSignUp?: () => void;
  onForgotPassword?: (email: string) => void;
  onPartnerApply?: () => void;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function SignInScreen({
  title = 'Welcome back',
  subtitle = 'Sign in to continue to your Closette.',
  variant = 'app',
  onComplete,
  onSignUp,
  onForgotPassword,
  onPartnerApply,
}: SignInScreenProps) {
  const { signIn } = useAuth();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const form = (
    <>
      <View style={[styles.header, portal && styles.portalHeader]}>
        <Text style={styles.brand}>CLOSETTE</Text>
      </View>

      <View style={[styles.content, portal && styles.portalContent]}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.subtitle, portal && styles.portalSubtitle]}>{subtitle}</Text>

        <Text style={[styles.label, portal && styles.portalLabel]}>Email</Text>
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
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => passwordRef.current?.focus()}
          editable={!loading}
        />

        <Text style={[styles.label, portal && styles.portalLabel]}>Password</Text>
        <View style={styles.passwordRow}>
          <TextInput
            ref={passwordRef}
            style={[styles.input, styles.passwordInput]}
            placeholder="Your password"
            placeholderTextColor={Colors.light.textSecondary}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="password"
            textContentType="password"
            returnKeyType="done"
            onSubmitEditing={() => {
              void handleSignIn();
            }}
            editable={!loading}
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword((current) => !current)}
            style={styles.eye}>
            <Text style={styles.eyeText}>{showPassword ? 'Hide' : 'Show'}</Text>
          </TouchableOpacity>
        </View>

        {onForgotPassword ? (
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.forgotButton}
            onPress={() => onForgotPassword(email.trim())}
            disabled={loading}>
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>
        ) : null}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={() => {
            void handleSignIn();
          }}
          activeOpacity={0.8}
          disabled={loading}>
          {loading ? (
            <ActivityIndicator color={Colors.light.background} />
          ) : (
            <Text style={styles.buttonText}>Sign In</Text>
          )}
        </TouchableOpacity>

        {onSignUp ? (
          <TouchableOpacity
            style={styles.signUpButton}
            onPress={onSignUp}
            activeOpacity={0.7}
            disabled={loading}>
            <Text style={styles.signUpText}>
              Don&#39;t have an account?{' '}
              <Text style={styles.signUpBold}>Sign Up</Text>
            </Text>
          </TouchableOpacity>
        ) : null}

        {onPartnerApply ? (
          <TouchableOpacity
            style={styles.signUpButton}
            onPress={onPartnerApply}
            activeOpacity={0.7}
            disabled={loading}>
            <Text style={styles.signUpText}>
              Want to sell on Closette?{' '}
              <Text style={styles.signUpBold}>Apply as a partner brand</Text>
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </>
  );

  if (portal) {
    return (
      <ScrollView
        style={styles.portalScreen}
        contentContainerStyle={styles.portalScroll}
        keyboardShouldPersistTaps="handled">
        <View style={styles.portalCard}>{form}</View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {form}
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
    paddingBottom: 32,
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
  portalScreen: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  portalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: PageGutter,
  },
  portalCard: {
    width: '100%',
    maxWidth: 420,
    padding: 28,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
  },
  portalHeader: {
    marginBottom: 20,
  },
  portalContent: {
    flex: 0,
  },
  portalSubtitle: {
    marginBottom: 20,
  },
  portalLabel: {
    marginTop: 14,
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
    marginBottom: 10,
    marginTop: 16,
  },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  passwordInput: { flex: 1 },
  eye: { minWidth: 44, alignItems: 'center' },
  eyeText: { fontFamily: Typeface.bodyStrong, color: Colors.light.text, fontSize: 13 },
  forgotButton: {
    alignSelf: 'flex-end',
    marginTop: 10,
    paddingVertical: 4,
  },
  forgotText: {
    fontSize: 13,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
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
  errorText: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Typeface.body,
    color: Colors.light.rust,
  },
  button: {
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.light.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: Colors.light.background,
    fontSize: 16,
    fontFamily: Typeface.display,
  },
  signUpButton: {
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  signUpText: {
    fontSize: 14,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
  signUpBold: {
    color: Colors.light.text,
    fontFamily: Typeface.bodyStrong,
  },
});
