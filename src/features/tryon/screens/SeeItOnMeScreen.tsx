import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COMPATIBLE_PHOTO, unreadablePhotoMessage } from '@/lib/photoPicker';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { fetchActiveCatalog } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import { fetchClosetGarments } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { logProductEvent } from '@/features/shop/productEvents';
import PrimaryButton from '@/onboarding/components/PrimaryButton';

import { ExtrasRow } from '../components/ExtrasRow';
import { PhotoCropPreview } from '../components/PhotoCropPreview';
import { PiecePickerSheet } from '../components/PiecePickerSheet';
import { SlotCard } from '../components/SlotCard';
import { TryOnProgress } from '../components/TryOnProgress';
import { TryOnResult } from '../components/TryOnResult';
import {
  classifyPhotoUploadError,
  extractPhotoInfoMessage,
  photoCheckActions,
  type PhotoCheckState,
} from '../photoCheck';
import { photoSource } from '../photoSource';
import {
  createTryOnJob,
  deleteTryOnJob,
  fetchTryOnGallery,
  fetchTryOnPhoto,
  followTryOnJob,
  uploadTryOnPhoto,
} from '../services/tryOnApi';
import {
  SLOTS,
  addExtra,
  decodePiece,
  decodePieces,
  extraFromGarment,
  extraFromProduct,
  outfitPieces,
  placeInOutfit,
  removeFromOutfit,
  selectionFromGarment,
  selectionFromProduct,
  slotBlockedBy,
} from '../slots';
import type {
  TryOnExtra,
  TryOnJob,
  TryOnOutfit,
  TryOnPhoto,
  TryOnSelection,
  TryOnSlot,
} from '../types';

type Params = {
  top?: string;
  bottom?: string;
  dress?: string;
  outer?: string;
  /** Shoes and accessories: "closet:<id>,shop:<id>". */
  extras?: string;
  /** A shop product id: placed in whichever slot its category fills. */
  product?: string;
  /** A closet garment id: same, from the closet. */
  garment?: string;
};

const PHOTO_TIPS = 'Stand straight, facing the camera, arms a little away from your body. Plain background, good light, head to feet in frame.';
// Try-ons run on our GPU worker, or an outside AI service when it is busy or offline.
const PHOTO_NOTICE =
  "Other people on Closette can't see it. We send it to our AI computer, or to an outside AI service when ours is busy or offline.";

