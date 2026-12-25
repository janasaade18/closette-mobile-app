import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { tellMuse } from '@/features/calendar/placeOutfit';
import { saveOutfit, unsaveOutfit } from '@/features/calendar/services/outfitsApi';
import {
  fetchClosetGarments,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { buildDailyOutfitFromMuse } from '@/features/daily/dailyStore';
import { GarmentCutoutTile } from '@/features/muse/components/GarmentCutoutTile';
import { MarketplaceProductTile } from '@/features/muse/components/MarketplaceProductTile';
import { catalogProductById, fetchMuseMarketplaceProducts } from '@/features/catalog/api';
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
import { PlacesManagerModal } from '@/features/muse/components/PlacesManagerModal';
import type { UserPlace } from '@/features/muse/services/userPlaces';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { encodePiece } from '@/features/tryon/slots';
import { useTodayWeather } from '@/features/weather/useTodayWeather';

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

function weatherChipLabel(weather: MuseWeather, place?: string | null) {
  const temp =
    typeof weather.temperature_c === 'number' ? `${weather.temperature_c}°` : '';
  const condition = weather.condition ? ` ${weather.condition}` : '';
  const base = `${temp}${condition}`.trim();
  if (place) {
    const short = place.split(',')[0]?.trim() || place;
    return base ? `${base} · ${short}` : short;
  }
  return base || 'Live weather';
}

function resolveMarketProduct(item: MuseMarketplaceItem) {
  const fromCatalog = catalogProductById(item.product_id);
  if (fromCatalog) {
    if (fromCatalog.photoStatus !== 'approved' || !fromCatalog.imageUrl) return null;
    return {
      id: fromCatalog.id,
      name: fromCatalog.name,
      brand: fromCatalog.brandName,
      price: fromCatalog.price ?? 0,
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
    refresh: refreshWeather,
  } = useTodayWeather({ includeForecast: true, autoFetch: false });
  const [shopProduct, setShopProduct] = useState<CatalogProduct | null>(null);
  const [placesManagerOpen, setPlacesManagerOpen] = useState(false);
  const [mode, setMode] = useState<MuseMode>('outfits');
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

  const loadRecommendations = useCallback(async () => {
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
      const activeWeather = todayWx.weather;
      const forecastDays = todayWx.forecastDays;
      if (todayWx.error) {
        setError(todayWx.error);
      }

      const rows = await fetchClosetGarments(user.id);
      setGarments(rows);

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
        return;
      }

      const marketplace = marketplaceOn
        ? {
            enabled: true,
            budget_max: 280,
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
            ? await fetchMuseMarketplaceProducts()
            : undefined,
          profile,
        });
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
          marketplace,
          marketplaceProducts: marketplaceOn
            ? await fetchMuseMarketplaceProducts()
            : undefined,
        });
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
    } catch (err) {
      setError(authErrorMessage(err));
      setResult(null);
      setTravel(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // Depend on stable profile fields only — a new profile object each render
    // would retrigger Muse forever and look like an endless "Asking Muse…".
  }, [
    user?.id,
    occasion,
    refreshWeather,
    profile?.location,
    profile?.gender,
    profile?.preferred_styles?.join('|'),
    profile?.preferred_colors?.join('|'),
    mode,
    marketplaceOn,
  ]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      void (async () => {
        await loadRecommendations();
        if (cancelled) return;
      })();
      return () => {
        cancelled = true;
      };
    }, [loadRecommendations]),
  );

  const featured = useMemo(() => {
    if (!result?.recommendations?.length) return null;
    return (
      result.recommendations.find((outfit) => outfit.outfit_id === selectedOutfitId) ??
      result.recommendations[0]
    );
  }, [result, selectedOutfitId]);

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
      // Closet collage only — shop picks are shown as product cards below.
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

  const modelLine = rankingSummary(result?.ranking, result?.model_version);

  const pickOccasion = () => {
    Alert.alert(
      'Occasion',
      'Choose an occasion for your outfit.',
      [
        ...OCCASIONS.map((entry) => ({
          text: entry.label,
          onPress: () => setOccasion(entry.value),
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ],
    );
  };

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
        `${piece.role.replace('_', ' ')} · from the shop (fills a gap in this look)`,
      );
      return;
    }
    if (!piece?.garment) {
      Alert.alert('Muse', 'That piece is missing from your closet.');
      return;
    }
    Alert.alert(
      garmentDisplayName(piece.garment),
      `${piece.role.replace('_', ' ')} · from your closet`,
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
        const { pieces } = buildDailyOutfitFromMuse({
          outfit: featured,
          recommendationId: result.recommendation_id,
          wardrobeById: garmentById,
          occasion,
        });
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
    const slotByRole: Record<string, 'top' | 'bottom' | 'dress' | 'outer'> = {
      top: 'top',
      bottom: 'bottom',
      one_piece: 'dress',
      outerwear: 'outer',
    };
    const outfitParams: Record<string, string> = {};
    for (const piece of featuredPieces) {
      const slot = slotByRole[piece.role];
      if (slot && !outfitParams[slot]) {
        outfitParams[slot] = encodePiece({ source: piece.source, id: piece.id });
      }
    }
    if (Object.keys(outfitParams).length) {
      const extras = featuredPieces
        .filter((piece) => ['footwear', 'bag', 'jewelry', 'accessory'].includes(piece.role))
        .map((piece) => encodePiece({ source: piece.source, id: piece.id }));
      if (extras.length) outfitParams.extras = extras.join(',');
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
      if (!travel?.day_plans?.length) return 'No travel plan yet.';
      return null;
    }
    if (result?.status === 'weather_unsuitable') {
      return (
        result.message ??
        'No full look from your closet for this weather. Turn Market on to fill gaps from partner brands.'
      );
    }
    if (result?.status === 'insufficient_candidates') {
      return 'Need a top, bottom, and shoes (or a one-piece and shoes) in your closet.';
    }
    // weather_compromise still returns outfits — show them with a warning chip.
    if (!featured) return 'No outfits yet.';
    return null;
  })();

  // Prefer showing marketplace fills over nagging copy — only tip when Market is off.
  const weatherWarning =
    !marketplaceOn &&
    result?.status === 'weather_compromise' &&
    result.message
      ? result.message
      : null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.screen}>
        <View pointerEvents="none" style={styles.topOrb} />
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
              tintColor={Colors.light.primary}
            />
          }>
          <View style={styles.titleRow}>
            <View style={styles.titleCopy}>
              <Text style={styles.title}>Muse</Text>
              <Text style={styles.subtitle}>
                {mode === 'travel' ? 'Your week of outfits' : 'Looks from your closet'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chat with Muse"
              hitSlop={8}
              style={styles.chatButton}
              onPress={() => router.push('/muse-chat' as const)}>
              <SymbolView
                name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }}
                tintColor={Colors.light.onPrimary}
                size={21}
              />
              <Text style={styles.chatButtonText}>Ask Muse</Text>
            </Pressable>
          </View>

          <View style={styles.modeRow}>
            <Pressable
              style={[styles.modeChip, mode === 'outfits' && styles.modeChipActive]}
              onPress={() => setMode('outfits')}>
              <Text
                style={[
                  styles.modeChipText,
                  mode === 'outfits' && styles.modeChipTextActive,
                ]}>
                Today
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modeChip, mode === 'travel' && styles.modeChipActive]}
              onPress={() => setMode('travel')}>
              <Text
                style={[
                  styles.modeChipText,
                  mode === 'travel' && styles.modeChipTextActive,
                ]}>
                This week
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modeChip, marketplaceOn && styles.modeChipActive]}
              onPress={() => setMarketplaceOn((value) => !value)}>
              <Text
                style={[
                  styles.modeChipText,
                  marketplaceOn && styles.modeChipTextActive,
                ]}>
                Market {marketplaceOn ? 'on' : 'off'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.filters}>
            <Pressable style={styles.darkChip} onPress={pickWeather}>
              <SymbolView
                name={{ ios: 'umbrella.fill', android: 'umbrella', web: 'umbrella' }}
                tintColor={Colors.light.onPrimary}
                size={14}
              />
              <Text style={styles.darkChipText}>
                {weatherOff ? 'Weather off' : weatherChipLabel(weather, weatherPlace)}
              </Text>
            </Pressable>
            <Pressable style={styles.darkChip} onPress={pickOccasion}>
              <Text style={styles.darkChipText}>{occasionLabel}</Text>
            </Pressable>
          </View>

          {loading ? (
            <View style={styles.stateBlock}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={styles.stateText}>
                {mode === 'travel' ? 'Building your week…' : 'Asking Muse…'}
              </Text>
            </View>
          ) : statusMessage ? (
            <View style={styles.stateBlock}>
              <Text style={styles.stateText}>{statusMessage}</Text>
              {error ? (
                <Text style={styles.hostHint}>Expected Muse at {museBaseUrl()}</Text>
              ) : null}
              {!user ? null : result?.status === 'empty_wardrobe' ||
                result?.status === 'weather_unsuitable' ? (
                <Pressable style={styles.tryButton} onPress={() => router.push('/closet')}>
                  <Text style={styles.tryText}>Open closet</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {weatherWarning && !loading && !statusMessage ? (
            <View style={styles.warningBanner}>
              <Text style={styles.warningText}>{weatherWarning}</Text>
            </View>
          ) : null}

          {loading || statusMessage ? null : mode === 'travel' && travel ? (
            <View style={styles.featureCard}>
              <Text style={styles.outfitTitle}>This week</Text>
              <Text style={styles.metaLine}>
                {travel.day_plans?.length ?? 0} days · {travel.luggage?.unique_items ?? 0} pieces
              </Text>
              {(travel.day_plans ?? []).map((day) => (
                <View key={day.date} style={styles.dayBlock}>
                  <Text style={styles.dayTitle}>
                    {day.label ?? day.date}
                    {day.occasion ? ` · ${day.occasion}` : ''}
                  </Text>
                  <Text style={styles.dayMeta}>
                    {typeof day.weather?.temperature_c === 'number'
                      ? `${day.weather.temperature_c}°`
                      : '—'}
                    {day.outfit ? ` · ${scoreLabel(day.outfit.score)}` : ' · no look'}
                    {day.outfit?.mixed ? ' · + shop' : ''}
                  </Text>
                </View>
              ))}
              {travel.marketplace_suggestions?.length ? (
                <>
                  <Text style={styles.moreTitle}>From the shop</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.marketRow}>
                    {travel.marketplace_suggestions.slice(0, 6).map((item) => {
                      const product = resolveMarketProduct(item);
                      if (!product?.image_url) return null;
                      return (
                        <MarketplaceProductTile
                          key={item.product_id}
                          product={product}
                          badge="Muse"
                          compact
                          onPress={() => openShopProduct(item.product_id)}
                        />
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}
            </View>
          ) : featured ? (
            <>
              <Text style={styles.metaLine}>{modelLine}</Text>
              <View style={styles.featureCard}>
                <View style={styles.cardHeader}>
                  <Text style={styles.outfitTitle} numberOfLines={2}>
                    {outfitTitle(featured, occasionLabel)}
                    {featured.mixed ? ' · + shop' : ''}
                  </Text>
                  <View style={styles.score}>
                    <Text style={styles.scoreText}>{scoreLabel(featured.score)}</Text>
                  </View>
                </View>

                <View style={styles.outfitGrid}>
                  <Pressable
                    style={styles.mainTilePress}
                    onPress={() => describePiece(featuredPieces[0])}>
                    <GarmentCutoutTile
                      garment={featuredPieces[0]?.garment}
                      imageUrl={featuredPieces[0]?.imageUrl}
                      role={featuredPieces[0]?.role ?? 'top'}
                      background={Colors.light.softBlue}
                      style={styles.mainTile}
                    />
                  </Pressable>
                  <View style={styles.sideTiles}>
                    <Pressable onPress={() => describePiece(featuredPieces[1])}>
                      <GarmentCutoutTile
                        garment={featuredPieces[1]?.garment}
                        imageUrl={featuredPieces[1]?.imageUrl}
                        role={featuredPieces[1]?.role ?? 'bottom'}
                        background={Colors.light.sand}
                        style={styles.sideTile}
                      />
                    </Pressable>
                    <Pressable onPress={() => describePiece(featuredPieces[2])}>
                      <GarmentCutoutTile
                        garment={featuredPieces[2]?.garment}
                        imageUrl={featuredPieces[2]?.imageUrl}
                        role={featuredPieces[2]?.role ?? 'footwear'}
                        background={Colors.light.softBlue}
                        style={styles.sideTile}
                      />
                    </Pressable>
                  </View>
                </View>

                {featuredPieces.length > 3 ? (
                  <View style={styles.moreTiles}>
                    {featuredPieces.slice(3).map((piece) => (
                      <Pressable
                        key={piece.id}
                        accessibilityRole="button"
                        accessibilityLabel={
                          piece.garment ? garmentDisplayName(piece.garment) : piece.role
                        }
                        style={styles.moreTilePress}
                        onPress={() => describePiece(piece)}>
                        <GarmentCutoutTile
                          garment={piece.garment}
                          imageUrl={piece.imageUrl}
                          role={piece.role}
                          background={Colors.light.canvas}
                          style={styles.moreTile}
                          compact
                        />
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <View style={styles.tags}>
                  {(featured.reasons?.length
                    ? featured.reasons.slice(0, 2)
                    : ['Built from your closet']
                  ).map((reason) => (
                    <View key={reason} style={styles.tag}>
                      <Text style={styles.tagText}>{reason}</Text>
                    </View>
                  ))}
                </View>

                {(featured.marketplace_items?.length ||
                result?.marketplace_suggestions?.length) ? (
                  <View style={styles.marketPickBlock}>
                    <Text style={styles.sectionLabel}>From the shop</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.marketRow}>
                      {(
                        featured.marketplace_items?.length
                          ? featured.marketplace_items
                          : (result?.marketplace_suggestions ?? [])
                      ).map((item) => {
                        const product = resolveMarketProduct(item);
                        if (!product?.image_url) return null;
                        return (
                          <MarketplaceProductTile
                            key={item.product_id}
                            product={product}
                            badge={
                              featured.marketplace_items?.length
                                ? 'Muse pick'
                                : 'Buy suggestion'
                            }
                            compact
                            onPress={() => openShopProduct(item.product_id)}
                          />
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}

                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isSaved ? 'Remove from saved outfits' : 'Save outfit'}
                    disabled={feedbackBusy}
                    onPress={() => void sendFeedback('save')}
                    style={styles.roundAction}>
                    <SymbolView
                      name={{
                        ios: isSaved ? 'bookmark.fill' : 'bookmark',
                        android: isSaved ? 'bookmark' : 'bookmark_border',
                        web: isSaved ? 'bookmark' : 'bookmark_border',
                      }}
                      tintColor={Colors.light.primary}
                      size={21}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Like outfit"
                    disabled={feedbackBusy}
                    onPress={() => void sendFeedback('like')}
                    style={styles.roundAction}>
                    <SymbolView
                      name={{
                        ios: isLiked ? 'heart.fill' : 'heart',
                        android: isLiked ? 'favorite' : 'favorite_border',
                        web: isLiked ? 'favorite' : 'favorite_border',
                      }}
                      tintColor={Colors.light.primary}
                      size={22}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss outfit"
                    disabled={feedbackBusy}
                    onPress={() => void sendFeedback('dismiss')}
                    style={styles.roundAction}>
                    <SymbolView
                      name={{ ios: 'xmark', android: 'close', web: 'close' }}
                      tintColor={Colors.light.primary}
                      size={20}
                    />
                  </Pressable>
                  {featured.mixed ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Log marketplace purchase"
                      disabled={feedbackBusy}
                      onPress={() => void sendFeedback('purchase')}
                      style={styles.roundAction}>
                      <SymbolView
                        name={{ ios: 'bag', android: 'shopping_bag', web: 'shopping_bag' }}
                        tintColor={Colors.light.primary}
                        size={20}
                      />
                    </Pressable>
                  ) : null}
                  <Pressable style={styles.tryButton} onPress={tryOn}>
                    <Text style={styles.tryText}>Try it on</Text>
                  </Pressable>
                </View>
              </View>

              {moreOutfits.length ? (
                <>
                  <Text style={styles.moreTitle}>More from Muse</Text>
                  <View style={styles.suggestions}>
                    {moreOutfits.slice(0, 3).map((outfit) => {
                      const first = (outfit.items ?? [])
                        .map((id) => garmentById.get(id))
                        .find((item): item is ClosetGarment => Boolean(item));
                      return (
                        <Pressable
                          key={outfit.outfit_id}
                          style={styles.suggestion}
                          onPress={() => {
                            setSelectedOutfitId(outfit.outfit_id);
                            setIsSaved(false);
                            setIsLiked(false);
                          }}>
                          <GarmentCutoutTile
                            garment={first}
                            role="top"
                            background={Colors.light.canvas}
                            compact
                            style={styles.suggestionTile}
                          />
                          <Text style={styles.suggestionLabel}>
                            {scoreLabel(outfit.score)}
                            {outfit.mixed ? ' ·+' : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
            </>
          ) : null}
        </ScrollView>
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
          onActivePlace={applyActivePlace}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas },
  screen: { flex: 1, overflow: 'hidden', backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 25, paddingBottom: 130 },
  topOrb: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    right: -38,
    top: -58,
    backgroundColor: Colors.light.warmOrb,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleCopy: {
    flex: 1,
    paddingRight: 4,
  },
  chatButton: {
    height: 48,
    borderRadius: 25,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.light.primary,
  },
  chatButtonText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
  },
  title: {
    fontSize: 34,
    lineHeight: 42,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginTop: 1,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
  },
  modeChip: {
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: Colors.light.outlineBlue,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  modeChipActive: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  modeChipText: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.primary,
  },
  modeChipTextActive: {
    color: Colors.light.onPrimary,
  },
  marketPickBlock: {
    marginTop: 14,
  },
  marketRow: {
    gap: 12,
    paddingRight: 8,
    paddingBottom: 4,
  },
  metaLine: {
    marginBottom: 10,
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
  warningBanner: {
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: Colors.light.rustTile,
  },
  warningText: {
    fontFamily: Typeface.body,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.light.primary,
  },
  dayBlock: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.light.border,
    gap: 4,
  },
  dayTitle: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 15,
    color: Colors.light.primary,
  },
  dayMeta: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  dayReason: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.primary,
    marginTop: 2,
  },
  sectionLabel: {
    marginBottom: 10,
    fontSize: 15,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    marginBottom: 17,
    flexWrap: 'wrap',
  },
  darkChip: {
    minHeight: 43,
    borderRadius: 24,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.light.primary,
  },
  darkChipText: {
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.onPrimary,
  },
  editChip: {
    minHeight: 43,
    minWidth: 70,
    borderWidth: 2,
    borderColor: Colors.light.outlineBlue,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  editText: {
    fontFamily: Typeface.body,
    color: Colors.light.primary,
    fontSize: 14,
  },
  stateBlock: {
    padding: 24,
    borderRadius: 30,
    backgroundColor: Colors.light.backgroundElement,
    gap: 12,
    alignItems: 'flex-start',
  },
  stateText: {
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.textSecondary,
    lineHeight: 22,
  },
  hostHint: {
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
  featureCard: {
    padding: 21,
    borderRadius: 30,
    backgroundColor: Colors.light.backgroundElement,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
    gap: 12,
  },
  outfitTitle: {
    flex: 1,
    fontSize: 20,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  score: {
    minWidth: 60,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
  },
  scoreText: {
    color: Colors.light.onPrimary,
    fontSize: 14,
    fontFamily: Typeface.body,
  },
  outfitGrid: { flexDirection: 'row', gap: 10, height: 148 },
  mainTilePress: { flex: 1.05 },
  mainTile: { flex: 1, height: 148 },
  sideTiles: { flex: 1, gap: 10 },
  sideTile: { height: 69, borderRadius: 25 },
  moreTiles: { flexDirection: 'row', gap: 10, marginTop: 10 },
  moreTilePress: { flex: 1, maxWidth: '32%' },
  moreTile: { height: 69, borderRadius: 22 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 13, marginBottom: 16 },
  tag: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.light.canvas,
  },
  tagText: { fontSize: 12, fontFamily: Typeface.body, color: Colors.light.primary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roundAction: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: Colors.light.outlineBlue,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  tryButton: {
    flex: 1,
    height: 56,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
    alignSelf: 'stretch',
  },
  tryText: {
    color: Colors.light.onPrimary,
    fontSize: 16,
    fontFamily: Typeface.bodyStrong,
  },
  moreTitle: {
    marginTop: 19,
    marginBottom: 10,
    fontSize: 19,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  suggestions: { flexDirection: 'row', gap: 12 },
  suggestion: {
    flex: 1,
    height: 128,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
    paddingTop: 10,
    gap: 4,
  },
  suggestionTile: { width: 72, height: 72 },
  suggestionLabel: {
    color: Colors.light.textSecondary,
    fontFamily: Typeface.body,
    fontSize: 13,
  },
});
