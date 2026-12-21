import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { COMPATIBLE_PHOTO } from '@/lib/photoPicker';
import { Colors, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { avatarImageUrl, uploadAvatar } from '@/features/catalog/api';
import OnboardingHeader from '@/onboarding/components/OnboardingHeader';
import PreferenceChip from '@/onboarding/components/PreferenceChip';
import PrimaryButton from '@/onboarding/components/PrimaryButton';
import { useOnboarding } from '@/onboarding/OnboardingContext';

const GENDERS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];
const AGE_RANGES = ['16-18', '19-24', '25-34', '35-44', '45+'];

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
  const [ageRange, setAgeRange] = useState(preferences.ageRange ?? '');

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
      ageRange: ageRange || undefined,
      gender: gender || undefined,
      preferredUnits: preferences.preferredUnits ?? 'Metric (cm / kg)',
    });
    onContinue();
  };

  const previewUri = pendingLocalUri ?? photoUri;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="dark" />
      <OnboardingHeader
        step={1}
        title="Let's meet you"
        subtitle="Name, gender, and city — Muse uses these from day one for weather and shop picks."
        onBack={onBack}
        onSignOut={onSignOut}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            {previewUri ? (
              <Image source={{ uri: previewUri }} style={styles.photo} />
            ) : (
              <View style={styles.camera}>
                <View style={styles.cameraBody} />
                <View style={styles.cameraLens} />
              </View>
            )}
            {uploadingPhoto ? (
              <View style={styles.uploadOverlay}>
                <ActivityIndicator color={Colors.light.onPrimary} />
              </View>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose profile photo"
            disabled={uploadingPhoto}
            style={styles.addPhoto}
            onPress={() => {
              void pickPhoto();
            }}>
            <Text style={styles.addPhotoText}>+</Text>
          </Pressable>
        </View>

        {uploadError ? (
          <View style={styles.uploadErrorRow}>
            <Text style={styles.errorText}>{uploadError}</Text>
            {pendingLocalUri ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void performUpload(pendingLocalUri);
                }}
                style={styles.retryBtn}>
                <Text style={styles.retryBtnText}>Retry upload</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.label}>Your name *</Text>
        <TextInput
          style={styles.input}
          placeholder="Layla"
          placeholderTextColor={Colors.light.textSecondary}
          value={name}
          onChangeText={(value) => {
            setName(value);
            if (nameError && value.trim()) {
              setNameError(null);
            }
          }}
          autoCapitalize="words"
        />
        {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}

        <Text style={styles.label}>City</Text>
        <TextInput
          style={styles.input}
          placeholder="Beirut"
          placeholderTextColor={Colors.light.textSecondary}
          value={location}
          onChangeText={setLocation}
        />

        <Text style={styles.label}>Gender</Text>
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

        <Text style={styles.label}>Age range</Text>
        <View style={styles.chips}>
          {AGE_RANGES.map((option) => (
            <PreferenceChip
              key={option}
              label={option}
              selected={ageRange === option}
              onPress={() => setAgeRange(option)}
            />
          ))}
        </View>
      </ScrollView>

      <PrimaryButton
        title={uploadingPhoto ? 'Uploading photo…' : 'Continue'}
        onPress={handleContinue}
        disabled={!trimmedName || uploadingPhoto}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.canvas,
    paddingHorizontal: 24,
    paddingTop: 54,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingBottom: 24,
    alignItems: 'stretch',
  },
  avatarWrap: {
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 14,
  },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: Colors.light.bubble,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: {
    width: 112,
    height: 112,
  },
  uploadOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(27, 58, 95, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: {
    width: 36,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBody: {
    width: 34,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.light.primary,
  },
  cameraLens: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: Colors.light.primary,
  },
  addPhoto: {
    position: 'absolute',
    right: 0,
    bottom: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.light.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoText: {
    fontSize: 20,
    lineHeight: 22,
    color: Colors.light.primary,
    fontFamily: Typeface.displayMedium,
  },
  uploadErrorRow: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: Colors.light.primary,
  },
  retryBtnText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
  },
  errorText: {
    color: Colors.light.rust,
    fontFamily: Typeface.body,
    fontSize: 13,
    marginTop: 6,
  },
  label: {
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 18,
    fontSize: 16,
    fontFamily: Typeface.body,
    color: Colors.light.text,
    backgroundColor: Colors.light.backgroundElement,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