async function pickPhoto(fromCamera: boolean) {
  const permission = fromCamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(fromCamera ? 'Allow camera access to take your photo.' : 'Allow photo access to choose your photo.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 0.85 };
  const result = fromCamera
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync({ ...options, ...COMPATIBLE_PHOTO });
  if (result.canceled || !result.assets[0]) return null;
  const problem = unreadablePhotoMessage(result.assets[0]);
  if (problem) throw new Error(problem);
  return result.assets[0].uri;
}

export default function SeeItOnMeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<Params>();
  const { user } = useAuth();

  const [photo, setPhoto] = useState<TryOnPhoto | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoCheck, setPhotoCheck] = useState<PhotoCheckState>({ kind: 'idle' });
  const [closet, setCloset] = useState<ClosetGarment[]>([]);
  const [catalog, setCatalog] = useState<CatalogProduct[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [outfit, setOutfit] = useState<TryOnOutfit>({});
  const [extras, setExtras] = useState<TryOnExtra[]>([]);
  const [pickerSlot, setPickerSlot] = useState<TryOnSlot | 'extras' | null>(null);
  const [job, setJob] = useState<TryOnJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<TryOnJob[]>([]);
  const prefilled = useRef(false);
  const polling = useRef<AbortController | null>(null);

  const refreshGallery = useCallback(() => {
    fetchTryOnGallery()
      .then(setGallery)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    fetchTryOnPhoto()
      .then((loaded) => {
        setPhoto(loaded);
        const info = extractPhotoInfoMessage(loaded);
        if (info) setPhotoCheck({ kind: 'info', message: info });
      })
      .catch((reason: unknown) => {
        setPhoto({ hasPhoto: false, photoUrl: null });
        setError(reason instanceof Error ? reason.message : String(reason));
      });
    refreshGallery();
  }, [refreshGallery]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLibraryLoading(true);
    Promise.allSettled([fetchClosetGarments(user.id), fetchActiveCatalog()]).then(([closetResult, catalogResult]) => {
      if (cancelled) return;
      if (closetResult.status === 'fulfilled') setCloset(closetResult.value);
      if (catalogResult.status === 'fulfilled') setCatalog(catalogResult.value);
      setLibraryLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Fill slots from route params once the closet and shop have loaded.
  useEffect(() => {
    if (prefilled.current || libraryLoading) return;
    prefilled.current = true;

    const resolve = (value: { source: 'closet' | 'shop'; id: string } | null): TryOnSelection | null => {
      if (!value) return null;
      if (value.source === 'closet') {
        const garment = closet.find((item) => item.id === value.id);
        return garment ? selectionFromGarment(garment) : null;
      }
      const product = catalog.find((item) => item.id === value.id);
      return product ? selectionFromProduct(product) : null;
    };

    const requested = [
      ...SLOTS.map((slot) => decodePiece(params[slot])),
      params.garment ? { source: 'closet' as const, id: params.garment } : null,
      params.product ? { source: 'shop' as const, id: params.product } : null,
    ];
    let next: TryOnOutfit = {};
    for (const value of requested) {
      const piece = resolve(value);
      if (piece) next = placeInOutfit(next, piece);
    }
    if (Object.keys(next).length) setOutfit(next);

    let nextExtras: TryOnExtra[] = [];
    for (const { source, id } of decodePieces(params.extras)) {
      const garment = source === 'closet' ? closet.find((item) => item.id === id) : undefined;
      const product = source === 'shop' ? catalog.find((item) => item.id === id) : undefined;
      const extra = garment
        ? extraFromGarment(garment)
        : product
          ? extraFromProduct(product)
          : null;
      if (extra) nextExtras = addExtra(nextExtras, extra);
    }
    if (nextExtras.length) setExtras(nextExtras);
  }, [libraryLoading, closet, catalog, params]);

  useEffect(() => () => polling.current?.abort(), []);

  const pieces = useMemo(() => outfitPieces(outfit), [outfit]);
  const hasPhoto = Boolean(photo?.hasPhoto);
  const running = job?.status === 'queued' || job?.status === 'running';

  const submitPhoto = async (uri: string, useAnyway = false) => {
    setPhotoBusy(true);
    setError(null);
    try {
      const saved = await uploadTryOnPhoto(uri, { useAnyway });
      setPhoto(saved);
      const info = extractPhotoInfoMessage(saved);
      setPhotoCheck(info ? { kind: 'info', message: info } : { kind: 'idle' });
    } catch (reason) {
      const classified = classifyPhotoUploadError(uri, reason);
      if (classified) {
        setPhotoCheck(classified);
      } else {
        setError(reason instanceof Error ? reason.message : String(reason));
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const choosePhoto = () => {
    const run = async (fromCamera: boolean) => {
      try {
        const uri = await pickPhoto(fromCamera);
        if (!uri) return;
        await submitPhoto(uri, false);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : String(reason));
      }
    };
    Alert.alert('Your try-on photo', PHOTO_TIPS, [
      { text: 'Take photo', onPress: () => void run(true) },
      { text: 'Choose from library', onPress: () => void run(false) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const start = async () => {
    if (!pieces.length || !hasPhoto || starting) return;
    setStarting(true);
    setError(null);
    polling.current?.abort();
    try {
      const created = await createTryOnJob(pieces, extras);
      setJob(created);
      const controller = new AbortController();
      polling.current = controller;
      const finished = await followTryOnJob(created, setJob, controller.signal);
      setJob(finished);
      if (finished.status === 'succeeded') {
        refreshGallery();
        for (const piece of pieces) {
          if (piece.source === 'shop') {
            void logProductEvent(piece.id, 'try_on', 'try_on');
          }
        }
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      if (message !== 'aborted') {
        setError(message);
        setJob(null);
      }
    } finally {
      setStarting(false);
    }
  };

  const backToBuilder = () => {
    polling.current?.abort();
    setJob(null);
  };

  const handleDeleteLook = async (jobId: string) => {
    await deleteTryOnJob(jobId);
    setGallery((list) => list.filter((item) => item.id !== jobId));
    setJob(null);
  };

  const openFromGallery = (look: TryOnJob) => {
    let next: TryOnOutfit = {};
    for (const piece of look.pieces) {
      next = placeInOutfit(next, { ...piece });
    }
    setOutfit(next);
    setExtras(look.extras ?? []);
    setJob(look);
  };

  const close = () => {
    polling.current?.abort();
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  const checkActions = photoCheckActions(photoCheck);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={close} style={styles.back}>
          <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} size={18} tintColor={Colors.light.primary} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>See it on me</Text>
          <Text style={styles.subtitle}>Mix pieces from your closet and the shop</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {job && running ? (
          <TryOnProgress job={job} photoUrl={photo?.photoUrl ?? null} />
        ) : job?.status === 'succeeded' ? (
          <TryOnResult
            job={job}
            onChangePieces={backToBuilder}
            onNewLook={() => {
              backToBuilder();
              setOutfit({});
              setExtras([]);
            }}
            onDelete={handleDeleteLook}
          />
        ) : (
          <>
            {job?.status === 'failed' ? (
              <View style={styles.error}>
                <Text style={styles.errorText}>{job.error ?? 'That look could not be made.'}</Text>
              </View>
            ) : null}

            {photoCheck.kind === 'blocking' || photoCheck.kind === 'warning' ? (
              <View style={styles.photoStackCard}>
                <PhotoCropPreview uri={photoCheck.uri} showCropOverlay={false} maxHeight={260} />
                <Text style={styles.checkTipText}>{photoCheck.message}</Text>
                {photoBusy ? (
                  <ActivityIndicator color={Colors.light.primary} />
                ) : (
                  <View style={styles.checkButtons}>
                    {checkActions.includes('try_again') ? (
                      <View style={styles.checkButtonCell}>
                        <PrimaryButton title="Try again" onPress={choosePhoto} bottomSpacing={0} />
                      </View>
                    ) : null}
                    {checkActions.includes('use_anyway') ? (
                      <View style={styles.checkButtonCell}>
                        <PrimaryButton
                          title="Use it anyway"
                          tone="outlineNavy"
                          onPress={() => void submitPhoto(photoCheck.uri, true)}
                          bottomSpacing={0}
                        />
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            ) : photo === null ? (
              <View style={[styles.photoCard, styles.center]}>
                <ActivityIndicator color={Colors.light.primary} />
              </View>
            ) : hasPhoto ? (
              <View style={styles.photoStackCard}>
                <View style={styles.photoHeaderRow}>
                  <Text style={styles.photoTitle}>Your photo</Text>
                  <Pressable accessibilityRole="button" onPress={choosePhoto} disabled={photoBusy} style={styles.linkButton}>
                    {photoBusy ? <ActivityIndicator color={Colors.light.primary} /> : <Text style={styles.linkText}>Change</Text>}
                  </Pressable>
                </View>
                {photo.photoUrl ? (
                  <PhotoCropPreview uri={photo.photoUrl} photo={photo} showCropOverlay maxHeight={240} />
                ) : null}
                {photoCheck.kind === 'info' ? (
                  <Text style={styles.photoInfoLine}>{photoCheck.message}</Text>
                ) : null}
                <Text style={styles.photoText}>{PHOTO_NOTICE}</Text>
              </View>
            ) : (
              <View style={[styles.photoCard, styles.photoEmpty]}>
                <SymbolView
                  name={{ ios: 'figure.stand', android: 'accessibility_new', web: 'accessibility_new' }}
                  size={34}
                  tintColor={Colors.light.primary}
                />
                <Text style={styles.photoTitle}>Add a full-body photo</Text>
                <Text style={[styles.photoText, styles.centerText]}>{PHOTO_TIPS}</Text>
                <Text style={[styles.photoText, styles.centerText]}>{PHOTO_NOTICE}</Text>
                {photoBusy ? (
                  <ActivityIndicator color={Colors.light.primary} />
                ) : (
                  <PrimaryButton title="Add my photo" onPress={choosePhoto} bottomSpacing={0} />
                )}
              </View>
            )}

            <Text style={styles.sectionTitle}>Your outfit</Text>
            <View style={styles.grid}>
              {[SLOTS.slice(0, 2), SLOTS.slice(2)].map((row) => (
                <View key={row.join('-')} style={styles.gridRow}>
                  {row.map((slot) => (
                    <SlotCard
                      key={slot}
                      slot={slot}
                      piece={outfit[slot]}
                      blockedReason={slotBlockedBy(outfit, slot)}
                      onPress={() => setPickerSlot(slot)}
                      onRemove={() => setOutfit((current) => removeFromOutfit(current, slot))}
                    />
                  ))}
                </View>
              ))}
            </View>

            <View style={styles.extras}>
              <Text style={styles.sectionTitle}>Shoes and accessories</Text>
              <Text style={styles.photoText}>
                Shown next to your picture. The AI only dresses you in clothes.
              </Text>
              <ExtrasRow
                extras={extras}
                onAdd={() => setPickerSlot('extras')}
                onRemove={(extra) =>
                  setExtras((current) => current.filter((item) => item.id !== extra.id))
                }
              />
            </View>

            <View style={styles.cta}>
              {starting ? (
                <View style={styles.center}>
                  <ActivityIndicator color={Colors.light.primary} />
                </View>
              ) : (
                <PrimaryButton
                  title={job?.status === 'failed' ? 'Try again' : 'See it on me'}
                  onPress={() => void start()}
                  tone={pieces.length && hasPhoto ? 'navy' : 'outlineNavy'}
                  bottomSpacing={0}
                />
              )}
              {!hasPhoto || !pieces.length ? (
                <Text style={styles.hint}>
                  {!hasPhoto ? 'Add your photo to start.' : 'Pick at least one piece.'}
                </Text>
              ) : null}
            </View>

            {gallery.length ? (
              <View style={styles.gallery}>
                <Text style={styles.sectionTitle}>Your looks</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.galleryRow}>
                  {gallery.map((look) => (
                    <Pressable
                      key={look.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open look: ${look.pieces.map((piece) => piece.name).join(', ')}`}
                      onPress={() => openFromGallery(look)}
                      style={styles.galleryItem}>
                      {look.resultUrl ? (
                        <Image source={photoSource(look.thumbUrl ?? look.resultUrl)} style={styles.fill} contentFit="cover" />
                      ) : null}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <PiecePickerSheet
        slot={pickerSlot}
        closet={closet}
        catalog={catalog}
        loading={libraryLoading}
        selectedIds={
          pickerSlot === 'extras'
            ? extras.map((extra) => extra.id)
            : pickerSlot && outfit[pickerSlot]
              ? [outfit[pickerSlot].id]
              : []
        }
        onClose={() => setPickerSlot(null)}
        onSelect={(piece) => {
          setOutfit((current) => placeInOutfit(current, piece));
          setPickerSlot(null);
        }}
        onSelectExtra={(extra) => {
          setExtras((current) => addExtra(current, extra));
          setPickerSlot(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: PageGutter,
    paddingTop: 8,
    paddingBottom: 12,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  headerCopy: { flex: 1 },
  title: { fontFamily: Typeface.display, fontSize: 26, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  content: { paddingHorizontal: PageGutter, paddingBottom: 48, gap: 16 },
  error: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.warningBorder,
    backgroundColor: Colors.light.warningBg,
  },
  errorText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.warningText },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
  },
  photoStackCard: {
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
  },
  photoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  photoEmpty: { flexDirection: 'column', paddingVertical: 24, gap: 10 },
  fill: { width: '100%', height: '100%' },
  photoTitle: { fontFamily: Typeface.bodyStrong, fontSize: 16, color: Colors.light.primary },
  photoText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  photoInfoLine: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: Colors.light.textSecondary,
    textAlign: 'center',
  },
  checkTipText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.warningText,
    textAlign: 'center',
  },
  checkButtons: {
    gap: 10,
  },
  checkButtonCell: {
    width: '100%',
  },
  centerText: { textAlign: 'center' },
  linkButton: { paddingHorizontal: 8, paddingVertical: 4 },
  linkText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.blueLink },
  sectionTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  grid: { gap: 12 },
  gridRow: { flexDirection: 'row', gap: 12 },
  extras: { gap: 10 },
  cta: { gap: 8, marginTop: 4 },
  center: { alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  hint: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary, textAlign: 'center' },
  gallery: { gap: 10, marginTop: 8 },
  galleryRow: { gap: 10 },
  galleryItem: {
    width: 96,
    height: 128,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: Colors.light.softBlue,
  },
});
