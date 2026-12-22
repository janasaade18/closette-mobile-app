import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';

import { Field, PrimaryButton } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { submitBrandApplication } from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { PRODUCT_CATEGORIES } from '@/features/catalog/types';

export default function PartnerApplicationScreen() {
  const router = useRouter();
  const [brandName, setBrandName] = useState('');
  const [website, setWebsite] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  // Hidden spam-protection field; real visitors never fill this in.
  const [honeypot, setHoneypot] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const toggleCategory = (cat: string) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
    );
  };

  const handleSubmit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await submitBrandApplication({
        brandName,
        website,
        contactName,
        contactEmail,
        productCategories: categories,
        message,
        honeypot,
      });
      setSubmitted(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled">
      <Head>
        <title>Partner with Closette</title>
      </Head>
      <View style={styles.card}>
        <Text style={styles.wordmark}>CLOSETTE</Text>
        <Text style={styles.title}>Partner with Closette</Text>
        <Text style={styles.subtitle}>
          Apply to list your catalog in the Closette app and reach shoppers through Muse and See it on me.
        </Text>

        {submitted ? (
          <View style={styles.successBox}>
            <Text style={styles.successTitle}>Application received</Text>
            <Text style={styles.successBody}>
              Thanks, we&#39;ll review your application and email you.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/')}
              style={styles.backButton}>
              <Text style={styles.backButtonText}>Back to portal sign-in</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.form}>
            {/* Honeypot field hidden from people, left in the DOM for bots */}
            <View style={styles.honeypot} accessible={false} importantForAccessibility="no-hide-descendants">
              <TextInput
                value={honeypot}
                onChangeText={setHoneypot}
                autoComplete="off"
                placeholder="Leave blank"
              />
            </View>

            <Field
              label="Brand name"
              value={brandName}
              onChangeText={setBrandName}
              placeholder="Your brand"
            />
            <Field
              label="Website"
              value={website}
              onChangeText={setWebsite}
              placeholder="https://yourbrand.com"
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Field
              label="Contact name"
              value={contactName}
              onChangeText={setContactName}
              placeholder="Full name"
            />
            <Field
              label="Contact email"
              value={contactEmail}
              onChangeText={setContactEmail}
              placeholder="you@yourbrand.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.catGroup}>
              <Text style={styles.label}>Product categories</Text>
              <View style={styles.chips}>
                {PRODUCT_CATEGORIES.map((cat) => {
                  const on = categories.includes(cat);
                  return (
                    <Pressable
                      key={cat}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => toggleCategory(cat)}
                      style={[styles.chip, on && styles.chipOn]}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{cat}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Field
              label="Tell us about your brand (optional)"
              value={message}
              onChangeText={setMessage}
              placeholder="Catalog size, style, or anything you'd like us to know"
              multiline
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <PrimaryButton
              label={busy ? 'Submitting…' : 'Submit application'}
              disabled={busy}
              onPress={() => void handleSubmit()}
            />

            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace('/')}
              style={styles.signInLink}>
              <Text style={styles.signInLinkText}>
                Already a partner? <Text style={styles.signInBold}>Sign in</Text>
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.light.canvas },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: PageGutter,
    paddingVertical: 40,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    borderRadius: 28,
    padding: 32,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  wordmark: {
    fontFamily: Typeface.display,
    fontSize: 16,
    letterSpacing: 3,
    color: Colors.light.primary,
  },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: {
    fontFamily: Typeface.body,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.light.textSecondary,
    marginBottom: 8,
  },
  form: { gap: 14 },
  honeypot: {
    position: 'absolute',
    left: -9999,
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
  catGroup: { gap: 8 },
  label: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
  },
  chipOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  chipTextOn: { color: Colors.light.onPrimary },
  error: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  signInLink: { alignItems: 'center', paddingVertical: 8 },
  signInLinkText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  signInBold: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  successBox: {
    borderRadius: 20,
    padding: 24,
    backgroundColor: Colors.light.canvas,
    gap: 10,
    marginTop: 8,
  },
  successTitle: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  successBody: { fontFamily: Typeface.body, fontSize: 15, lineHeight: 22, color: Colors.light.primary },
  backButton: {
    alignSelf: 'flex-start',
    marginTop: 8,
    height: 42,
    paddingHorizontal: 18,
    borderRadius: 21,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.onPrimary },
});
