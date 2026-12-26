import { Image } from 'expo-image';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chip, ClosetButton } from '@/components/closet';
import { Field, ProgressLabel, StatusBlock } from '@/components/FormKit';
import { Closet, Type } from '@/constants/theme';
import { useFocusEffect, useRouter } from 'expo-router';

import { useAuth } from '@/features/auth/AuthContext';
import { confirmLogout } from '@/features/auth/confirmLogout';
import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  optionalEmail,
  optionalInstagram,
  optionalPhone,
  optionalPlace,
  optionalUrl,
} from '@/features/brands/profileFields';
import {
  fetchBrand,
  fetchBrandStats,
  pickCatalogImage,
  updateBrandProfile,
} from '@/features/catalog/api';
import { BRAND_CATEGORIES, type CatalogBrand } from '@/features/catalog/types';
import { Column, Columns, Fields, Line, Notice, PhotoCircle, PortalCard, PortalIcons, PortalPage, portalText, TextAction } from '@/features/portal/ui';

export default function BrandProfileScreen() {
  const router = useRouter();
  const { brandId, brandActive, profile, signOut } = useAuth();
  const [brand, setBrand] = useState<CatalogBrand | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [website, setWebsite] = useState('');
  const [instagram, setInstagram] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [removeCover, setRemoveCover] = useState(false);
  const [stats, setStats] = useState({ total: 0, active: 0 });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const loaded = useRef(false);

  const applyBrand = (next: CatalogBrand) => {
    setBrand(next);
    setName(next.name);
    setDescription(next.description ?? '');
    setCategory(next.category);
    setWebsite(next.website ?? '');
    setInstagram(next.instagram ?? '');
    setContactEmail(next.contactEmail ?? '');
    setPhone(next.phone ?? '');
    setCity(next.city ?? '');
    setCountry(next.country ?? '');
    setLogoUri(null);
    setCoverUri(null);
    setRemoveLogo(false);
    setRemoveCover(false);
  };

  const load = useCallback(async () => {
    if (!brandId || loaded.current) return;
    try {
      setError(null);
      const next = await fetchBrand(brandId);
      if (!next) {
        setBrand(null);
        return;
      }
      applyBrand(next);
      setStats(await fetchBrandStats(brandId));
      loaded.current = true;
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const save = async () => {
    if (!brandId || !name.trim()) {
      setError('Enter a brand name.');
      return;
    }
    const websiteResult = optionalUrl(website, 'website');
    const instagramResult = optionalInstagram(instagram);
    const emailResult = optionalEmail(contactEmail);
    const phoneResult = optionalPhone(phone);
    const cityResult = optionalPlace(city, 'City');
    const countryResult = optionalPlace(country, 'Country');
    const fieldError =
      websiteResult.error ||
      instagramResult.error ||
      emailResult.error ||
      phoneResult.error ||
      cityResult.error ||
      countryResult.error;
    if (fieldError) {
      setError(fieldError);
      return;
    }

    setBusy(true);
    setError(null);
    setSaved(null);
    setProgress(0);
    try {
      const next = await updateBrandProfile({
        brandId,
        name: name.trim(),
        description: description.trim() || null,
        category,
        website: websiteResult.value,
        instagram: instagramResult.value,
        contactEmail: emailResult.value,
        phone: phoneResult.value,
        city: cityResult.value,
        country: countryResult.value,
        logoUri,
        coverUri,
        removeLogo,
        removeCover,
        onProgress: setProgress,
      });
      applyBrand(next);
      setSaved('Profile saved.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    confirmLogout(() => {
      void signOut().then(() => router.replace('/sign-in'));
    });
  };

  const logoPreview = removeLogo ? null : logoUri || brand?.logoUrl;
  const coverPreview = removeCover ? null : coverUri || brand?.coverUrl;

  const changeCover = () =>
    void pickCatalogImage([16, 9]).then((uri) => {
      if (!uri) return;
      setCoverUri(uri);
      setRemoveCover(false);
    });
  const changeLogo = () =>
    void pickCatalogImage([1, 1]).then((uri) => {
      if (!uri) return;
      setLogoUri(uri);
      setRemoveLogo(false);
    });

  return (
    <PortalPage
      title="Brand profile"
      subtitle={brand ? `What shoppers see on your page. ${stats.total} products, ${stats.active} active.` : undefined}
      actions={
        brand ? (
          <>
            <ClosetButton
              label="Preview as shoppers see it"
              kind="quiet"
              compact
              icon={PortalIcons.eye}
              onPress={() => router.push({ pathname: '/brand/preview', params: { brandId } })}
            />
            <ClosetButton label="Save profile" kind="navy" compact busy={busy} onPress={() => void save()} />
          </>
        ) : null
      }>
      {loading ? <StatusBlock title="Loading profile" /> : null}
      {!loading && error && !brand ? (
        <StatusBlock title="Could not load profile" body={error} actionLabel="Try again" onAction={() => void load()} />
      ) : null}
      {!brandActive ? (
        <Notice title="This brand is inactive" body="Shoppers can’t see the catalog." />
      ) : null}

      {brand ? (
        <>
          {busy ? <ProgressLabel value={progress} /> : null}
          {saved ? <Text style={portalText.good}>{saved}</Text> : null}
          {error ? <Text style={portalText.error}>{error}</Text> : null}

          <View style={styles.cover}>
            <Image
              source={coverPreview ? { uri: coverPreview } : require('@/assets/images/closet/closet.jpg')}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition={coverPreview ? 'center' : { top: '24%', left: '50%' }}
            />
            <View pointerEvents="none" style={styles.coverFade} />
            <View style={styles.coverActions}>
              {coverPreview ? (
                <ClosetButton
                  label="Remove cover"
                  kind="navy"
                  compact
                  onPress={() => {
                    setCoverUri(null);
                    setRemoveCover(true);
                  }}
                />
              ) : null}
              <ClosetButton
                label={coverPreview ? 'Change cover' : 'Add a cover'}
                kind="navy"
                compact
                icon={PortalIcons.photo}
                onPress={changeCover}
              />
            </View>
            <View style={styles.coverWords}>
              <PhotoCircle uri={logoPreview} letter={name || 'B'} label="Change the logo" onPress={changeLogo} />
              <Text style={styles.coverName} numberOfLines={1}>
                {name}
              </Text>
            </View>
          </View>
          {logoPreview ? (
            <TextAction
              label="Remove logo"
              onPress={() => {
                setLogoUri(null);
                setRemoveLogo(true);
              }}
            />
          ) : null}

          <Columns>
            <Column flex={1.6}>
              <PortalCard>
                <Field label="Name" value={name} onChangeText={setName} />
                <Field label="Description" value={description} onChangeText={setDescription} multiline />
                <View style={styles.group}>
                  <Text style={portalText.label}>Category</Text>
                  <Line>
                    {BRAND_CATEGORIES.map((item) => (
                      <Chip
                        key={item}
                        label={item}
                        onIvory
                        on={category === item}
                        onPress={() => setCategory(category === item ? null : item)}
                      />
                    ))}
                  </Line>
                </View>
                <Fields>
                  <Field label="City" value={city} onChangeText={setCity} />
                  <Field label="Country" value={country} onChangeText={setCountry} />
                </Fields>
              </PortalCard>
            </Column>
            <Column>
              <PortalCard>
                <Field label="Website" value={website} onChangeText={setWebsite} autoCapitalize="none" autoCorrect={false} />
                <Field label="Instagram" value={instagram} onChangeText={setInstagram} autoCapitalize="none" autoCorrect={false} />
                <Field
                  label="Contact email"
                  value={contactEmail}
                  onChangeText={setContactEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                />
                <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
              </PortalCard>
              <PortalCard title="Your login" meta={profile?.email ?? undefined}>
                <PasswordChangeForm />
                <ClosetButton label="Log out" kind="quiet" onPress={logout} />
              </PortalCard>
            </Column>
          </Columns>
        </>
      ) : null}
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  cover: { minHeight: 230, overflow: 'hidden', justifyContent: 'space-between', borderRadius: 20, backgroundColor: Closet.navy },
  coverFade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: 'linear-gradient(180deg, rgba(17, 38, 74, 0) 30%, rgba(17, 38, 74, 0.85) 100%)',
  },
  coverActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10, padding: 18 },
  coverWords: { flexDirection: 'row', alignItems: 'center', gap: 20, padding: 24 },
  coverName: { flexShrink: 1, ...Type.display, color: Closet.ivory },
  group: { gap: 9 },
});
