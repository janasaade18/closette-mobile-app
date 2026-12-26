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
import { ClosetButton, HookLoader, SectionTitle, SheetHandle, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { fetchActiveCatalog } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import { fetchClosetGarments } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { logProductEvent } from '@/features/shop/productEvents';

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
  decodePiece,
  outfitPieces,
  placeInOutfit,
  removeFromOutfit,
  selectionFromGarment,
  selectionFromProduct,
  slotBlockedBy,
} from '../slots';
import type { TryOnJob, TryOnOutfit, TryOnPhoto, TryOnSelection, TryOnSlot } from '../types';

type Params = {
  top?: string;
  bottom?: string;
  dress?: string;
  outer?: string;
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
  const [pickerSlot, setPickerSlot] = useState<TryOnSlot | null>(null);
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
      const created = await createTryOnJob(pieces);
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
    setJob(look);
  };

  const close = () => {
    polling.current?.abort();
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  const checkActions = photoCheckActions(photoCheck);

  const problem = photoCheck.kind === 'blocking' || photoCheck.kind === 'warning' ? photoCheck : null;
  const title = job?.status === 'succeeded' ? 'Your look' : 'See it on me';

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <TopBar title={title} onBack={close} />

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
            }}
            onDelete={handleDeleteLook}
          />
        ) : (
          <>
            {job?.status === 'failed' ? (
              <View style={styles.failed}>
                <SheetHandle />
                <Text style={styles.failedTitle}>That look couldn’t be made</Text>
                <Text style={styles.failedText}>{job.error ?? 'Try again in a moment.'}</Text>
                <ClosetButton label="Take a new photo" kind="navy" onPress={choosePhoto} />
              </View>
            ) : (
              <Text style={styles.intro}>Mix pieces from your closet and the shop</Text>
            )}

            {problem ? (
              <View style={styles.photoStack}>
                <PhotoCropPreview uri={problem.uri} showCropOverlay={false} maxHeight={340} />
                <Text style={styles.checkText}>{problem.message}</Text>
                {photoBusy ? (
                  <HookLoader size={32} />
                ) : (
                  <View style={styles.checkButtons}>
                    {checkActions.includes('try_again') ? (
                      <ClosetButton label="Take another" onPress={choosePhoto} />
                    ) : null}
                    {checkActions.includes('use_anyway') ? (
                      <ClosetButton
                        label="Use it anyway"
                        kind="line"
                        onPress={() => void submitPhoto(problem.uri, true)}
                      />
                    ) : null}
                  </View>
                )}
              </View>
            ) : photo === null ? (
              <HookLoader style={styles.photoLoading} />
            ) : hasPhoto ? (
              <View style={styles.photoStack}>
                {photo.photoUrl ? (
                  <PhotoCropPreview uri={photo.photoUrl} photo={photo} showCropOverlay maxHeight={330} />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={choosePhoto}
                  disabled={photoBusy}
                  style={styles.change}>
                  {photoBusy ? (
                    <ActivityIndicator color={Closet.brass} />
                  ) : (
                    <Text style={styles.changeText}>Change photo</Text>
                  )}
                </Pressable>
                {photoCheck.kind === 'info' ? <Text style={styles.photoInfo}>{photoCheck.message}</Text> : null}
              </View>
            ) : (
              <View style={styles.photoEmpty}>
                <SymbolView
                  name={{ ios: 'figure.stand', android: 'accessibility_new', web: 'accessibility_new' }}
                  size={54}
                  tintColor={Closet.brass}
                />
                <Text style={styles.photoTitle}>Add a full-body photo</Text>
                <Text style={styles.photoTips}>{PHOTO_TIPS}</Text>
                {photoBusy ? (
                  <HookLoader size={32} />
                ) : (
                  <ClosetButton label="Add my photo" kind="navy" onPress={choosePhoto} style={styles.photoButton} />
                )}
              </View>
            )}

            <SectionTitle title="Your outfit" />
            <View style={styles.slots}>
              {SLOTS.map((slot) => (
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

            <View style={styles.cta}>
              <ClosetButton
                label={job?.status === 'failed' ? 'Try again' : 'See it on me'}
                busy={starting}
                disabled={!pieces.length || !hasPhoto}
                onPress={() => void start()}
              />
              {!hasPhoto || !pieces.length ? (
                <Text style={styles.hint}>
                  {!hasPhoto ? 'Add your photo to start.' : 'Pick at least one piece.'}
                </Text>
              ) : null}
              <Text style={styles.hint}>{PHOTO_NOTICE}</Text>
            </View>

            {gallery.length ? (
              <View style={styles.gallery}>
                <SectionTitle title="Your looks" />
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
        selectedId={pickerSlot ? outfit[pickerSlot]?.id ?? null : null}
        onClose={() => setPickerSlot(null)}
        onSelect={(piece) => {
          setOutfit((current) => placeInOutfit(current, piece));
          setPickerSlot(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingBottom: 48, gap: 18 },
  intro: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  error: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.brass,
    backgroundColor: Closet.brassTint,
  },
  errorText: { ...Type.small, color: Closet.brassLight },
  failed: { gap: 12, paddingHorizontal: 18, paddingBottom: 18, borderRadius: 20, backgroundColor: Closet.lining },
  failedTitle: { ...Type.title, color: Closet.ink },
  failedText: { ...Type.body, color: Closet.mutedInk },
  photoLoading: { height: 330 },
  photoStack: { gap: 14 },
  change: { alignSelf: 'center', minHeight: 24, justifyContent: 'center' },
  changeText: { ...Type.smallBold, color: Closet.brass },
  photoInfo: { ...Type.small, color: Closet.muted, textAlign: 'center' },
  checkText: { ...Type.body, color: Closet.brassLight, textAlign: 'center' },
  checkButtons: { gap: 10 },
  photoEmpty: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: Closet.lining,
  },
  photoTitle: { ...Type.heading, color: Closet.ink },
  photoTips: { ...Type.small, color: Closet.mutedInk, textAlign: 'center' },
  photoButton: { alignSelf: 'stretch', marginTop: 10 },
  fill: { width: '100%', height: '100%' },
  slots: { flexDirection: 'row', gap: 10 },
  cta: { gap: 10 },
  hint: { ...Type.small, color: Closet.muted, textAlign: 'center' },
  gallery: { gap: 14, marginTop: 4 },
  galleryRow: { gap: 14 },
  galleryItem: { width: 104, height: 150, borderRadius: 14, overflow: 'hidden', backgroundColor: Closet.lining },
});
