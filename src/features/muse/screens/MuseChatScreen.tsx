import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import {
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import {
  BrassPull,
  Chip,
  ClosetButton,
  Hook,
  HookLoader,
  IconButton,
  Icons,
  TopBar,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import {
  authErrorMessage,
  saveUserHomeLocation,
} from '@/features/auth/userProfile';
import { localDateKey } from '@/features/calendar/dates';
import { tellMuse } from '@/features/calendar/placeOutfit';
import { saveOutfit } from '@/features/calendar/services/outfitsApi';
import {
  fetchClosetGarments,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';
import { outfitBoardPieces, withShopPieces } from '@/features/muse/utils/outfitBoard';
import {
  DEFAULT_CHAT_CONTEXT,
  MUSE_CHAT_STARTERS,
  loadChatCatalog,
  replyToMuseChat,
  type ChatContext,
  type ChatOutfitPayload,
} from '@/features/muse/services/museChat';
import {
  appendMuseMessage,
  createMuseThread,
  deleteMuseThread,
  listMuseThreads,
  loadMuseMemory,
  loadMuseMessages,
  saveMuseMemory,
  titleFromMessage,
  touchMuseThread,
  type MuseChatThread,
  type MuseUserMemory,
} from '@/features/muse/services/museChatStore';
import { PlacesManagerModal } from '@/features/muse/components/PlacesManagerModal';
import { resolveLiveWeather } from '@/features/muse/services/liveWeather';
import {
  findActivePlace,
  placeChipLabel,
  cityToPlace,
  type UserPlace,
} from '@/features/muse/services/userPlaces';
import { sendOutfitFeedback } from '@/features/muse/services/museApi';
import { tryOnParams } from '@/features/calendar/outfits';
import { catalogProductById } from '@/features/catalog/api';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { SizeFitLabel } from '@/features/shop/components/SizeFitLabel';
import { sizeFit, sortBySizeFit, type SizeFit } from '@/features/shop/sizeFit';
import { isTryOnCategory } from '@/features/tryon/slots';
import { logProductEventsBatch } from '@/features/shop/productEvents';
import { effectivePrice } from '@/features/catalog/sale';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import {
  buildDailyOutfitFromMuse,
  loadCachedDailyOutfit,
  replaceOutfitInDailyCache,
  replacePieceInDailyCache,
  setDailyUpdateNotice,
} from '@/features/daily/dailyStore';
import { buildRecentOutfits } from '@/features/daily/recentOutfits';
import {
  accessoryPlace,
  pieceAccessoryPlace,
  slotFromMuseRole,
  type DailyPieceSlot,
} from '@/features/daily/types';

type Message = {
  id: string | number;
  from: 'user' | 'muse';
  text: string;
  outfit?: ChatOutfitPayload;
  product?: CatalogProduct;
};

const OCCASIONS: { label: string; value: ChatContext['occasion'] }[] = [
  { label: 'Casual', value: 'casual' },
  { label: 'Smart casual', value: 'smart-casual' },
  { label: 'Formal', value: 'formal' },
];

const SCHEDULES = ['Anytime', 'Tonight', 'Sat · evening', 'Sun · daytime'];

function weatherLabel(
  weather: ChatContext['weather'],
  place?: string | null,
) {
  const temp =
    typeof weather.temperature_c === 'number' ? `${weather.temperature_c}°` : '';
  const condition = weather.condition ? ` ${weather.condition}` : '';
  const base = `${temp}${condition}`.trim();
  if (place) {
    const short = place.split(',')[0]?.trim() || place;
    return base ? `${base}, ${short}` : short;
  }
  return base || 'Live weather';
}

/** A chat from history, with the weather and place of now. */
function reopenedContext(thread: MuseChatThread, now: ChatContext): ChatContext {
  const saved = thread.context as Partial<ChatContext>;
  const fromToday = localDateKey(new Date(thread.updated_at)) === localDateKey();
  return {
    ...DEFAULT_CHAT_CONTEXT,
    ...saved,
    // "Today's look" from another day isn't today's look any more.
    ...(fromToday ? {} : { dailyOutfit: undefined, startOutfitItemIds: undefined }),
    weather: now.weather,
    location: now.location,
    locationQuery: now.locationQuery,
    latitude: now.latitude,
    longitude: now.longitude,
  };
}

export default function MuseChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    context?: string;
    prompt?: string;
    piece?: string;
    shop?: string;
  }>();
  const isDailyContext = params.context === 'daily';
  const initialPrompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  const swapPieceParam =
    typeof params.piece === 'string' ? params.piece.trim().toLowerCase() : '';
  const shopEnabledParam = params.shop === '1' || params.shop === 'true';

  const insets = useSafeAreaInsets();
  const { user, profile, setProfile, refreshProfile } = useAuth();
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const nextMessageId = useRef(2);
  const autoStarted = useRef(false);
  const dailyPromptSent = useRef(false);
  const threadIdRef = useRef<string | null>(null);
  const memoryRef = useRef<MuseUserMemory>({ summary: '', facts: [] });

  const [wardrobe, setWardrobe] = useState<ClosetGarment[]>([]);
  const [context, setContext] = useState<ChatContext>(DEFAULT_CHAT_CONTEXT);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      from: 'muse',
      text: 'Hi, I’m building a first look from your closet. You can also tap a suggestion or type anything.',
    },
  ]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [threads, setThreads] = useState<MuseChatThread[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [memory, setMemory] = useState<MuseUserMemory>({ summary: '', facts: [] });
  const [activePlace, setActivePlaceState] = useState<UserPlace | null>(null);
  const [shopProduct, setShopProduct] = useState<CatalogProduct | null>(null);
  const [placesManagerOpen, setPlacesManagerOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingCloset, setLoadingCloset] = useState(true);

  const garmentById = useMemo(() => {
    const map = new Map<string, ClosetGarment>();
    for (const garment of wardrobe) map.set(garment.id, garment);
    return map;
  }, [wardrobe]);

  useEffect(() => {
    const applyHeight = (height: number) => {
      const next = Math.max(0, Math.round(height));
      setKeyboardOpen(next > 40);
      setKeyboardHeight(next > 40 ? next : 0);
      if (next > 40) {
        requestAnimationFrame(() =>
          listRef.current?.scrollToEnd({ animated: true }),
        );
      }
    };

    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = Keyboard.addListener(showEvent, (event) => {
      applyHeight(event.endCoordinates.height);
    });
    const onHide = Keyboard.addListener(hideEvent, () => applyHeight(0));
    // Android Gboard toolbar/frame changes after the first show event.
    const onFrame =
      Platform.OS === 'android'
        ? Keyboard.addListener('keyboardDidChangeFrame', (event) => {
            applyHeight(event.endCoordinates.height);
          })
        : null;

    return () => {
      onShow.remove();
      onHide.remove();
      onFrame?.remove();
    };
  }, []);

  const append = useCallback((entries: Message[]) => {
    setMessages((current) => [...current, ...entries]);
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const busyRef = useRef(false);
  const contextRef = useRef(context);
  contextRef.current = context;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  threadIdRef.current = threadId;
  memoryRef.current = memory;
  // Read when the chat opens. Saving a new city must not start the chat again.
  const profileLocationRef = useRef(profile?.location);
  profileLocationRef.current = profile?.location;

  const ensureThread = useCallback(async () => {
    if (!user?.id) return null;
    if (threadIdRef.current) return threadIdRef.current;
    const created = await createMuseThread(user.id, {
      title: isDailyContext ? "Today's look" : 'Muse chat',
      context: contextRef.current,
    });
    threadIdRef.current = created.id;
    setThreadId(created.id);
    return created.id;
  }, [user?.id, isDailyContext]);

  const askMuse = useCallback(
    async (
      text: string,
      options?: { silentUser?: boolean; wardrobeOverride?: ClosetGarment[] },
    ) => {
      const prompt = text.trim();
      if (!prompt || busyRef.current) return;
      if (!user?.id) {
        Alert.alert('Sign in', 'Sign in to chat with Muse about your closet.');
        return;
      }

      const closet = options?.wardrobeOverride ?? wardrobe;
      const before = messagesRef.current;
      // A chat is named after its first message.
      const firstMessage = !before.some((entry) => entry.from === 'user');
      if (!options?.silentUser) {
        append([
          {
            id: nextMessageId.current++,
            from: 'user',
            text: prompt,
          },
        ]);
        setDraft('');
      }

      busyRef.current = true;
      setBusy(true);
      try {
        const activeThreadId = await ensureThread();
        if (activeThreadId && !options?.silentUser) {
          void appendMuseMessage({
            threadId: activeThreadId,
            userId: user.id,
            role: 'user',
            content: prompt,
          }).catch(() => undefined);
          void touchMuseThread(activeThreadId, {
            title: firstMessage ? titleFromMessage(prompt) : undefined,
            context: contextRef.current,
          }).catch(() => undefined);
        }

        const history = before
          .filter((entry) => entry.text.trim())
          .slice(-20)
          .map((entry) => ({
            role: entry.from === 'user' ? ('user' as const) : ('assistant' as const),
            content: entry.text,
          }));
        const recentOutfits = await buildRecentOutfits({ userId: user.id });
        const reply = await replyToMuseChat({
          text: prompt,
          userId: user.id,
          wardrobe: closet,
          profile,
          context: contextRef.current,
          history,
          memorySummary: memoryRef.current.summary,
          memoryFacts: memoryRef.current.facts,
          recentOutfits,
        });
        setContext(reply.context);
        contextRef.current = reply.context;
        if (reply.memory) {
          setMemory(reply.memory);
          memoryRef.current = reply.memory;
          void saveMuseMemory(user.id, reply.memory).catch(() => undefined);
        }
        if (reply.homeLocation) {
          const city = reply.homeLocation;
          setContext((current) => {
            const next = {
              ...current,
              ...reply.context,
              location: city,
            };
            contextRef.current = next;
            return next;
          });
          void cityToPlace(user.id, city)
            .then((place) => {
              setActivePlaceState(place);
              void refreshProfile();
            })
            .catch(() => {
              void saveUserHomeLocation(user.id, city)
                .then((nextProfile) => setProfile(nextProfile))
                .catch(() => refreshProfile());
            });
        }
        append([
          {
            id: nextMessageId.current++,
            from: 'muse',
            text: reply.text,
            outfit: reply.outfit,
            product: reply.product,
          },
        ]);
        const chatMarketIds = [
          ...(reply.outfit?.outfit?.marketplace_items ?? []).map((item) => item.product_id),
          ...(reply.product?.id ? [reply.product.id] : []),
        ];
        if (chatMarketIds.length) {
          void logProductEventsBatch(chatMarketIds, 'muse_suggested', 'muse');
        }
        if (activeThreadId) {
          void appendMuseMessage({
            threadId: activeThreadId,
            userId: user.id,
            role: 'muse',
            content: reply.text,
            payload: {
              outfit: reply.outfit,
              product: reply.product,
            },
          }).catch(() => undefined);
          void touchMuseThread(activeThreadId, {
            context: reply.context,
          }).catch(() => undefined);
        }
      } catch (error) {
        append([
          {
            id: nextMessageId.current++,
            from: 'muse',
            text: authErrorMessage(error),
          },
        ]);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [append, ensureThread, profile, refreshProfile, setProfile, user?.id, wardrobe],
  );

  useEffect(() => {
    let cancelled = false;
    autoStarted.current = false;

    async function loadCloset() {
      if (!user?.id) {
        if (cancelled) return;
        setWardrobe([]);
        setLoadingCloset(false);
        setThreadId(null);
        threadIdRef.current = null;
        setMessages([
          {
            id: 1,
            from: 'muse',
            text: 'Sign in so I can style outfits from your closet.',
          },
        ]);
        return;
      }

      setLoadingCloset(true);
      void loadChatCatalog().catch(() => undefined);
      try {
        // Active place (home/work/uni) with coords → live weather.
        const weatherOff = profile?.weather_aware === false;
        const { place: placeRow, source: autoSource } = weatherOff
          ? { place: null, source: null }
          : await findActivePlace(user.id, profileLocationRef.current).catch(() => ({
              place: null,
              source: null,
            }));

        if (cancelled) return;
        setActivePlaceState(placeRow);

        const location = weatherOff
          ? null
          : placeRow?.query_name ||
            placeRow?.label ||
            profileLocationRef.current?.trim() ||
            null;
        const coords =
          placeRow?.latitude != null && placeRow?.longitude != null
            ? {
                latitude: placeRow.latitude,
                longitude: placeRow.longitude,
                label: placeRow.label,
              }
            : null;

        const [rows, live, storedMemory, existingThreads] = await Promise.all([
          fetchClosetGarments(user.id),
          location || coords
            ? resolveLiveWeather(location, coords)
            : Promise.resolve(null),
          loadMuseMemory(user.id).catch(() => ({
            summary: '',
            facts: [] as string[],
          })),
          listMuseThreads(user.id).catch(() => [] as MuseChatThread[]),
        ]);
        if (cancelled) return;

        setMemory(storedMemory);
        memoryRef.current = storedMemory;
        setThreads(existingThreads);

        const weatherBase = {
          ...DEFAULT_CHAT_CONTEXT,
          weather:
            live?.source === 'live' && live.weather ? live.weather : {},
          location:
            (placeRow ? placeChipLabel(placeRow) : undefined) ??
            (live?.source === 'live' ? live.label : undefined) ??
            location ??
            undefined,
          locationQuery: placeRow?.query_name || location || undefined,
          latitude:
            placeRow?.latitude ??
            (live?.source === 'live' ? live.latitude : undefined),
          longitude:
            placeRow?.longitude ??
            (live?.source === 'live' ? live.longitude : undefined),
        };

        if (isDailyContext) {
          const cachedDaily = await loadCachedDailyOutfit(user.id);
          if (cancelled) return;
          const dailyContext: ChatContext = {
            ...weatherBase,
            occasion: cachedDaily?.occasion ?? 'casual',
            occasionLabel:
              cachedDaily?.occasion === 'formal'
                ? 'Formal'
                : cachedDaily?.occasion === 'smart-casual'
                  ? 'Smart casual'
                  : 'Casual',
            weather: Object.keys(weatherBase.weather).length
              ? weatherBase.weather
              : (cachedDaily?.weather ?? {}),
            lastOutfitItemIds: cachedDaily?.pieces.map((p) => p.id) ?? [],
            dailyOutfit: cachedDaily
              ? {
                  recommendationId: cachedDaily.recommendationId,
                  outfitId: cachedDaily.outfitId,
                  pieces: cachedDaily.pieces.map((p) => ({
                    id: p.id,
                    slot: p.slot,
                    name: p.name,
                    source: p.source,
                  })),
                  reason: cachedDaily.reason,
                }
              : undefined,
            enableMarketplace: shopEnabledParam,
            startOutfitItemIds: cachedDaily?.pieces.map((p) => p.id),
          };
          setContext(dailyContext);
          contextRef.current = dailyContext;
          setWardrobe(rows);
          // The chat is saved with the first message, so opening it leaves nothing behind.
          setThreadId(null);
          threadIdRef.current = null;
          autoStarted.current = true;
          setMessages([
            {
              id: 1,
              from: 'muse',
              text: cachedDaily
                ? `I have today's ${cachedDaily.pieces.length}-piece look pulled up. Tell me what you'd like to swap or adjust.`
                : 'Tell me what you want to adjust for today’s outfit.',
            },
          ]);
          return;
        }

        const latest = existingThreads[0] ?? null;
        if (latest) {
          const stored = await loadMuseMessages(latest.id).catch(() => []);
          if (cancelled) return;
          // Always prefer fresh live weather over a stale saved "rain" chip.
          const restoredContext = reopenedContext(latest, weatherBase);
          setContext(restoredContext);
          contextRef.current = restoredContext;
          setThreadId(latest.id);
          threadIdRef.current = latest.id;
          setWardrobe(rows);

          if (stored.length > 0) {
            nextMessageId.current = stored.length + 2;
            setMessages(
              stored.map((row, index) => ({
                id: row.id || index + 1,
                from: row.role === 'user' ? ('user' as const) : ('muse' as const),
                text: row.content,
                outfit: row.payload?.outfit,
                product: row.payload?.product,
              })),
            );
            autoStarted.current = true;
          } else {
            const placeName = live?.source === 'live' ? live.label : location;
            const weatherHint = weatherOff
              ? ''
              : !location
              ? ' Allow location (or set your city in profile) so I can use live weather.'
              : live?.source === 'live'
                ? ` Live weather near ${placeName}${autoSource && autoSource !== 'profile' ? ' (detected automatically)' : ''}.`
                : live?.source === 'unavailable'
                  ? ` ${live.reason}`
                  : '';
            setMessages([
              {
                id: 1,
                from: 'muse',
                text:
                  rows.length === 0
                    ? 'Your closet is empty. Add a few pieces, then I will style you from what you own.'
                    : `Welcome back — I still remember your style notes. ${rows.length} piece${rows.length === 1 ? '' : 's'} in your closet.${weatherHint}`,
              },
            ]);
          }
          return;
        }

        setContext(weatherBase);
        contextRef.current = weatherBase;
        setWardrobe(rows);
        setThreadId(null);
        threadIdRef.current = null;
        const placeName = live?.source === 'live' ? live.label : location;
        const weatherHint = weatherOff
              ? ''
              : !location
          ? ' Allow location (or set your city in profile) so I can use live weather.'
          : live?.source === 'live'
            ? ` Live weather near ${placeName}${autoSource && autoSource !== 'profile' ? ' (detected automatically)' : ''}.`
            : live?.source === 'unavailable'
              ? ` ${live.reason}`
              : '';
        setMessages([
          {
            id: 1,
            from: 'muse',
            text:
              rows.length === 0
                ? 'Your closet is empty. Add a few pieces, then I will style you from what you own.'
                : `I found ${rows.length} piece${rows.length === 1 ? '' : 's'} in your closet — ask me anything.${weatherHint}`,
          },
        ]);
      } catch (error) {
        if (cancelled) return;
        setMessages([
          {
            id: nextMessageId.current++,
            from: 'muse',
            text: `I could not load your closet. ${authErrorMessage(error)}`,
          },
        ]);
      } finally {
        if (!cancelled) setLoadingCloset(false);
      }
    }

    void loadCloset();
    return () => {
      cancelled = true;
    };
  }, [
    user?.id,
    profile?.weather_aware,
    isDailyContext,
    shopEnabledParam,
  ]);

  useEffect(() => {
    if (loadingCloset || autoStarted.current || !user?.id) {
      return;
    }
    autoStarted.current = true;
    append([
      {
        id: nextMessageId.current++,
        from: 'muse',
        text:
          wardrobe.length === 0
            ? 'Add a few closet pieces, then ask me anything about outfits, weather, trips, or shopping for your wardrobe.'
            : 'Hi — I am Muse, your Closette stylist. I remember your preferences across chats. Ask about outfits, weather, travel, or shopping.',
      },
    ]);
  }, [append, loadingCloset, user?.id, wardrobe.length]);

  useEffect(() => {
    if (
      !isDailyContext ||
      !initialPrompt ||
      loadingCloset ||
      dailyPromptSent.current ||
      !user?.id
    ) {
      return;
    }
    dailyPromptSent.current = true;
    void askMuse(initialPrompt);
  }, [askMuse, initialPrompt, isDailyContext, loadingCloset, user?.id]);

  const useOutfitForToday = async (payload: ChatOutfitPayload) => {
    if (!user?.id) return;
    const byId = new Map<string, ClosetGarment>();
    for (const item of wardrobe) byId.set(item.id, item);

    const built = withShopPieces(
      buildDailyOutfitFromMuse({
        outfit: payload.outfit,
        recommendationId: payload.recommendationId,
        wardrobeById: byId,
        occasion: contextRef.current.occasion,
        weather: contextRef.current.weather,
      }),
      payload.outfit,
    );

    // After several swaps in a row the whole look is new, not just the first piece.
    const before = new Set(contextRef.current.startOutfitItemIds ?? []);
    const changed = built.pieces.filter((piece) => !before.has(piece.id)).length;

    if (swapPieceParam && !(before.size && changed > 1)) {
      const targetSlot: DailyPieceSlot = slotFromMuseRole(swapPieceParam);
      const inSlot = built.pieces.filter((p) => p.slot === targetSlot);
      const replacement =
        targetSlot === 'accessory'
          ? (inSlot.find((p) => pieceAccessoryPlace(p) === accessoryPlace(swapPieceParam)) ??
            inSlot[0])
          : inSlot[0];
      if (replacement) {
        await replacePieceInDailyCache(user.id, targetSlot, replacement);
        setDailyUpdateNotice("Updated today's look");
        router.back();
        return;
      }
    }

    await replaceOutfitInDailyCache(user.id, built);
    setDailyUpdateNotice("Updated today's look");
    router.back();
  };

  const sendMessage = (raw = draft) => {
    void askMuse(raw);
  };

  const openHistory = () => {
    if (!user?.id) {
      Alert.alert('Sign in', 'Sign in to see your Muse chat history.');
      return;
    }
    void (async () => {
      try {
        const rows = await listMuseThreads(user.id);
        setThreads(rows);
        setHistoryOpen(true);
      } catch (error) {
        Alert.alert('History', authErrorMessage(error));
      }
    })();
  };

  const openThread = async (thread: MuseChatThread) => {
    try {
      const stored = await loadMuseMessages(thread.id);
      setThreadId(thread.id);
      threadIdRef.current = thread.id;
      const nextContext = reopenedContext(thread, contextRef.current);
      setContext(nextContext);
      contextRef.current = nextContext;
      nextMessageId.current = stored.length + 2;
      setMessages(
        stored.length
          ? stored.map((row, index) => ({
              id: row.id || index + 1,
              from: row.role === 'user' ? ('user' as const) : ('muse' as const),
              text: row.content,
              outfit: row.payload?.outfit,
              product: row.payload?.product,
            }))
          : [
              {
                id: 1,
                from: 'muse' as const,
                text: 'This chat is empty — ask me for an outfit anytime.',
              },
            ],
      );
      autoStarted.current = true;
      setHistoryOpen(false);
    } catch (error) {
      Alert.alert('History', authErrorMessage(error));
    }
  };

  const resetChat = () => {
    Alert.alert('Start a new chat?', 'Your past chats stay in History. Memory about you is kept.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New chat',
        onPress: () => {
          void (async () => {
            if (!user?.id) return;
            setThreadId(null);
            threadIdRef.current = null;
            nextMessageId.current = 2;
            setDraft('');
            setMessages([
              {
                id: 1,
                from: 'muse',
                text: 'Fresh chat — I still remember your style. What are we dressing for?',
              },
            ]);
            autoStarted.current = true;
            const rows = await listMuseThreads(user.id).catch(() => []);
            setThreads(rows);
          })().catch((error) => Alert.alert('Chat', authErrorMessage(error)));
        },
      },
    ]);
  };

  const applyContextAndRefresh = (
    patch: Partial<ChatContext>,
    prompt: string,
  ) => {
    setContext((current) => {
      const next = { ...current, ...patch };
      contextRef.current = next;
      return next;
    });
    void askMuse(prompt, { silentUser: true });
  };

  const pickOccasion = () => {
    Alert.alert('Occasion', 'Choose an occasion for your outfit.', [
      ...OCCASIONS.map((entry) => ({
        text: entry.label,
        onPress: () =>
          applyContextAndRefresh(
            { occasion: entry.value, occasionLabel: entry.label },
            `Suggest an outfit for ${entry.label.toLowerCase()} with this weather`,
          ),
      })),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const pickSchedule = () => {
    Alert.alert('Schedule', 'Choose a day and time.', [
      ...SCHEDULES.map((label) => ({
        text: label,
        onPress: () =>
          applyContextAndRefresh(
            { scheduleLabel: label },
            `Suggest an outfit for ${label.toLowerCase()}`,
          ),
      })),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const applyPlaceWeather = (place: UserPlace) => {
    setActivePlaceState(place);
    setPlacesManagerOpen(false);
    const coords =
      place.latitude != null && place.longitude != null
        ? {
            latitude: place.latitude,
            longitude: place.longitude,
            label: place.label,
          }
        : null;
    void resolveLiveWeather(place.query_name || place.label, coords).then(
      (live) => {
        if (live.source !== 'live' || !live.weather) {
          Alert.alert(
            'Weather',
            live.source === 'unavailable'
              ? live.reason
              : 'Live weather unavailable.',
          );
          return;
        }
        const when = place.for_date
          ? ` for ${placeChipLabel(place)}`
          : ` at ${placeChipLabel(place)}`;
        applyContextAndRefresh(
          {
            weather: live.weather,
            location: placeChipLabel(place),
            locationQuery: place.query_name || place.label,
            latitude: place.latitude ?? undefined,
            longitude: place.longitude ?? undefined,
          },
          `Dress me for the weather${when}`,
        );
      },
    );
  };

  const pickWeather = () => {
    if (!user?.id) {
      Alert.alert('Sign in', 'Sign in to manage your places.');
      return;
    }
    if (profile?.weather_aware === false) {
      router.navigate('/profile');
      return;
    }
    setPlacesManagerOpen(true);
  };

  const tryOutfit = (payload: ChatOutfitPayload) => {
    const { pieces } = withShopPieces(
      buildDailyOutfitFromMuse({
        outfit: payload.outfit,
        recommendationId: payload.recommendationId,
        wardrobeById: garmentById,
        occasion: contextRef.current.occasion,
      }),
      payload.outfit,
    );
    const params = tryOnParams(pieces);
    if (Object.keys(params).length) router.push({ pathname: '/see-it-on-me', params });
    else Alert.alert('See it on me', 'This look has no clothes to try on.');
  };

  const feedback = async (
    payload: ChatOutfitPayload,
    action: 'like' | 'save' | 'dismiss',
  ) => {
    if (!user?.id) return;
    try {
      if (action === 'save') {
        const { pieces, occasion } = withShopPieces(
          buildDailyOutfitFromMuse({
            outfit: payload.outfit,
            recommendationId: payload.recommendationId,
            wardrobeById: garmentById,
            occasion: contextRef.current.occasion,
          }),
          payload.outfit,
        );
        const look = {
          pieces,
          occasion,
          recommendationId: payload.recommendationId,
          outfitId: payload.outfit.outfit_id,
        };
        await saveOutfit(user.id, 'muse', look);
        tellMuse(user.id, look, 'save');
        Alert.alert('Saved', 'Find it in My Closet, under Outfits.');
        return;
      }
      await sendOutfitFeedback({
        recommendationId: payload.recommendationId,
        outfitId: payload.outfit.outfit_id,
        action,
        userId: user.id,
      });
      Alert.alert(
        action === 'like' ? 'Liked' : 'Dismissed',
        'Muse will use that signal when ranking later looks.',
      );
    } catch (error) {
      Alert.alert('Muse', authErrorMessage(error));
    }
  };

  const messageShopPicks = (message: Message) => {
    const picks: Array<{
      id: string;
      name: string;
      brandName: string;
      price: number | null;
      imageUrl: string;
      category: string | null;
      fit: SizeFit;
      catalogProduct?: CatalogProduct;
    }> = [];
    const seen = new Set<string>();

    const addFromCatalog = (product: CatalogProduct) => {
      if (seen.has(product.id)) return;
      if (product.photoStatus !== 'approved' || !product.imageUrl) return;
      seen.add(product.id);
      picks.push({
        id: product.id,
        name: product.name,
        brandName: product.brandName,
        price: effectivePrice(product),
        imageUrl: product.imageUrl,
        category: product.category,
        fit: sizeFit(product, profile),
        catalogProduct: product,
      });
    };

    for (const item of message.outfit?.outfit.marketplace_items ?? []) {
      if (seen.has(item.product_id)) continue;
      const fromCatalog = catalogProductById(item.product_id);
      if (fromCatalog) {
        addFromCatalog(fromCatalog);
        continue;
      }
      if (!item.image_url) continue;
      seen.add(item.product_id);
      picks.push({
        id: item.product_id,
        name: item.name?.trim() || item.subcategory || item.category || 'Shop piece',
        brandName: item.brand?.trim() || 'Closette Shop',
        price: typeof item.price === 'number' ? item.price : null,
        imageUrl: item.image_url,
        category: item.category ?? null,
        fit: sizeFit(
          {
            category: item.category ?? null,
            subcategory: item.subcategory ?? null,
            sizes: item.sizes ?? [],
          },
          profile,
        ),
      });
    }

    if (message.product) {
      addFromCatalog(message.product);
    }

    return sortBySizeFit(picks, (pick) => pick.fit);
  };

  const confirmDeleteThread = (thread: MuseChatThread) => {
    Alert.alert('Delete chat?', 'This removes the conversation only.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteMuseThread(thread.id)
            .then(async () => {
              if (!user?.id) return;
              const rows = await listMuseThreads(user.id);
              setThreads(rows);
              if (threadId !== thread.id) return;
              setThreadId(null);
              threadIdRef.current = null;
              setMessages([
                {
                  id: 1,
                  from: 'muse',
                  text: 'That chat was deleted. Ask me for a new look anytime.',
                },
              ]);
            })
            .catch((error) => Alert.alert('History', authErrorMessage(error)));
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <TopBar
        title="Muse chat"
        onBack={() => router.replace('/muse')}
        right={
          <IconButton
            icon={{ ios: 'clock.arrow.circlepath', android: 'history', web: 'history' }}
            label="Chat history"
            onPress={openHistory}
          />
        }
      />

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.contextRow}>
          <Chip label={context.occasionLabel} on onPress={pickOccasion} />
          <Chip label={context.scheduleLabel} onPress={pickSchedule} />
          <Chip
            label={
              profile?.weather_aware === false && !context.location
                ? 'Weather off'
                : weatherLabel(context.weather, context.location)
            }
            icon={{ ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' }}
            onPress={pickWeather}
          />
        </ScrollView>
      </View>

      <ScrollView
        ref={listRef}
        style={styles.messages}
        contentContainerStyle={styles.messageList}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}>
        {loadingCloset ? <HookLoader size={30} body="Loading your closet…" style={styles.loading} /> : null}

        {messages.map((message) =>
          message.from === 'user' ? (
            <View key={message.id} style={styles.userBubble}>
              <Text style={styles.text}>{message.text}</Text>
            </View>
          ) : (
            <View key={message.id} style={styles.museRow}>
              <Hook size={20} />
              <View style={styles.museContent}>
                <Text style={styles.text}>{message.text}</Text>

                {message.outfit ? (
                  <View style={styles.card}>
                    <OutfitCollage
                      pieces={outfitBoardPieces(message.outfit.outfit, garmentById)}
                      size="full"
                      style={styles.board}
                      tagShop
                      onPressPiece={(piece) => {
                        const product =
                          piece.source === 'shop' ? catalogProductById(piece.id) : undefined;
                        if (product) setShopProduct(product);
                      }}
                    />
                    <View>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {message.outfit.title}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {Math.round(message.outfit.score * 100)}% match
                      </Text>
                    </View>
                    <View style={styles.cardActions}>
                      <ClosetButton
                        label={isDailyContext ? 'Use for today' : 'Try it on'}
                        compact
                        onPress={() => {
                          if (isDailyContext) void useOutfitForToday(message.outfit!);
                          else tryOutfit(message.outfit!);
                        }}
                        style={styles.cardMain}
                      />
                      <IconButton
                        icon={{ ios: 'bookmark', android: 'bookmark_border', web: 'bookmark_border' }}
                        label="Save outfit"
                        onPress={() => void feedback(message.outfit!, 'save')}
                      />
                      <IconButton
                        icon={{ ios: 'heart', android: 'favorite_border', web: 'favorite_border' }}
                        label="Like outfit"
                        onPress={() => void feedback(message.outfit!, 'like')}
                      />
                      {isDailyContext ? (
                        <IconButton
                          icon={Icons.person}
                          label="See it on me"
                          onPress={() => tryOutfit(message.outfit!)}
                        />
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {messageShopPicks(message).map((pick) => (
                  <Pressable
                    key={`${message.id}-shop-${pick.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${pick.name} from ${pick.brandName}`}
                    style={styles.pick}
                    onPress={() => {
                      if (pick.catalogProduct) setShopProduct(pick.catalogProduct);
                    }}>
                    <View style={styles.pickPhoto}>
                      <Image
                        source={{ uri: pick.imageUrl }}
                        style={styles.pickImage}
                        contentFit="contain"
                      />
                    </View>
                    <View style={styles.pickWords}>
                      <Text style={styles.pickName} numberOfLines={1}>
                        {pick.name}
                      </Text>
                      <Text style={styles.pickMeta} numberOfLines={1}>
                        {[pick.brandName, pick.price != null ? formatPrice(pick.price) : null]
                          .filter(Boolean)
                          .join(', ')}
                      </Text>
                      <SizeFitLabel fit={pick.fit} />
                    </View>
                    {pick.catalogProduct ? (
                      <View style={styles.pickActions}>
                        {isTryOnCategory(pick.category) ? (
                          <IconButton
                            icon={Icons.person}
                            label={`Try on ${pick.name}`}
                            size={36}
                            onPress={() =>
                              router.push({
                                pathname: '/see-it-on-me',
                                params: { product: pick.id },
                              })
                            }
                          />
                        ) : null}
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setShopProduct(pick.catalogProduct!)}
                          style={styles.view}>
                          <Text style={styles.viewText}>View</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            </View>
          ),
        )}

        {busy ? (
          <View style={styles.museRow}>
            <HookLoader size={20} />
            <Text style={styles.busyText}>Styling from your closet and the shop…</Text>
          </View>
        ) : null}
      </ScrollView>

      {!keyboardOpen ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.starters}
          contentContainerStyle={styles.starterRow}>
          {MUSE_CHAT_STARTERS.map((prompt) => (
            <Chip key={prompt} label={prompt} disabled={busy} onPress={() => void sendMessage(prompt)} />
          ))}
        </ScrollView>
      ) : null}

      <View
        style={[
          styles.composerDock,
          {
            // Classic chat pattern: push the composer above the keyboard.
            // app.json uses android.softwareKeyboardLayoutMode=pan so this
            // margin is the single source of truth (no double-resize fight).
            marginBottom: keyboardOpen ? keyboardHeight : Math.max(insets.bottom, 8),
            paddingBottom: keyboardOpen ? 10 : 8,
          },
        ]}>
        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => void sendMessage()}
            returnKeyType="send"
            blurOnSubmit={false}
            editable={!busy}
            placeholder="Ask Muse about an event or vibe…"
            placeholderTextColor={Closet.muted}
            keyboardAppearance="dark"
            style={styles.input}
          />
          <IconButton
            icon={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' }}
            label="Send message"
            tone="brass"
            size={38}
            disabled={busy || !draft.trim()}
            onPress={() => void sendMessage()}
          />
        </View>
      </View>

      <FeaturedProductSheet
        product={shopProduct}
        source="muse"
        onClose={() => setShopProduct(null)}
      />
      {user?.id ? (
        <PlacesManagerModal
          visible={placesManagerOpen}
          userId={user.id}
          onClose={() => setPlacesManagerOpen(false)}
          onActivePlace={applyPlaceWeather}
          onNoPlaces={() => {
            setActivePlaceState(null);
            setContext((current) => ({
              ...current,
              weather: {},
              location: undefined,
              locationQuery: undefined,
              latitude: undefined,
              longitude: undefined,
            }));
            void refreshProfile();
          }}
        />
      ) : null}

      <Modal
        visible={historyOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setHistoryOpen(false)}>
        <View style={[styles.room, { paddingTop: insets.top }]}>
          <TopBar title="Chat history" onBack={() => setHistoryOpen(false)} />
          <ScrollView contentContainerStyle={styles.history} showsVerticalScrollIndicator={false}>
            {threads.length === 0 ? (
              <Text style={styles.historyEmpty}>No saved chats yet.</Text>
            ) : (
              threads.map((thread) => (
                <Pressable
                  key={thread.id}
                  accessibilityRole="button"
                  onPress={() => void openThread(thread)}
                  style={styles.thread}>
                  <View style={styles.pickWords}>
                    <Text style={styles.pickName} numberOfLines={1}>
                      {thread.title || 'Muse chat'}
                    </Text>
                    <Text style={styles.pickMeta}>
                      {new Date(thread.updated_at).toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete chat"
                    hitSlop={10}
                    onPress={() => confirmDeleteThread(thread)}>
                    <SymbolView
                      name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                      size={18}
                      tintColor={Closet.muted}
                    />
                  </Pressable>
                  <BrassPull />
                </Pressable>
              ))
            )}
            {memory.summary || memory.facts.length ? (
              <View style={styles.memory}>
                <Text style={styles.memoryTitle}>What Muse remembers</Text>
                {memory.summary ? <Text style={styles.memoryText}>{memory.summary}</Text> : null}
                <View style={styles.facts}>
                  {memory.facts.slice(-6).map((fact) => (
                    <View key={fact} style={styles.fact}>
                      <Text style={styles.factText}>{fact}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
          <View style={[styles.historyFooter, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
            <ClosetButton
              label="Start a new conversation"
              onPress={() => {
                setHistoryOpen(false);
                resetChat();
              }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  contextRow: { gap: 8, paddingTop: 4, paddingHorizontal: PageGutter, paddingBottom: 12 },
  messages: { flex: 1 },
  messageList: { paddingHorizontal: PageGutter, paddingBottom: 18, gap: 14 },
  loading: { paddingVertical: 16 },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '84%',
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 18,
    borderBottomRightRadius: 5,
    backgroundColor: Closet.edge,
  },
  text: { ...Type.body, color: Closet.ivory },
  museRow: { flexDirection: 'row', gap: 10 },
  museContent: { flex: 1, gap: 10 },
  busyText: { flex: 1, ...Type.body, color: Closet.muted },
  card: { padding: 12, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: Closet.edge, ...Surface.drawer },
  board: { width: '100%', height: 250, borderRadius: 12 },
  cardTitle: { ...Type.label, color: Closet.ivory },
  cardMeta: { ...Type.small, color: Closet.muted },
  cardActions: { flexDirection: 'row', gap: 8 },
  cardMain: { flex: 1, paddingHorizontal: 8 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  pickPhoto: { width: 62, height: 62, borderRadius: 12, padding: 5, backgroundColor: Closet.lining },
  pickImage: { width: '100%', height: '100%' },
  pickWords: { flex: 1, gap: 1 },
  pickName: { ...Type.label, color: Closet.ivory },
  pickMeta: { ...Type.small, color: Closet.muted },
  pickActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  view: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Closet.brass,
  },
  viewText: { ...Type.smallBold, color: Closet.ivory },
  starters: { flexGrow: 0 },
  starterRow: { gap: 8, paddingHorizontal: PageGutter, paddingVertical: 8 },
  composerDock: { paddingHorizontal: PageGutter, paddingTop: 4 },
  composer: {
    minHeight: 52,
    borderRadius: 26,
    paddingLeft: 18,
    paddingRight: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Closet.night,
    borderWidth: 1,
    borderColor: Closet.edge,
  },
  input: { flex: 1, height: 50, fontFamily: Typeface.body, fontSize: 15, color: Closet.ivory },
  history: { paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 20, gap: 12 },
  historyEmpty: { ...Type.body, color: Closet.muted, textAlign: 'center', paddingVertical: 32 },
  historyFooter: { paddingHorizontal: PageGutter, paddingTop: 10 },
  thread: {
    minHeight: 72,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  memory: { gap: 12, padding: 18, borderRadius: 18, backgroundColor: Closet.lining },
  memoryTitle: { ...Type.headingSmall, color: Closet.ink },
  memoryText: { ...Type.small, color: Closet.mutedInk },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Closet.ink,
  },
  factText: { ...Type.smallBold, color: Closet.ink },
});
