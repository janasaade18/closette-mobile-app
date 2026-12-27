import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';

import { Chip, ClosetButton } from '@/components/closet';
import { Field } from '@/components/FormKit';
import { Closet, Type } from '@/constants/theme';
import { submitBrandApplication } from '@/features/admin/portalApi';
import { PortalDoor } from '@/features/auth/components/PortalDoor';
import { authErrorMessage } from '@/features/auth/userProfile';
import { PRODUCT_CATEGORIES } from '@/features/catalog/types';
import { portalText, TextAction } from '@/features/portal/ui';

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
    <PortalDoor
      formWidth={700}
      line="List your catalog in the app and reach shoppers through Muse and See it on me.">
      <Head>
        <title>Partner with Closette</title>
      </Head>
      <Text accessibilityRole="header" style={styles.title}>
        {submitted ? 'Application received' : 'Partner with Closette'}
      </Text>

      {submitted ? (
        <>
          <Text style={styles.body}>Thanks, we’ll review your application and email you.</Text>
          <ClosetButton
            label="Back to sign in"
            kind="navy"
            onPress={() => router.replace('/')}
            style={styles.submit}
          />
        </>
      ) : (
        <>
          {/* Hidden from people, left in the page for bots. */}
          <View style={styles.honeypot} accessible={false} importantForAccessibility="no-hide-descendants">
            <TextInput value={honeypot} onChangeText={setHoneypot} autoComplete="off" placeholder="Leave blank" />
          </View>

          <View style={styles.pair}>
            <View style={styles.half}>
              <Field label="Brand name" value={brandName} onChangeText={setBrandName} placeholder="Your brand" />
            </View>
            <View style={styles.half}>
              <Field
                label="Website"
                value={website}
                onChangeText={setWebsite}
                placeholder="https://yourbrand.com"
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <View style={styles.half}>
              <Field label="Contact name" value={contactName} onChangeText={setContactName} placeholder="Full name" />
            </View>
            <View style={styles.half}>
              <Field
                label="Contact email"
                value={contactEmail}
                onChangeText={setContactEmail}
                placeholder="you@yourbrand.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          <View style={styles.group}>
            <Text style={portalText.label}>Product categories</Text>
            <View style={styles.chips}>
              {PRODUCT_CATEGORIES.map((cat) => (
                <Chip
                  key={cat}
                  label={cat}
                  onIvory
                  on={categories.includes(cat)}
                  onPress={() => toggleCategory(cat)}
                />
              ))}
            </View>
          </View>

          <Field
            label="Tell us about your brand (optional)"
            value={message}
            onChangeText={setMessage}
            placeholder="How many products, your style, or anything you’d like us to know"
            multiline
          />

          {error ? <Text style={portalText.error}>{error}</Text> : null}

          <ClosetButton
            label={busy ? 'Submitting…' : 'Submit application'}
            kind="navy"
            disabled={busy}
            onPress={() => void handleSubmit()}
            style={styles.submit}
          />

          <View style={styles.chips}>
            <Text style={portalText.muted}>Already a partner?</Text>
            <TextAction label="Sign in" onPress={() => router.replace('/')} />
          </View>
        </>
      )}
    </PortalDoor>
  );
}

const styles = StyleSheet.create({
  title: { ...Type.display, color: Closet.ink },
  body: { ...Type.body, color: Closet.mutedInk },
  honeypot: { position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  half: { flexGrow: 1, flexBasis: 240 },
  group: { gap: 9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  submit: { alignSelf: 'flex-start', minWidth: 240 },
});
