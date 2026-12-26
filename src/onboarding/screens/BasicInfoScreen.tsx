import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { ClosetField } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { avatarImageUrl, uploadAvatar } from '@/features/catalog/api';
import { COMPATIBLE_PHOTO } from '@/lib/photoPicker';
import OnboardingStep from '@/onboarding/components/OnboardingStep';
import PreferenceChip from '@/onboarding/components/PreferenceChip';
import { useOnboarding } from '@/onboarding/OnboardingContext';

const GENDERS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];

interface BasicInfoScreenProps {
  onContinue: () => void;
  onBack?: () => void;
  onSignOut?: () => void;
}

function resolveDisplayName(
  preferencesName: string | undefined,
  profileName: string | null | undefined,
  metadataName: unknown,
) {
  if (preferencesName?.trim()) return preferencesName.trim();
  if (profileName?.trim()) return profileName.trim();
  if (typeof metadataName === 'string' && metadataName.trim()) {
    return metadataName.trim();
  }
  return '';
}

export default function BasicInfoScreen({
  onContinue,
  onBack,
  onSignOut,
}: BasicInfoScreenProps) {
  const { profile, user } = useAuth();
  const { preferences, saveStep } = useOnboarding();
  const [name, setName] = useState(
    resolveDisplayName(
      preferences.name,
      profile?.display_name,
      user?.user_metadata?.display_name,
    ),
  );
  const [location, setLocation] = useState(preferences.location ?? '');
  const [photoUri, setPhotoUri] = useState(
    preferences.photoUri ?? avatarImageUrl(profile?.photo_url ?? null) ?? undefined,
  );
  const [pendingLocalUri, setPendingLocalUri] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [gender, setGender] = useState(preferences.gender ?? '');

  const performUpload = async (localUri: string) => {
    if (!user?.id) {
      setUploadError('Sign in again to upload your photo.');
      return;
    }
    setPendingLocalUri(localUri);
    setUploadingPhoto(true);
    setUploadError(null);
    try {
      const path = await uploadAvatar({ userId: user.id, uri: localUri });
      const publicUrl = avatarImageUrl(path);
      if (!publicUrl) {
        throw new Error('Could not resolve uploaded photo URL.');
      }
      setPhotoUri(`${publicUrl}?v=${Date.now()}`);
      setPendingLocalUri(null);
    } catch (error) {
      setUploadError(authErrorMessage(error));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const pickPhoto = async () => {
    if (uploadingPhoto) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      ...COMPATIBLE_PHOTO,
    });

    if (!result.canceled && result.assets[0]) {
      await performUpload(result.assets[0].uri);
    }
  };

  const trimmedName = name.trim();

  const handleContinue = () => {
    if (!trimmedName) {
      setNameError('Enter your name to continue.');
      return;
    }
    if (uploadingPhoto) {
      return;
    }
    setNameError(null);
    saveStep(2, {
      name: trimmedName,
      location: location.trim() || undefined,
      photoUri,
      gender: gender || undefined,
      preferredUnits: preferences.preferredUnits ?? 'Metric (cm / kg)',
    });
    onContinue();
  };

  const previewUri = pendingLocalUri ?? photoUri;

  return (
    <OnboardingStep
      step={1}
      title="Let’s get to know you"
      subtitle="Muse uses these from day one for weather and shop picks."
      action={uploadingPhoto ? 'Uploading photo…' : 'Continue'}
      onAction={handleContinue}
      actionDisabled={!trimmedName || uploadingPhoto}
      onBack={onBack}
      onSignOut={onSignOut}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose profile photo"
        disabled={uploadingPhoto}
        onPress={() => {
          void pickPhoto();
        }}
        style={styles.photoRow}>
        <View style={styles.avatar}>
          {previewUri ? (
            <Image source={{ uri: previewUri }} style={styles.photo} />
          ) : (
            <SymbolView
              name={{ ios: 'camera', android: 'add_a_photo', web: 'add_a_photo' }}
              size={26}
              tintColor={Closet.brassLight}
            />
          )}
          {uploadingPhoto ? (
            <View style={styles.uploadOverlay}>
              <ActivityIndicator color={Closet.ivory} />
            </View>
          ) : null}
        </View>
        <Text style={styles.photoText}>{previewUri ? 'Change photo' : 'Choose profile photo'}</Text>
      </Pressable>

      {uploadError ? (
        <View style={styles.uploadErrorRow}>
          <Text style={styles.errorText}>{uploadError}</Text>
          {pendingLocalUri ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                void performUpload(pendingLocalUri);
              }}>
              <Text style={styles.photoText}>Try again</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.fields}>
        <ClosetField
          label="Your name"
          placeholder="Layla"
          value={name}
          onChangeText={(value) => {
            setName(value);
            if (nameError && value.trim()) {
              setNameError(null);
            }
          }}
          autoCapitalize="words"
          error={nameError}
        />
        <ClosetField label="City" placeholder="Beirut" value={location} onChangeText={setLocation} />
        <View style={styles.gender}>
          <Text style={styles.genderTitle}>Gender</Text>
          <View style={styles.chips}>
            {GENDERS.map((option) => (
              <PreferenceChip
                key={option}
                label={option}
                selected={gender === option}
                onPress={() => setGender(option)}
              />
            ))}
          </View>
        </View>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 16, alignSelf: 'flex-start' },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: Closet.panel,
    borderWidth: 1.5,
    borderColor: Closet.brass,
  },
  photo: { width: 84, height: 84 },
  uploadOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.scrim,
  },
  photoText: { ...Type.label, color: Closet.brass },
  uploadErrorRow: { gap: 8, marginTop: 12 },
  errorText: { ...Type.small, color: Closet.rust },
  fields: { gap: 22, marginTop: 24 },
  gender: { gap: 12 },
  genderTitle: { ...Type.headingSmall, color: Closet.ivory },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
