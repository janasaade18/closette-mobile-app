import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import {
  Chip,
  ClosetButton,
  EmptyHangers,
  HookLoader,
  IconButton,
  Icons,
  LitBox,
  PageHeading,
  SectionTitle,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { tryOnParams } from '@/features/calendar/outfits';
import { tellMuse } from '@/features/calendar/placeOutfit';
import { saveOutfit, unsaveOutfit } from '@/features/calendar/services/outfitsApi';
import {
  fetchClosetGarments,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitBoard } from '@/features/daily/components/OutfitBoard';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';
import { buildDailyOutfitFromMuse, localDateKey } from '@/features/daily/dailyStore';
import { buildRecentOutfits } from '@/features/daily/recentOutfits';
import { MarketplaceProductTile } from '@/features/muse/components/MarketplaceProductTile';
import { catalogProductById, fetchMuseMarketplaceProducts } from '@/features/catalog/api';
import { effectivePrice } from '@/features/catalog/sale';
import type { CatalogProduct } from '@/features/catalog/types';
import { logProductEventsBatch } from '@/features/shop/productEvents';
import {
  museBaseUrl,
  packTravel,
  rankingSummary,
  recommendOutfits,
  sendOutfitFeedback,
  type MuseFeedbackAction,
  type MuseMarketplaceItem,
  type MuseOccasion,
  type MuseOutfit,
  type MuseRecommendResponse,
  type MuseTravelPackResponse,
  type MuseWeather,
} from '@/features/muse/services/museApi';
import { outfitBoardPieces, withShopPieces } from '@/features/muse/utils/outfitBoard';
import { PlacesManagerModal } from '@/features/muse/components/PlacesManagerModal';
import type { UserPlace } from '@/features/muse/services/userPlaces';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { useTodayWeather } from '@/features/weather/useTodayWeather';
import { weatherIcon } from '@/features/weather/weatherIcon';

const OCCASIONS: { label: string; value: MuseOccasion }[] = [
  { label: 'Casual', value: 'casual' },
  { label: 'Uni', value: 'smart-casual' },
  { label: 'Formal', value: 'formal' },
];

function scoreLabel(score: number) {
  return `${Math.round(score * 100)}%`;
}

function outfitTitle(outfit: MuseOutfit, occasionLabel: string) {
  const primary = outfit.reasons?.[0];
  if (primary && !/marketplace|completed with/i.test(primary)) {
    return primary.replace(/\.$/, '');
  }
  return `${occasionLabel} look`;
}

function buildWeekDays(
  occasion: MuseOccasion,
  forecast: Array<{ date: string; weather: MuseWeather }>,
  fallbackWeather: MuseWeather,
) {
  const occasions: MuseOccasion[] = [
    occasion,
    occasion === 'formal' ? 'smart-casual' : 'casual',
    'casual',
    'smart-casual',
    'casual',
    'smart-casual',
    occasion === 'formal' ? 'formal' : 'smart-casual',
  ];
  return occasions.map((dayOccasion, index) => {
    const day = forecast[index];
    return {
      date: day?.date ?? `day-${index + 1}`,
      label: day?.date ? day.date : `Day ${index + 1}`,
      occasion: dayOccasion,
      weather: day?.weather ?? fallbackWeather,
    };
  });
}

function resolveMarketProduct(item: MuseMarketplaceItem) {
  const fromCatalog = catalogProductById(item.product_id);
  if (fromCatalog) {
    if (fromCatalog.photoStatus !== 'approved' || !fromCatalog.imageUrl) return null;
    return {
      id: fromCatalog.id,
      name: fromCatalog.name,
      brand: fromCatalog.brandName,
      price: effectivePrice(fromCatalog) ?? 0,
      currency: 'USD',
      category: fromCatalog.category ?? undefined,
      image_url: fromCatalog.imageUrl,
      in_stock: fromCatalog.isActive && !fromCatalog.outOfStock,
    };
  }
  if (!item.image_url && !item.name) return null;
  return {
    id: item.product_id,
    name: item.name ?? item.subcategory ?? item.category ?? 'Partner piece',
    brand: item.brand ?? 'Partner',
    price: item.price ?? 0,
    currency: item.currency ?? 'USD',
    category: item.category,
    subcategory: item.subcategory,
    colors: item.colors,
    image_url: item.image_url ?? '',
    in_stock: true,
    source: 'marketplace' as const,
  };
}

type MuseMode = 'outfits' | 'travel';

/** Looks stay on screen this long, so the weather in them is still right. */
const LOOKS_STAY_MS = 30 * 60_000;

const closetKey = (rows: ClosetGarment[]) =>
  rows
    .map((garment) => garment.id)
    .sort()
    .join(',');

const WEEK = [0, 1, 2, 3, 4, 5, 6];

function weekDate(index: number) {
  const date = new Date();
  date.setDate(date.getDate() + index);
  return date;
}

export default function MuseScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();

  const [garments, setGarments] = useState<ClosetGarment[]>([]);
  const [result, setResult] = useState<MuseRecommendResponse | null>(null);
  const [travel, setTravel] = useState<MuseTravelPackResponse | null>(null);
  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(null);
  const [occasion, setOccasion] = useState<MuseOccasion>('smart-casual');
  const {
    weather,
    placeName: weatherPlace,
    weatherOff,
    forecastDays,
    refresh: refreshWeather,
  } = useTodayWeather({ includeForecast: true, autoFetch: false });
  const [shopProduct, setShopProduct] = useState<CatalogProduct | null>(null);
  const [placesManagerOpen, setPlacesManagerOpen] = useState(false);
  const [mode, setMode] = useState<MuseMode>('outfits');
  /** The open day of the week strip. Today is 0. */
  const [dayIndex, setDayIndex] = useState(0);
  const [marketplaceOn, setMarketplaceOn] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);

  const garmentById = useMemo(() => {
    const map = new Map<string, ClosetGarment>();
    for (const garment of garments) map.set(garment.id, garment);
    return map;
  }, [garments]);

  const occasionLabel =
    OCCASIONS.find((entry) => entry.value === occasion)?.label ?? 'Casual';

  /** Only the newest request may change the screen. */
  const requestRef = useRef(0);
  /** What the looks on screen were made from, to tell whether they still hold. */
  const loadedRef = useRef<{ key: string; closet: string; at: number } | null>(null);
  const loadKey = [
    user?.id,
    localDateKey(),
    occasion,
    mode,
    marketplaceOn,
    profile?.location,
    profile?.weather_aware,
    profile?.gender,
    profile?.top_size,
    profile?.bottom_size,
    profile?.preferred_styles?.join('|'),
    profile?.preferred_colors?.join('|'),
  ].join('~');

  const loadRecommendations = useCallback(async () => {
    const request = ++requestRef.current;
    const isNewest = () => request === requestRef.current;
    if (!user?.id) {
      setGarments([]);
      setResult(null);
      setTravel(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      setError(null);
      const todayWx = await refreshWeather({ includeForecast: true });
      if (!isNewest()) return;
      const activeWeather = todayWx.weather;
      const forecastDays = todayWx.forecastDays;
      if (todayWx.error) {
        setError(todayWx.error);
      }

      const rows = await fetchClosetGarments(user.id);
      if (!isNewest()) return;
      setGarments(rows);
      const loaded = { key: loadKey, closet: closetKey(rows), at: Date.now() };

      if (rows.length === 0) {
        setResult({
          api_version: 'v1',
          model_version: 'muse-v1',
          status: 'empty_wardrobe',
          recommendation_id: '',
          recommendations: [],
          message: 'Add garments to your closet to get Muse outfits.',
        });
        setTravel(null);
        setSelectedOutfitId(null);
        loadedRef.current = loaded;
        return;
      }

      const marketplace = marketplaceOn
        ? {
            enabled: true,
            include_mixed: true,
            max_products: 36,
          }
        : undefined;

      if (mode === 'travel') {
        const packed = await packTravel({
          userId: user.id,
          wardrobe: rows,
          destination: {
            name: todayWx.placeName ?? profile?.location ?? 'This week',
          },
          days: buildWeekDays(occasion, forecastDays, activeWeather),
          luggage: { max_items: 18, prefer_rewear: true, max_core_reuses: 2 },
          marketplace,
          marketplaceProducts: marketplaceOn
            ? await fetchMuseMarketplaceProducts(profile)
            : undefined,
          profile,
        });
        if (!isNewest()) return;
        setTravel(packed);
        setResult(null);
        setSelectedOutfitId(null);
        const travelMarketIds = (packed.marketplace_suggestions ?? []).map(
          (item) => item.product_id,
        );
        if (travelMarketIds.length) {
          void logProductEventsBatch(travelMarketIds, 'muse_suggested', 'muse');
        }
      } else {
        const next = await recommendOutfits({
          userId: user.id,
          wardrobe: rows,
          occasion,
          weather: activeWeather,
          limit: 6,
          profile,
          recentOutfits: await buildRecentOutfits({ userId: user.id }),
          marketplace,
          marketplaceProducts: marketplaceOn
            ? await fetchMuseMarketplaceProducts(profile)
            : undefined,
        });
        if (!isNewest()) return;
        setResult(next);
        setTravel(null);
        setSelectedOutfitId(next.recommendations[0]?.outfit_id ?? null);
        const recMarketIds = [
          ...(next.recommendations ?? []).flatMap((rec) =>
            (rec.marketplace_items ?? []).map((item) => item.product_id),
          ),
          ...(next.marketplace_suggestions ?? []).map((item) => item.product_id),
        ];
        if (recMarketIds.length) {
          void logProductEventsBatch(recMarketIds, 'muse_suggested', 'muse');
        }
      }
      setIsSaved(false);
      setIsLiked(false);
      // Without the weather the looks are a guess: ask again next time.
      loadedRef.current = todayWx.error ? null : loaded;
    } catch (err) {
      if (!isNewest()) return;
      loadedRef.current = null;
      setError(authErrorMessage(err));
      setResult(null);
      setTravel(null);
    } finally {
      if (isNewest()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    // Depend on stable profile fields only — a new profile object each render
    // would retrigger Muse forever and look like an endless "Asking Muse…".
  }, [loadKey, refreshWeather]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        // Coming back to the same looks: keep them, unless the closet changed.
        const loaded = loadedRef.current;
        if (user?.id && loaded?.key === loadKey && Date.now() - loaded.at < LOOKS_STAY_MS) {
          // Drop a request for looks that are no longer the chosen ones.
          requestRef.current += 1;
          setLoading(false);
          setRefreshing(false);
          const rows = await fetchClosetGarments(user.id).catch(() => null);
          if (cancelled || !rows || closetKey(rows) === loaded.closet) return;
        }
        setLoading(true);
        await loadRecommendations();
      })();
      return () => {
        cancelled = true;
      };
    }, [loadKey, loadRecommendations, user?.id]),
  );

  const featured = useMemo(() => {
    if (mode === 'travel') return travel?.day_plans?.[dayIndex]?.outfit ?? null;
    if (!result?.recommendations?.length) return null;
    return (
      result.recommendations.find((outfit) => outfit.outfit_id === selectedOutfitId) ??
      result.recommendations[0]
    );
  }, [mode, travel, dayIndex, result, selectedOutfitId]);

  const moreOutfits = useMemo(() => {
    if (!result?.recommendations?.length || !featured) return [];
    return result.recommendations.filter(
      (outfit) => outfit.outfit_id !== featured.outfit_id,
    );
  }, [result, featured]);

  const featuredPieces = useMemo(() => {
    if (!featured) return [];
    const roles = featured.roles ?? {};
    const marketById = new Map(
      (featured.marketplace_items ?? []).map((item) => [item.product_id, item]),
    );
    // Core look first so shoes aren't pushed off the 3-tile grid by a jacket.
    const displayOrder = [
      'top',
      'one_piece',
      'bottom',
      'footwear',
      'outerwear',
      'bag',
      'jewelry',
      'accessory',
    ];
    const roleById = new Map<string, string>();
    for (const [role, id] of Object.entries(roles)) {
      if (id) roleById.set(id, role);
    }
    for (const item of featured.marketplace_items ?? []) {
      if (item.product_id && item.role) roleById.set(item.product_id, item.role);
    }

    const seen = new Set<string>();
    const pieces: Array<{
      id: string;
      role: string;
      garment?: ClosetGarment;
      imageUrl?: string | null;
      source: 'closet' | 'shop';
      marketplaceLabel?: string;
    }> = [];

    const pushPiece = (role: string, id: string) => {
      if (!id || seen.has(id)) return;
      // Closet only. The collage adds the shop pieces itself.
      const garment = garmentById.get(id);
      if (!garment) return;
      seen.add(id);
      pieces.push({
        id,
        role,
        garment,
        imageUrl: garment.cutout_url ?? null,
        source: 'closet',
      });
    };

    for (const role of displayOrder) {
      const id = roles[role];
      if (id) pushPiece(role, id);
    }
    for (const id of featured.items ?? []) {
      pushPiece(roleById.get(id) ?? 'top', id);
    }

    // Prefer top/bottom/shoes (or one-piece + shoes) in the 3 visible slots.
    const preferred = pieces.filter((piece) =>
      ['top', 'one_piece', 'bottom', 'footwear'].includes(piece.role),
    );
    const extras = pieces.filter(
      (piece) => !['top', 'one_piece', 'bottom', 'footwear'].includes(piece.role),
    );
    return [...preferred, ...extras];
  }, [featured, garmentById]);

  const boardPieces = useMemo(
    () => (featured ? outfitBoardPieces(featured, garmentById) : []),
    [featured, garmentById],
  );

  const modelLine = rankingSummary(result?.ranking, result?.model_version);

  const pickWeather = () => {
    if (!user?.id) {
      Alert.alert('Sign in', 'Sign in to manage your places.');
      return;
    }
    if (weatherOff) {
      router.navigate('/profile');
      return;
    }
    setPlacesManagerOpen(true);
  };

  const applyActivePlace = (_place: UserPlace) => {
    setPlacesManagerOpen(false);
    setRefreshing(true);
    void loadRecommendations();
  };

  const describePiece = (piece?: {
    role: string;
    garment?: ClosetGarment;
    marketplaceLabel?: string;
    source?: 'closet' | 'shop';
  }) => {
    if (piece?.marketplaceLabel) {
      Alert.alert(
        piece.marketplaceLabel,
        `${piece.role.replace('_', ' ')}, from the shop (fills a gap in this look)`,
      );
      return;
    }
    if (!piece?.garment) {
      Alert.alert('Muse', 'That piece is missing from your closet.');
      return;
    }
    Alert.alert(
      garmentDisplayName(piece.garment),
      `${piece.role.replace('_', ' ')}, from your closet`,
      [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Open closet',
          onPress: () => router.push('/closet'),
        },
      ],
    );
  };

  const sendFeedback = async (action: MuseFeedbackAction) => {
    if (!featured || !result?.recommendation_id || !user?.id) return;
    setFeedbackBusy(true);
    try {
      if (action === 'save') {
        // Muse only learns from a save; My Closet is where the user finds it.
        const { pieces } = withShopPieces(
          buildDailyOutfitFromMuse({
            outfit: featured,
            recommendationId: result.recommendation_id,
            wardrobeById: garmentById,
            occasion,
          }),
          featured,
        );
        if (isSaved) {
          await unsaveOutfit(user.id, pieces);
          setIsSaved(false);
        } else {
          const look = {
            pieces,
            occasion,
            recommendationId: result.recommendation_id,
            outfitId: featured.outfit_id,
          };
          await saveOutfit(user.id, 'muse', look);
          setIsSaved(true);
          tellMuse(user.id, look, 'save');
          Alert.alert('Saved', 'Find it in My Closet, under Outfits.');
        }
        return;
      }
      const marketIds = (featured.marketplace_items ?? []).map(
        (item) => item.product_id,
      );
      await sendOutfitFeedback({
        recommendationId: result.recommendation_id,
        outfitId: featured.outfit_id,
        action,
        userId: user.id,
        source: marketIds.length ? 'marketplace' : 'wardrobe',
        productIds: marketIds.length ? marketIds : undefined,
      });
      if (action === 'like') {
        setIsLiked(true);
        Alert.alert('Liked', 'Muse will prefer looks like this.');
      }
      if (action === 'purchase') {
        Alert.alert(
          'Purchase logged',
          'Muse will learn from this marketplace interaction.',
        );
      }
      if (action === 'dislike' || action === 'dismiss') {
        Alert.alert('Got it', 'Muse will weigh that next time.');
        const remaining = (result.recommendations ?? []).filter(
          (outfit) => outfit.outfit_id !== featured.outfit_id,
        );
        if (remaining.length) {
          setSelectedOutfitId(remaining[0].outfit_id);
          setIsSaved(false);
          setIsLiked(false);
        } else {
          setRefreshing(true);
          void loadRecommendations();
        }
      }
    } catch (err) {
      Alert.alert('Muse', authErrorMessage(err));
    } finally {
      setFeedbackBusy(false);
    }
  };

  const openShopProduct = (productId: string) => {
    const product = catalogProductById(productId);
    if (product) setShopProduct(product);
    else Alert.alert('Not available', 'This piece is no longer in the shop.');
  };

  const tryOn = () => {
    const outfitParams = tryOnParams(boardPieces);
    if (Object.keys(outfitParams).length) {
      router.push({ pathname: '/see-it-on-me', params: outfitParams });
      return;
    }
    Alert.alert('See it on me', 'This look has no clothes to try on.');
  };
  const statusMessage = (() => {
    if (error) return error;
    if (!user) return 'Sign in to get outfits from your closet.';
    if (loading) return null;
    if (result?.status === 'empty_wardrobe') {
      return 'Your closet is empty. Add a few pieces, then Muse can dress you.';
    }
    if (mode === 'travel') {
      if (travel?.status === 'insufficient_candidates') {
        return 'Need more closet coverage for a multi-day plan.';
      }
      if (!travel?.day_plans?.length) return 'No plan for this week yet.';
      if (!featured) return 'No look for this day yet. Add a few more pieces to your closet.';
      return null;
    }
    if (result?.status === 'weather_unsuitable') {
      return (
        result.message ??
        'No full look from your closet for this weather. Turn the shop on to fill gaps from partner brands.'
      );
    }
    if (result?.status === 'insufficient_candidates') {
      return 'Need a top, bottom, and shoes (or a one-piece and shoes) in your closet.';
    }
    // weather_compromise still returns outfits — show them with a warning chip.
    if (!featured) return 'No outfits yet.';
    return null;
  })();

  // Prefer showing marketplace fills over nagging copy — only tip when the shop is off.
  const weatherWarning =
    !marketplaceOn &&
    result?.status === 'weather_compromise' &&
    result.message
      ? result.message
      : null;

  const openDay = (index: number) => {
    setDayIndex(index);
    setMode(index === 0 ? 'outfits' : 'travel');
  };

  const dayWeather =
    mode === 'travel'
      ? (travel?.day_plans?.[dayIndex]?.weather ?? forecastDays[dayIndex]?.weather)
      : weather;
  const badge = (() => {
    const name = weekDate(dayIndex).toLocaleDateString('en-US', { weekday: 'long' });
    if (weatherOff || typeof dayWeather?.temperature_c !== 'number') return name;
    return `${name}, ${Math.round(dayWeather.temperature_c)}°${dayWeather.condition ? ` and ${dayWeather.condition}` : ''}`;
  })();
  const shopItems = featured?.marketplace_items?.length
    ? featured.marketplace_items
    : mode === 'travel'
      ? (travel?.marketplace_suggestions ?? []).slice(0, 6)
      : (result?.marketplace_suggestions ?? []);

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadRecommendations();
            }}
            tintColor={Closet.brass}
          />
        }>
        <PageHeading
          title="Muse"
          subtitle="Your week of outfits"
          right={
            <>
              <IconButton
                icon={{ ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' }}
                label={weatherPlace ? `Weather for ${weatherPlace}. Change` : 'My places'}
                onPress={pickWeather}
              />
              <IconButton
                icon={{ ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }}
                label="Chat with Muse"
                onPress={() => router.push('/muse-chat' as const)}
              />
            </>
          }
        />

        <View style={styles.week} accessibilityRole="tablist">
          {WEEK.map((index) => {
            const date = weekDate(index);
            const on = index === dayIndex;
            const condition = index === 0 ? weather.condition : forecastDays[index]?.weather.condition;
            return (
              <Pressable
                key={index}
                accessibilityRole="tab"
                accessibilityLabel={date.toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
                accessibilityState={{ selected: on }}
                onPress={() => openDay(index)}
                style={[styles.day, on ? styles.dayOn : styles.dayOff]}>
                <Text style={[Type.tiny, { color: on ? Closet.ink : Closet.muted }]}>
                  {date.toLocaleDateString('en-US', { weekday: 'short' })}
                </Text>
                <Text style={[Type.headingSmall, { color: on ? Closet.ink : Closet.ivory }]}>
                  {date.getDate()}
                </Text>
                {weatherOff ? null : (
                  <SymbolView
                    name={weatherIcon(condition)}
                    size={16}
                    tintColor={on ? Closet.ink : Closet.brassLight}
                  />
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.chips}>
          {OCCASIONS.map((entry) => (
            <Chip
              key={entry.value}
              label={entry.label}
              on={occasion === entry.value}
              onPress={() => setOccasion(entry.value)}
            />
          ))}
          <Chip
            label="Shop"
            icon={marketplaceOn ? Icons.check : Icons.bag}
            on={marketplaceOn}
            onPress={() => setMarketplaceOn((value) => !value)}
          />
        </View>

        {loading ? (
          <LitBox shelf>
            <HookLoader
              onIvory
              body={mode === 'travel' ? 'Muse is planning your week' : 'Muse is picking your looks'}
              style={styles.boardWait}
            />
          </LitBox>
        ) : statusMessage ? (
          <View style={styles.state}>
            <EmptyHangers count={3} lit={1} onNavy />
            <Text style={styles.stateText}>{statusMessage}</Text>
            {error ? <Text style={styles.hostHint}>Expected Muse at {museBaseUrl()}</Text> : null}
            {user && (result?.status === 'empty_wardrobe' || result?.status === 'weather_unsuitable') ? (
              <ClosetButton label="Open closet" onPress={() => router.push('/closet')} style={styles.stateButton} />
            ) : null}
          </View>
        ) : null}

        {weatherWarning && !loading && !statusMessage ? (
          <View style={styles.warning}>
            <Text style={styles.warningText}>{weatherWarning}</Text>
          </View>
        ) : null}

        {!loading && !statusMessage && featured ? (
          <>
            <OutfitBoard
              pieces={boardPieces}
              height={326}
              badge={badge}
              badgeIcon={Icons.sparkles}
              tagShop
              onPressPiece={(piece) => {
                if (piece.source === 'shop') openShopProduct(piece.id);
                else describePiece(featuredPieces.find((item) => item.id === piece.id));
              }}
            />

            <View style={styles.actions}>
              {mode === 'outfits' ? (
                <>
                  <IconButton
                    icon={Icons.close}
                    label="Dismiss outfit"
                    size={54}
                    disabled={feedbackBusy}
                    onPress={() => void sendFeedback('dismiss')}
                  />
                  <IconButton
                    icon={{
                      ios: isSaved ? 'bookmark.fill' : 'bookmark',
                      android: isSaved ? 'bookmark' : 'bookmark_border',
                      web: isSaved ? 'bookmark' : 'bookmark_border',
                    }}
                    label={isSaved ? 'Remove from saved outfits' : 'Save outfit'}
                    size={54}
                    selected={isSaved}
                    disabled={feedbackBusy}
                    onPress={() => void sendFeedback('save')}
                  />
                  <IconButton
                    icon={{
                      ios: isLiked ? 'heart.fill' : 'heart',
                      android: isLiked ? 'favorite' : 'favorite_border',
                      web: isLiked ? 'favorite' : 'favorite_border',
                    }}
                    label="Like outfit"
                    size={54}
                    selected={isLiked}
                    disabled={feedbackBusy}
                    onPress={() => void sendFeedback('like')}
                  />
                </>
              ) : null}
              <ClosetButton label="Try it on" onPress={tryOn} style={styles.tryOn} />
            </View>

            <View style={styles.words}>
              <Text accessibilityRole="header" style={styles.outfitTitle}>
                {outfitTitle(featured, occasionLabel)}
              </Text>
              <Text style={styles.outfitText}>
                {[
                  ...(featured.reasons?.length ? featured.reasons.slice(1, 3) : ['Built from your closet']),
                  `${scoreLabel(featured.score)} match`,
                ]
                  .map((reason) => reason.replace(/\.$/, ''))
                  .join('. ')}
                .
              </Text>
              {mode === 'outfits' && featured.mixed ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={feedbackBusy}
                  hitSlop={8}
                  onPress={() => void sendFeedback('purchase')}>
                  <Text style={styles.link}>I bought the shop piece</Text>
                </Pressable>
              ) : null}
            </View>

            {shopItems.length ? (
              <View style={styles.group}>
                <SectionTitle title="Add from the shop" action="Shop" onAction={() => router.navigate('/shop')} />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.bleed}
                  contentContainerStyle={styles.shopRow}>
                  {shopItems.map((item) => {
                    const product = resolveMarketProduct(item);
                    if (!product?.image_url) return null;
                    return (
                      <MarketplaceProductTile
                        key={item.product_id}
                        product={product}
                        badge={featured.marketplace_items?.length ? 'In this look' : undefined}
                        compact
                        onPress={() => openShopProduct(item.product_id)}
                      />
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {moreOutfits.length ? (
              <View style={styles.group}>
                <SectionTitle title="More from Muse" />
                <View style={styles.more}>
                  {moreOutfits.slice(0, 3).map((outfit) => (
                    <Pressable
                      key={outfit.outfit_id}
                      accessibilityRole="button"
                      accessibilityLabel={`Another look, ${scoreLabel(outfit.score)} match`}
                      style={styles.moreItem}
                      onPress={() => {
                        setSelectedOutfitId(outfit.outfit_id);
                        setIsSaved(false);
                        setIsLiked(false);
                      }}>
                      <OutfitCollage
                        pieces={outfitBoardPieces(outfit, garmentById)}
                        size="thumb"
                        style={styles.moreBoard}
                      />
                      <Text style={styles.moreText}>{scoreLabel(outfit.score)} match</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            <ClosetButton label="Chat with Muse" kind="line" onPress={() => router.push('/muse-chat' as const)} />
            {mode === 'outfits' && modelLine ? <Text style={styles.model}>{modelLine}</Text> : null}
          </>
        ) : null}
      </ScrollView>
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
          onActivePlace={applyActivePlace}
          onNoPlaces={() => {
            setRefreshing(true);
            void loadRecommendations();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 8, paddingBottom: 124, gap: 20 },
  week: { flexDirection: 'row', gap: 4 },
  day: {
    flex: 1,
    height: 78,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderWidth: 1,
  },
  dayOn: { borderColor: Closet.brass, ...Surface.brass },
  dayOff: { borderColor: Closet.edge, backgroundColor: Closet.panel },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  boardWait: { height: 366 },
  state: { alignItems: 'center', gap: 12, paddingTop: 16 },
  stateText: { ...Type.body, color: Closet.ivory, textAlign: 'center', marginTop: 12 },
  stateButton: { alignSelf: 'stretch', marginTop: 8 },
  hostHint: { ...Type.tiny, color: Closet.muted, textAlign: 'center' },
  warning: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.brass,
    backgroundColor: Closet.brassTint,
  },
  warningText: { ...Type.small, color: Closet.brassLight },
  actions: { flexDirection: 'row', gap: 11 },
  tryOn: { flex: 1 },
  words: { gap: 4 },
  outfitTitle: { ...Type.heading, color: Closet.ivory },
  outfitText: { ...Type.body, color: Closet.muted },
  link: { ...Type.smallBold, color: Closet.brass, marginTop: 4 },
  group: { gap: 14 },
  bleed: { marginHorizontal: -PageGutter },
  shopRow: { gap: 14, paddingHorizontal: PageGutter },
  more: { flexDirection: 'row', gap: 12 },
  moreItem: { flex: 1, maxWidth: '48%', gap: 6 },
  moreBoard: { width: '100%', height: 128 },
  moreText: { ...Type.tiny, color: Closet.muted, textAlign: 'center' },
  model: { ...Type.tiny, color: Closet.muted, textAlign: 'center' },
});
