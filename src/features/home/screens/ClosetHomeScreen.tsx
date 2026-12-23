import { Image as ExpoImage } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { avatarImageUrl, fetchFeaturedProducts } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import { useCatalogResource } from '@/features/catalog/useCatalogResource';
import { garmentDisplayName } from '@/features/closet/services/closetApi';
import { OccasionChips } from '@/features/daily/components/OccasionChips';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';
import { useDailyOutfit } from '@/features/daily/useDailyOutfit';
import { NoteForJana } from '@/features/home/components/NoteForJana';
import { PlacesManagerModal } from '@/features/muse/components/PlacesManagerModal';
import { FeaturedProductCard } from '@/features/shop/components/FeaturedProductCard';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { sizeFit, sortBySizeFit } from '@/features/shop/sizeFit';
import { useOnboarding } from '@/onboarding/OnboardingContext';

interface ClosetHomeScreenProps {
  onAddPiece: () => void;
}

type QuickActionIcon = ComponentProps<typeof SymbolView>['name'];

function formatHomeDate(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

function weatherIconFor(condition?: string | null): QuickActionIcon {
  const c = (condition ?? '').toLowerCase();
  if (c === 'rain') {
    return { ios: 'cloud.rain.fill', android: 'rainy', web: 'rainy' };
  }
  if (c === 'snow') {
    return { ios: 'cloud.snow.fill', android: 'weather_snowy', web: 'weather_snowy' };
  }
  if (c === 'cloudy') {
    return { ios: 'cloud.fill', android: 'cloud', web: 'cloud' };
  }
  return { ios: 'cloud.sun.fill', android: 'partly_cloudy_day', web: 'partly_cloudy_day' };
}

function HomeCardSkeleton() {
  return (
    <View style={styles.lookCard}>
      <View style={styles.cardTop}>
        <View style={styles.skeletonThumb} />
        <View style={styles.cardRight}>
          <View style={styles.skeletonTitle} />
          <View style={styles.skeletonLine} />
          <View style={styles.skeletonLineShort} />
        </View>
      </View>
      <View style={styles.skeletonActions}>
        <View style={styles.skeletonPrimaryBtn} />
        <View style={styles.skeletonSmallBtn} />
        <View style={styles.skeletonSmallBtn} />
      </View>
    </View>
  );
}

export default function ClosetHomeScreen({ onAddPiece }: ClosetHomeScreenProps) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { preferences } = useOnboarding();
  const daily = useDailyOutfit();
  const [placesOpen, setPlacesOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const hasFocusedOnce = useRef(false);

  // Reload from today's calendar plan / dailyStore on focus without calling Muse again.
  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnce.current) {
        hasFocusedOnce.current = true;
        return;
      }
      void daily.refresh({ forceNew: false, silent: true });
    }, [daily.refresh]),
  );
  const featured = useCatalogResource(fetchFeaturedProducts);
  const sortedFeatured = useMemo(
    () => sortBySizeFit(featured.data, (item) => sizeFit(item, profile)),
    [featured.data, profile],
  );
  const [featuredProduct, setFeaturedProduct] = useState<CatalogProduct | null>(null);

  const name =
    profile?.display_name?.trim() ||
    preferences.name?.trim() ||
    'there';
  const photoUrl =
    avatarImageUrl(profile?.photo_url ?? null) ??
    preferences.photoUri ??
    null;

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const activeOutfit =
    daily.outfit ?? (daily.status === 'error' ? daily.yesterdayOutfit : null);

  const weatherChipText = (() => {
    if (daily.weatherOff) return 'Weather off';
    if (daily.placeName && daily.temperature != null) {
      return `${daily.placeName} · ${daily.temperature}°`;
    }
    if (daily.temperature != null) return `${daily.temperature}°`;
    if (daily.placeName) return daily.placeName;
    return 'Set your city';
  })();

  const recentGarments = daily.garments.slice(0, 6);

  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await daily.refresh({ forceNew: false });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.screen}>
        <View pointerEvents="none" style={styles.topOrb} />
        <View pointerEvents="none" style={styles.bottomOrb} />

        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                void handlePullRefresh();
              }}
              tintColor={Colors.light.primary}
            />
          }
          contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.dateLine}>{formatHomeDate()}</Text>
              <Text style={styles.greeting}>{greeting}</Text>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Weather and city"
                onPress={() => (daily.weatherOff ? router.navigate('/profile') : setPlacesOpen(true))}
                style={styles.weather}>
                <SymbolView
                  name={weatherIconFor(daily.condition)}
                  tintColor={Colors.light.primary}
                  size={15}
                />
                <Text style={styles.weatherText} numberOfLines={1}>
                  {weatherChipText}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open profile settings"
                onPress={() => router.navigate('/profile')}
                style={styles.avatar}>
                {photoUrl ? (
                  <Image source={{ uri: photoUrl }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
                )}
              </Pressable>
            </View>
          </View>
          <NoteForJana name={name} />

          {daily.status === 'loading' ? (
            <HomeCardSkeleton />
          ) : daily.status === 'too_few_pieces' ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                Add a few more pieces to get a daily outfit
              </Text>
              <Text style={styles.emptyBody}>
                Once you have a few pieces in your closet, Muse will put together today&apos;s look for you.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={onAddPiece}
                style={styles.emptyBtn}>
                <Text style={styles.emptyBtnText}>Add a piece</Text>
              </Pressable>
            </View>
          ) : daily.status === 'error' && !activeOutfit ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Couldn&apos;t make today&apos;s outfit</Text>
              <Text style={styles.emptyBody}>
                {daily.error || 'Check your connection and try again.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void daily.refresh({ forceNew: true });
                }}
                style={styles.emptyBtn}>
                <Text style={styles.emptyBtnText}>Try again</Text>
              </Pressable>
            </View>
          ) : activeOutfit ? (
            <View style={styles.lookCard}>
              {daily.status === 'error' && activeOutfit.isYesterdayFallback ? (
                <View style={styles.fallbackBanner}>
                  <Text style={styles.fallbackText}>
                    Couldn&apos;t reach Muse · Showing yesterday&apos;s outfit
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void daily.refresh({ forceNew: true });
                    }}>
                    <Text style={styles.fallbackRetry}>Try again</Text>
                  </Pressable>
                </View>
              ) : null}

              {daily.planNotice ? (
                <View style={styles.fallbackBanner}>
                  <Text style={styles.fallbackText}>{daily.planNotice}</Text>
                </View>
              ) : null}

              {activeOutfit.planned ? (
                <View style={styles.plannedRow}>
                  <View style={styles.plannedPill}>
                    <Text style={styles.plannedPillText}>Planned for today</Text>
                  </View>
                  {activeOutfit.planNote ? (
                    <Text style={styles.plannedNote} numberOfLines={1}>
                      {activeOutfit.planNote}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <OccasionChips
                selectedChipId={daily.selectedChip.id}
                disabled={daily.changingOccasion || daily.shuffling}
                fallbackMessage={daily.occasionFallbackMessage}
                onSelect={(chip) => {
                  void daily.selectOccasion(chip);
                }}
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Today's look"
                onPress={() => router.push('/today')}
                style={styles.cardTop}>
                <OutfitCollage pieces={activeOutfit.pieces} size="thumb" />

                <View style={styles.cardRight}>
                  <Text style={styles.lookTitle}>Today&apos;s look</Text>
                  <Text style={styles.lookReason} numberOfLines={2}>
                    {activeOutfit.reason}
                  </Text>
                  <Text style={styles.lookMeta}>
                    {activeOutfit.pieces.length}{' '}
                    {activeOutfit.pieces.length === 1 ? 'piece' : 'pieces'} · View look ›
                  </Text>
                </View>
              </Pressable>

              <View style={styles.cardActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={daily.feedbackBusy}
                  onPress={() => {
                    void daily.wearToday();
                  }}
                  style={[
                    styles.wearBtn,
                    activeOutfit.worn && styles.wearBtnDone,
                  ]}>
                  <Text style={styles.wearBtnText}>
                    {activeOutfit.worn ? 'Wearing today ✓' : 'Wear today'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Shuffle outfit"
                  disabled={daily.shuffling}
                  onPress={() => {
                    void daily.shuffle();
                  }}
                  style={styles.iconActionBtn}>
                  {daily.shuffling ? (
                    <ActivityIndicator size="small" color={Colors.light.primary} />
                  ) : (
                    <SymbolView
                      name={{ ios: 'shuffle', android: 'shuffle', web: 'shuffle' }}
                      size={17}
                      tintColor={Colors.light.primary}
                    />
                  )}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={activeOutfit.saved ? 'Saved' : 'Save outfit'}
                  disabled={daily.feedbackBusy}
                  onPress={() => {
                    void daily.toggleSave();
                  }}
                  style={[
                    styles.iconActionBtn,
                    activeOutfit.saved && styles.iconActionBtnActive,
                  ]}>
                  <SymbolView
                    name={{
                      ios: activeOutfit.saved ? 'bookmark.fill' : 'bookmark',
                      android: activeOutfit.saved ? 'bookmark' : 'bookmark_border',
                      web: activeOutfit.saved ? 'bookmark' : 'bookmark_border',
                    }}
                    size={17}
                    tintColor={
                      activeOutfit.saved ? Colors.light.onPrimary : Colors.light.primary
                    }
                  />
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.quickActions}>
            <QuickAction
              icon={{ ios: 'plus', android: 'add', web: 'add' }}
              title="Add piece"
              onPress={onAddPiece}
            />
            <QuickAction
              icon={{ ios: 'viewfinder', android: 'center_focus_strong', web: 'center_focus_strong' }}
              title="Try on"
              onPress={() => router.push('/see-it-on-me')}
            />
            <QuickAction
              icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
              title="Plan week"
              onPress={() => router.push('/calendar')}
            />
          </View>

          {!featured.loading && !featured.error && sortedFeatured.length > 0 ? (
            <View style={styles.featuredSection}>
              <Text style={styles.sectionTitle}>Featured in the shop</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recentItems}>
                {sortedFeatured.map((item) => (
                  <FeaturedProductCard
                    key={item.id}
                    product={item}
                    fit={sizeFit(item, profile)}
                    onPress={() => setFeaturedProduct(item)}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}

          {recentGarments.length > 0 ? (
            <View style={styles.recentSection}>
              <Text style={styles.sectionTitle}>Recently added</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recentItems}>
                {recentGarments.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={garmentDisplayName(item)}
                    onPress={() => router.navigate('/closet')}
                    style={styles.recentTile}>
                    {item.cutout_url ? (
                      <ExpoImage
                        source={{ uri: item.cutout_url }}
                        style={styles.recentImg}
                        contentFit="contain"
                      />
                    ) : (
                      <SymbolView
                        name={{ ios: 'tshirt.fill', android: 'checkroom', web: 'checkroom' }}
                        size={26}
                        tintColor={Colors.light.textSecondary}
                      />
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </ScrollView>
        <FeaturedProductSheet
          product={featuredProduct}
          buySource="home"
          onClose={() => setFeaturedProduct(null)}
        />
      </View>

      {user?.id ? (
        <PlacesManagerModal
          visible={placesOpen}
          userId={user.id}
          onClose={() => setPlacesOpen(false)}
          onActivePlace={() => {
            setPlacesOpen(false);
            void daily.refresh({ forceNew: false });
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function QuickAction({
  icon,
  title,
  onPress,
}: {
  icon: QuickActionIcon;
  title: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={styles.quickAction}>
      <SymbolView name={icon} tintColor={Colors.light.primary} size={24} />
      <Text style={styles.quickTitle}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas },
  screen: { flex: 1, overflow: 'hidden', backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 125, gap: 16 },
  topOrb: {
    position: 'absolute',
    width: 152,
    height: 152,
    borderRadius: 76,
    right: -66,
    top: -92,
    backgroundColor: Colors.light.warmOrb,
  },
  bottomOrb: {
    position: 'absolute',
    width: 268,
    height: 268,
    borderRadius: 134,
    left: -112,
    top: 455,
    backgroundColor: Colors.light.coolOrb,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
  },
  dateLine: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.textSecondary,
    marginBottom: 2,
  },
  greeting: {
    fontSize: 15,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
  name: {
    fontSize: 30,
    lineHeight: 35,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  weather: {
    height: 38,
    maxWidth: 145,
    paddingHorizontal: 12,
    borderRadius: 19,
    backgroundColor: Colors.light.backgroundElement,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  weatherText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: Colors.light.primary,
    flexShrink: 1,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
    overflow: 'hidden',
  },
  avatarImage: { width: 48, height: 48 },
  avatarText: {
    color: Colors.light.onPrimary,
    fontSize: 18,
    fontFamily: Typeface.display,
  },
  lookCard: {
    padding: 16,
    borderRadius: 28,
    backgroundColor: Colors.light.backgroundElement,
    gap: 14,
  },
  fallbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.light.sand,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 8,
  },
  fallbackText: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
    flex: 1,
  },
  fallbackRetry: {
    fontSize: 12,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
    textDecorationLine: 'underline',
  },
  plannedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  plannedPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: Colors.light.sand,
  },
  plannedPillText: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  plannedNote: {
    fontSize: 12,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    flex: 1,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  cardRight: {
    flex: 1,
    gap: 6,
  },
  lookTitle: {
    color: Colors.light.primary,
    fontSize: 20,
    fontFamily: Typeface.display,
  },
  lookReason: {
    color: Colors.light.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Typeface.body,
  },
  lookMeta: {
    color: Colors.light.primary,
    fontSize: 13,
    fontFamily: Typeface.bodyStrong,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wearBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wearBtnDone: {
    backgroundColor: Colors.light.slate,
  },
  wearBtnText: {
    color: Colors.light.onPrimary,
    fontSize: 14,
    fontFamily: Typeface.bodyStrong,
  },
  iconActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionBtnActive: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  emptyCard: {
    padding: 20,
    borderRadius: 28,
    backgroundColor: Colors.light.backgroundElement,
    gap: 8,
  },
  emptyTitle: {
    color: Colors.light.primary,
    fontSize: 18,
    fontFamily: Typeface.display,
  },
  emptyBody: {
    color: Colors.light.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Typeface.body,
  },
  emptyBtn: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: Colors.light.primary,
  },
  emptyBtnText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 12,
  },
  quickAction: {
    flex: 1,
    height: 86,
    borderRadius: 26,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickTitle: {
    fontFamily: Typeface.body,
    color: Colors.light.primary,
    fontSize: 14,
  },
  // The content column already spaces sections 16 apart.
  featuredSection: {},
  recentSection: {
    marginTop: 2,
  },
  sectionTitle: {
    color: Colors.light.primary,
    fontFamily: Typeface.display,
    fontSize: 19,
    marginBottom: 10,
  },
  recentItems: {
    gap: 12,
  },
  recentTile: {
    width: 88,
    height: 88,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentImg: {
    width: '100%',
    height: '100%',
  },
  skeletonThumb: {
    width: 130,
    height: 140,
    borderRadius: 20,
    backgroundColor: Colors.light.canvas,
  },
  skeletonTitle: {
    width: '72%',
    height: 20,
    borderRadius: 8,
    backgroundColor: Colors.light.canvas,
  },
  skeletonLine: {
    width: '94%',
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.light.canvas,
  },
  skeletonLineShort: {
    width: '55%',
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.light.canvas,
  },
  skeletonActions: {
    flexDirection: 'row',
    gap: 8,
  },
  skeletonPrimaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.light.canvas,
  },
  skeletonSmallBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.light.canvas,
  },
});
