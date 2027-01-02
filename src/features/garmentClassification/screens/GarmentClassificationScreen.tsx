import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COMPATIBLE_PHOTO, unreadablePhotoMessage } from '@/lib/photoPicker';
import {
  Chip,
  ClosetButton,
  HookLoader,
  IconButton,
  Icons,
  LitBox,
  TopBar,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { OutfitSheet } from '@/features/calendar/components/SheetKit';
import { DEFAULT_FIT, FITS, fitLabel, hasFit, type GarmentFit } from '@/features/closet/fit';
import { cutoutTips, needsNewPhoto, newSaveId, saveGarmentToCloset } from '@/features/closet/services/closetApi';
import {
  PATTERN_OPTIONS,
  TEXTURE_OPTIONS,
  GarmentBadLightingError,
  analyzeGarmentPhoto,
  badLightTitle,
  displayName,
  fetchGarmentTaxonomy,
  lightingSeverity,
  refusalCopy,
  statusCopy,
  submitGarmentCorrection,
  type GarmentAlternative,
  type GarmentAppearanceResult,
  type GarmentAnalyzeResult,
  type GarmentLightingResult,
  type GarmentTaxonomyGroup,
} from '@/features/garmentClassification/services/garmentClassificationApi';
import {
  FAMILY_ORDER,
  familySwatch,
  readColor,
  readGarmentColors,
  shadeLabel,
  withFamily,
  type ColorFamily,
} from '@/features/closet/utils/colorFamilies';
import {
  UNKNOWN_PATTERN_COPY,
  UNKNOWN_TEXTURE_COPY,
} from '@/features/closet/utils/closetOrganize';

/**
 * JPEG quality for garment photos. The server shrinks them to 2048 px and saves
 * the cutout at 1280 px, so 0.6 looks the same as 0.8 there, and the file the
 * phone has to send is about 40% smaller.
 */
const GARMENT_PHOTO_QUALITY = 0.6;

type DetectedColor = NonNullable<GarmentAppearanceResult['garments'][number]['color']>;

/** The detected color, moved to another family if the user picked one. */
function confirmedColor(detected: DetectedColor | null, family: ColorFamily | null) {
  const colors = readGarmentColors(detected);
  if (!family) {
    return colors;
  }
  return {
    ...(colors ?? {}),
    primary: withFamily(colors?.primary, family),
    // The family can't be both the main color and an extra one.
    secondary: (colors?.secondary ?? []).filter((color) => color.family !== family),
  };
}

/** The detected pattern or texture, replaced (with full confidence) if the user changed it. */
function confirmedLabel(
  detected: { primary: string; confidence: number } | null,
  edited: string | null,
) {
  if (!edited || edited === detected?.primary) {
    return detected;
  }
  return { primary: edited, confidence: 1 };
}

function lookPatternCopy(id: string | null | undefined) {
  const trimmed = id?.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') return UNKNOWN_PATTERN_COPY;
  return displayName(trimmed);
}

function lookTextureCopy(id: string | null | undefined) {
  const trimmed = id?.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') return UNKNOWN_TEXTURE_COPY;
  return displayName(trimmed);
}

type Detail = 'category' | 'type' | 'pattern' | 'texture';

interface GarmentClassificationScreenProps {
  onBack?: () => void;
  /** Opens the piece that was just saved in "Fix cutout". */
  onFixCutout?: (garmentId: string) => void;
}

const FALLBACK_GROUPS: GarmentTaxonomyGroup[] = [
  {
    id: 'tops',
    name: 'Tops',
    types: ['t-shirt', 'shirt', 'polo', 'blouse', 'sweater', 'hoodie', 'tank-top', 'sweatshirt'],
  },
  {
    id: 'bottoms',
    name: 'Bottoms',
    types: ['jeans', 'trousers', 'chinos', 'shorts', 'skirt', 'leggings'],
  },
  {
    id: 'one-piece',
    name: 'One-piece',
    types: ['dress', 'jumpsuit', 'romper'],
  },
  {
    id: 'outerwear',
    name: 'Outerwear',
    types: ['jacket', 'coat', 'blazer', 'trench-coat', 'raincoat'],
  },
  {
    id: 'footwear',
    name: 'Footwear',
    types: ['sneakers', 'boots', 'sandals', 'formal-shoes', 'flats', 'heels'],
  },
  {
    id: 'accessories',
    name: 'Accessories',
    types: ['hat', 'scarf', 'belt', 'bag', 'gloves', 'necklace', 'earrings', 'other-accessories'],
  },
];

export default function GarmentClassificationScreen({
  onBack,
  onFixCutout,
}: GarmentClassificationScreenProps) {
  const insets = useSafeAreaInsets();
  /** Which list is open to change what Closette read. */
  const [editing, setEditing] = useState<Detail | null>(null);
  const { user } = useAuth();
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [lighting, setLighting] = useState<GarmentLightingResult | null>(null);
  const [result, setResult] = useState<GarmentAnalyzeResult | null>(null);
  const [appearance, setAppearance] = useState<GarmentAppearanceResult | null>(
    null,
  );
  const [selected, setSelected] = useState<{
    category: string;
    subcategory: string;
  } | null>(null);
  const [editedPattern, setEditedPattern] = useState<string | null>(null);
  const [editedTexture, setEditedTexture] = useState<string | null>(null);
  const [editedFamily, setEditedFamily] = useState<ColorFamily | null>(null);
  const [fit, setFit] = useState<GarmentFit>(DEFAULT_FIT);
  const [taxonomyGroups, setTaxonomyGroups] =
    useState<GarmentTaxonomyGroup[]>(FALLBACK_GROUPS);

  const [frameLayout, setFrameLayout] = useState({ width: 0, height: 320 });
  const photoToken = useRef(0);
  // One id per picked photo, so saving it again never adds a second copy.
  const saveId = useRef(newSaveId());
  // State updates too late to stop a quick second tap.
  const savingNow = useRef(false);
  const appearanceGarment = appearance?.garments?.[0] ?? null;
  const shownColors = confirmedColor(appearanceGarment?.color ?? null, editedFamily);
  const shownColor = readColor(shownColors?.primary);
  const extraColors = (shownColors?.secondary ?? []).flatMap((color) => {
    const read = readColor(color);
    return read ? [shadeLabel(read.name)] : [];
  });
  const lightingLevel = lighting ? lightingSeverity(lighting) : null;
  const lightingOk = lightingLevel === 'good' || lightingLevel === 'warn';
  const lightingBad = lightingLevel === 'fail';
  const lightingWarn = lightingLevel === 'warn';

  useEffect(() => {
    void fetchGarmentTaxonomy()
      .then((taxonomy) => {
        if (taxonomy.groups?.length) {
          setTaxonomyGroups(taxonomy.groups);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!appearanceGarment) {
      return;
    }
    setEditedPattern(appearanceGarment.pattern?.primary ?? null);
    setEditedTexture(appearanceGarment.texture?.primary ?? null);
    setEditedFamily(null);
  }, [appearanceGarment]);

  /**
   * One request returns lighting, type, color, pattern and texture together,
   * so the whole result appears at once.
   */
  const analyzeUri = async (uri: string, token: number) => {
    if (token !== photoToken.current) {
      return;
    }
    setIsAnalyzing(true);
    setLighting(null);
    setResult(null);
    setAppearance(null);
    setSelected(null);
    setEditedPattern(null);
    setEditedTexture(null);
    setEditedFamily(null);
    setError(null);
    setAppearanceError(null);

    try {
      const next = await analyzeGarmentPhoto(uri);
      if (token !== photoToken.current) {
        return;
      }
      setLighting(next.lighting);
      setResult(next);
      // Draw the box in the same pixels the server measured it in.
      if (next.image_size) {
        setImageSize({ width: next.image_size[0], height: next.image_size[1] });
      }
      if (next.category && next.subcategory) {
        setSelected({
          category: next.category,
          subcategory: next.subcategory,
        });
      }
      setAppearance(next.appearance);
      if (next.appearance?.status === 'failed') {
        setAppearanceError(next.appearance.error ?? 'Appearance could not be read.');
      }
    } catch (err) {
      if (token !== photoToken.current) {
        return;
      }
      if (err instanceof GarmentBadLightingError) {
        setLighting(err.lighting);
      } else {
        setError(err instanceof Error ? err.message : 'Could not read this photo.');
      }
    } finally {
      if (token === photoToken.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const handlePickedAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    const token = photoToken.current + 1;
    photoToken.current = token;
    saveId.current = newSaveId();
    setFit(DEFAULT_FIT);
    setImageUri(asset.uri);
    setImageSize(
      asset.width && asset.height ? { width: asset.width, height: asset.height } : null,
    );
    setResult(null);
    setAppearance(null);
    setSelected(null);
    setError(null);
    setAppearanceError(null);
    setIsAnalyzing(false);
    await analyzeUri(asset.uri, token);
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera', 'Allow camera access to photograph a garment.');
      return;
    }

    const photo = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: GARMENT_PHOTO_QUALITY,
    });

    if (!photo.canceled) {
      await handlePickedAsset(photo.assets[0]);
    }
  };

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Gallery', 'Allow photo library access to choose a garment.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: GARMENT_PHOTO_QUALITY,
      ...COMPATIBLE_PHOTO,
    });

    if (!picked.canceled) {
      const problem = unreadablePhotoMessage(picked.assets[0]);
      if (problem) {
        Alert.alert('Gallery', problem);
        return;
      }
      await handlePickedAsset(picked.assets[0]);
    }
  };

  /** Asks first when a photo hasn't been saved yet. */
  const leave = () => {
    if (savingNow.current) return;
    if (!imageUri) {
      onBack?.();
      return;
    }
    Alert.alert('Leave without saving?', 'This piece isn’t in your closet yet.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => onBack?.() },
    ]);
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const analyzeGarment = async () => {
    if (!imageUri) {
      return;
    }
    await analyzeUri(imageUri, photoToken.current);
  };

  const chooseAlternative = (alternative: GarmentAlternative) => {
    setSelected({
      category: alternative.category,
      subcategory: alternative.subcategory,
    });
  };

  const typeOptions = useMemo(() => {
    const group = taxonomyGroups.find((item) => item.id === selected?.category);
    return group?.types ?? [];
  }, [taxonomyGroups, selected?.category]);

  const selectCategory = (categoryId: string) => {
    const group = taxonomyGroups.find((item) => item.id === categoryId);
    const nextType =
      group?.types.includes(selected?.subcategory ?? '')
        ? selected!.subcategory
        : group?.types[0];
    if (!nextType) {
      return;
    }
    setSelected({ category: categoryId, subcategory: nextType });
  };

  const confirmSelection = async () => {
    if (!lightingOk || !result || !selected || !imageUri) {
      return;
    }
    if (!user?.id) {
      Alert.alert('Sign in required', 'Sign in again, then save this piece to your closet.');
      return;
    }

    const predictedPattern = appearanceGarment?.pattern?.primary ?? null;
    const predictedTexture = appearanceGarment?.texture?.primary ?? null;
    const color = confirmedColor(appearanceGarment?.color ?? null, editedFamily);
    const predictedColor = readColor(appearanceGarment?.color?.primary)?.name ?? null;
    const confirmedName = color?.primary?.name ?? null;
    const typeChanged =
      selected.subcategory !== result.subcategory ||
      selected.category !== result.category;
    const lookChanged =
      (editedPattern && editedPattern !== predictedPattern) ||
      (editedTexture && editedTexture !== predictedTexture) ||
      confirmedName !== predictedColor;

    if (savingNow.current) {
      return;
    }
    savingNow.current = true;
    setIsSaving(true);
    try {
      if (typeChanged || lookChanged) {
        // Only helps later training, so the user doesn't wait for it.
        void submitGarmentCorrection({
          image_id: `mobile-${Date.now()}`,
          predicted_category: result.category,
          predicted_subcategory: result.subcategory,
          corrected_category: selected.category,
          corrected_subcategory: selected.subcategory,
          confidence: result.confidence,
          model_version: result.model_version,
          predicted_pattern: predictedPattern,
          corrected_pattern: editedPattern,
          predicted_texture: predictedTexture,
          corrected_texture: editedTexture,
          predicted_color: predictedColor,
          corrected_color: confirmedName,
        }).catch(() => undefined);
      }

      const saved = await saveGarmentToCloset(
        imageUri,
        user.id,
        saveId.current,
        {
          category: selected.category,
          subcategory: selected.subcategory,
          // A type the user picked by hand is certain.
          confidence: typeChanged ? 1 : result.confidence,
          box: result.bbox,
          color,
          pattern: confirmedLabel(appearanceGarment?.pattern ?? null, editedPattern),
          texture: confirmedLabel(appearanceGarment?.texture ?? null, editedTexture),
          ...(hasFit(selected.category) ? { fit } : {}),
        },
        result.photo_id,
      );
      const tips = cutoutTips(saved);
      const savedId = saved.data?.garment?.id ?? saved.garment?.id;
      Alert.alert(
        'Saved to closet',
        [`${displayName(selected.subcategory)} is now in My closet.`, ...tips].join('\n\n'),
        savedId && onFixCutout
          ? [
              { text: 'Fix cutout', onPress: () => onFixCutout(savedId) },
              { text: 'Done', style: 'cancel', onPress: onBack },
            ]
          : [{ text: 'Done', onPress: onBack }],
        { onDismiss: onBack },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Try again in a moment.';
      if (needsNewPhoto(err)) {
        Alert.alert('This photo needs a retake', message, [
          { text: 'Not now', style: 'cancel' },
          { text: 'Choose another', onPress: () => void pickImage() },
          { text: 'Take photo', onPress: () => void takePhoto() },
        ]);
      } else {
        Alert.alert('Could not save to closet', message);
      }
    } finally {
      savingNow.current = false;
      setIsSaving(false);
    }
  };

  const canSort = Boolean(imageUri) && !isAnalyzing && !lightingBad;
  // Nothing was read. The user can still name the piece, in case that's wrong.
  const refusal = result && result.status === 'unclear' ? refusalCopy(result) : null;
  const showConfirm = Boolean(result) && Boolean(selected) && lightingOk;
  const typeName = displayName(selected?.subcategory ?? result?.subcategory);
  const patternId = editedPattern ?? appearanceGarment?.pattern?.primary;
  const textureId = editedTexture ?? appearanceGarment?.texture?.primary;

  const details: Record<
    Detail,
    { label: string; value: string; options: { id: string; name: string }[]; picked?: string | null; pick: (id: string) => void }
  > = {
    category: {
      label: 'Category',
      value: taxonomyGroups.find((group) => group.id === selected?.category)?.name ?? 'Choose',
      options: taxonomyGroups.map((group) => ({ id: group.id, name: group.name })),
      picked: selected?.category,
      pick: selectCategory,
    },
    type: {
      label: 'Type',
      value: selected ? displayName(selected.subcategory) : 'Choose',
      options: typeOptions.map((id) => ({ id, name: displayName(id) })),
      picked: selected?.subcategory,
      pick: (id) =>
        setSelected((current) =>
          current ? { ...current, subcategory: id } : { category: result?.category ?? 'tops', subcategory: id },
        ),
    },
    pattern: {
      label: 'Pattern',
      value: lookPatternCopy(patternId),
      options: PATTERN_OPTIONS.map((id) => ({ id, name: displayName(id) })),
      picked: editedPattern,
      pick: setEditedPattern,
    },
    texture: {
      label: 'Texture',
      value: lookTextureCopy(textureId),
      options: TEXTURE_OPTIONS.map((id) => ({ id, name: displayName(id) })),
      picked: editedTexture,
      pick: setEditedTexture,
    },
  };
  const boxes: Detail[] = appearanceGarment
    ? ['category', 'type', 'pattern', 'texture']
    : ['category', 'type'];
  const open = editing ? details[editing] : null;

  return (
    <View style={[styles.room, { paddingTop: Math.max(insets.top, 24) }]}>
      <TopBar
        title="Add a piece"
        onBack={leave}
        close
        right={
          imageUri ? (
            <>
              <IconButton
                icon={{ ios: 'photo', android: 'photo_library', web: 'photo_library' }}
                label="Choose another photo from the gallery"
                disabled={isSaving}
                onPress={() => void pickImage()}
              />
              <IconButton
                icon={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }}
                label="Take another photo"
                disabled={isSaving}
                onPress={() => void takePhoto()}
              />
            </>
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <LitBox rail={!imageUri} shelf style={lightingBad && styles.badLight}>
          <View
            style={styles.frame}
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setFrameLayout({ width, height });
            }}>
            {imageUri ? (
              <>
                <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
                {result?.bbox && imageSize ? (
                  <BBoxOverlay
                    bbox={result.bbox}
                    imageWidth={imageSize.width}
                    imageHeight={imageSize.height}
                    frameWidth={frameLayout.width || 1}
                    frameHeight={frameLayout.height || 320}
                  />
                ) : null}
              </>
            ) : (
              <View style={styles.placeholder}>
                <SymbolView name={Icons.hanger} size={84} tintColor={Closet.brass} />
                <Text style={styles.placeholderText}>Your photo will show up here</Text>
              </View>
            )}
            {isAnalyzing ? (
              <View style={styles.reading}>
                <HookLoader
                  onIvory
                  title="Reading the garment…"
                  body="Naming it and finding its colors"
                  style={styles.readingInside}
                />
              </View>
            ) : null}
          </View>
        </LitBox>

        {!imageUri ? (
          <>
            <Text style={styles.tip}>
              Photograph one garment in good light, laid flat or on a hanger. Closette names it for you.
            </Text>
            <ClosetButton
              label="Take photo"
              icon={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }}
              onPress={() => void takePhoto()}
            />
            <ClosetButton label="Choose from gallery" kind="line" onPress={() => void pickImage()} />
          </>
        ) : null}

        {lightingWarn && lighting && !refusal ? (
          <View style={styles.note}>
            <Text style={styles.noteText}>{lighting.guidance}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retake photo"
              hitSlop={8}
              onPress={() => void takePhoto()}>
              <Text style={styles.link}>Retake</Text>
            </Pressable>
          </View>
        ) : null}

        {lightingBad && lighting && !refusal ? (
          <View style={styles.problem}>
            <Text style={styles.problemTitle}>{badLightTitle(lighting)}</Text>
            <Text style={styles.problemText}>{lighting.guidance}</Text>
            <Text style={styles.problemText}>
              Bad light makes Closette get the type and color wrong, so take it again or pick another photo.
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.problem}>
            <Text style={styles.problemTitle}>Could not read this photo</Text>
            <Text style={styles.problemText}>{error}</Text>
          </View>
        ) : null}

        {refusal && !selected ? (
          <View style={styles.problem}>
            <Text style={styles.problemTitle}>{refusal.title}</Text>
            <Text style={styles.problemText}>{refusal.body}</Text>
            {lightingBad && result?.reason !== 'not_clothing' ? (
              <Text style={styles.problemText}>The light is poor too. If there is a piece here, take it in better light.</Text>
            ) : null}
          </View>
        ) : null}

        {result && (!refusal || selected) ? (
          <>
            {refusal ? null : (
              <View style={styles.found}>
                <SymbolView name={Icons.sparkles} size={20} tintColor={Closet.brassLight} />
                <Text style={styles.foundText}>
                  <Text style={styles.foundName}>
                    {shownColor ? `${shadeLabel(shownColor.name)} ${typeName.toLowerCase()}` : typeName}
                  </Text>
                  {result.confidence != null ? `, ${Math.round(result.confidence * 100)}% sure` : ''}
                  {'. '}
                  {result.status === 'success' ? 'Change anything that looks off.' : statusCopy(result)}
                </Text>
              </View>
            )}

            {result.alternatives && result.alternatives.length > 0 ? (
              <View style={styles.group}>
                <Text style={styles.label}>Or is it</Text>
                <View style={styles.chips}>
                  {result.alternatives.map((alternative) => (
                    <Chip
                      key={`${alternative.subcategory}-${alternative.confidence}`}
                      label={`${displayName(alternative.subcategory)} ${Math.round(alternative.confidence * 100)}%`}
                      on={selected?.subcategory === alternative.subcategory}
                      onPress={() => chooseAlternative(alternative)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.boxes}>
              {boxes.map((detail) => (
                <View key={detail} style={styles.boxField}>
                  <Text style={styles.label}>{details[detail].label}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${details[detail].label}, ${details[detail].value}. Change`}
                    onPress={() => setEditing(detail)}
                    style={styles.box}>
                    <Text style={styles.boxText} numberOfLines={1}>
                      {details[detail].value}
                    </Text>
                    <SymbolView
                      name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
                      size={18}
                      tintColor={Closet.muted}
                    />
                  </Pressable>
                </View>
              ))}
            </View>

            {hasFit(selected?.category) ? (
              <View style={styles.group}>
                <Text style={styles.label}>Fit</Text>
                <View style={styles.chips}>
                  {FITS.map((option) => (
                    <Chip key={option} label={fitLabel(option)} on={fit === option} onPress={() => setFit(option)} />
                  ))}
                </View>
              </View>
            ) : null}

            {appearanceGarment ? (
              <View style={styles.group}>
                <Text style={styles.label}>
                  Color{shownColor ? `, ${shadeLabel(shownColor.name).toLowerCase()}` : ''}
                  {extraColors.length > 0 ? `, also ${extraColors.join(', ')}` : ''}
                </Text>
                <View style={styles.colors}>
                  {FAMILY_ORDER.map((family) => {
                    const active = shownColor?.family === family;
                    return (
                      <Pressable
                        key={family}
                        accessibilityRole="button"
                        accessibilityLabel={shadeLabel(family)}
                        accessibilityState={{ selected: active }}
                        hitSlop={3}
                        onPress={() => setEditedFamily(family)}
                        style={[styles.colorRing, active && styles.colorRingOn]}>
                        <View
                          style={[
                            styles.color,
                            { backgroundColor: active && shownColor ? shownColor.hex : familySwatch(family) },
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {appearanceError ? <Text style={styles.small}>{appearanceError}</Text> : null}
          </>
        ) : null}

        {showConfirm ? (
          <ClosetButton
            label={isSaving ? 'Saving to closet…' : 'Save to closet'}
            busy={isSaving}
            disabled={isSaving}
            onPress={() => void confirmSelection()}
          />
        ) : refusal ? (
          <>
            <ClosetButton
              label="Take another photo"
              icon={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }}
              onPress={() => void takePhoto()}
            />
            <ClosetButton label="Choose from gallery" kind="line" onPress={() => void pickImage()} />
            {refusal.canNameIt && !lightingBad ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                style={styles.nameIt}
                onPress={() => setEditing('category')}>
                <Text style={styles.link}>It is clothing, I’ll name it myself</Text>
              </Pressable>
            ) : null}
          </>
        ) : imageUri && !isAnalyzing ? (
          <ClosetButton
            label={lightingBad ? 'Retake in better light' : 'Try reading it again'}
            disabled={!canSort && !lightingBad}
            onPress={() => void (lightingBad ? takePhoto() : analyzeGarment())}
          />
        ) : null}

        {result?.models?.classifier ? (
          <Text style={styles.model}>
            {result.models.classifier}
            {result.latency_ms != null ? `, ${Math.round(result.latency_ms)} ms` : ''}
          </Text>
        ) : null}
      </ScrollView>

      {open ? (
        <OutfitSheet title={open.label} onClose={() => setEditing(null)}>
          <View style={styles.chips}>
            {open.options.map((option) => (
              <Chip
                key={option.id}
                label={option.name}
                onIvory
                on={open.picked === option.id}
                onPress={() => {
                  open.pick(option.id);
                  setEditing(null);
                }}
              />
            ))}
          </View>
        </OutfitSheet>
      ) : null}
    </View>
  );
}

function BBoxOverlay({
  bbox,
  imageWidth,
  imageHeight,
  frameWidth,
  frameHeight,
}: {
  bbox: number[];
  imageWidth: number;
  imageHeight: number;
  frameWidth: number;
  frameHeight: number;
}) {
  const [x1, y1, x2, y2] = bbox;
  const scale = Math.min(frameWidth / imageWidth, frameHeight / imageHeight);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const offsetX = (frameWidth - drawWidth) / 2;
  const offsetY = (frameHeight - drawHeight) / 2;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.bbox,
        {
          left: offsetX + x1 * scale,
          top: offsetY + y1 * scale,
          width: Math.max((x2 - x1) * scale, 1),
          height: Math.max((y2 - y1) * scale, 1),
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  // Clears the tab bar, which stays on top of this screen.
  content: { paddingHorizontal: PageGutter, paddingTop: 6, paddingBottom: 132, gap: 18 },
  badLight: { borderRadius: 22, borderWidth: 2, borderColor: Closet.rust },
  frame: { height: 340 },
  image: { width: '100%', height: '100%' },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 34,
    marginTop: 58,
    marginBottom: 24,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Closet.brass,
  },
  placeholderText: { ...Type.small, color: Closet.mutedInk },
  reading: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(251, 247, 238, 0.86)',
  },
  readingInside: { flex: 1 },
  bbox: { position: 'absolute', borderWidth: 2, borderRadius: 10, borderColor: Closet.brass },
  tip: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.brass,
    backgroundColor: Closet.brassTint,
  },
  noteText: { flex: 1, ...Type.small, color: Closet.brassLight },
  nameIt: { alignSelf: 'center' },
  link: { ...Type.smallBold, color: Closet.brass },
  problem: {
    gap: 4,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.rust,
    backgroundColor: Closet.rustTint,
  },
  problemTitle: { ...Type.label, color: Closet.ivory },
  problemText: { ...Type.small, color: Closet.ivory },
  found: { flexDirection: 'row', gap: 10 },
  foundText: { flex: 1, ...Type.body, color: Closet.muted },
  foundName: { ...Type.label, color: Closet.ivory },
  group: { gap: 9 },
  label: { ...Type.smallBold, color: Closet.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  boxField: { width: '48.2%', gap: 7 },
  box: {
    height: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Closet.edge,
    backgroundColor: Closet.night,
  },
  boxText: { flex: 1, ...Type.body, color: Closet.ivory },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorRing: { padding: 3, borderRadius: 22, borderWidth: 2, borderColor: 'transparent' },
  colorRingOn: { borderColor: Closet.brass },
  color: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: Closet.edge },
  small: { ...Type.small, color: Closet.muted },
  model: { ...Type.tiny, color: Closet.muted, textAlign: 'center' },
});
