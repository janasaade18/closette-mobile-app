import { Image as ExpoImage } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ClosetButton,
  type ClosetIcon,
  Drawer,
  EmptyHangers,
  HookLoader,
  IconButton,
  Icons,
  LitBox,
  SectionTitle,
  ShelfRow,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { tryOnParams } from '@/features/calendar/outfits';
import { fetchFeaturedProducts } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import { useCatalogResource } from '@/features/catalog/useCatalogResource';
import { garmentDisplayName } from '@/features/closet/services/closetApi';
import { NoOutfitCard } from '@/features/daily/components/NoOutfitCard';
import { OccasionChips } from '@/features/daily/components/OccasionChips';
import { OutfitBoard } from '@/features/daily/components/OutfitBoard';
import { useDailyOutfit } from '@/features/daily/useDailyOutfit';
import { NoteForJana } from '@/features/home/components/NoteForJana';
import { PlacesManagerModal } from '@/features/muse/components/PlacesManagerModal';
import { FeaturedProductCard } from '@/features/shop/components/FeaturedProductCard';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { sizeFit, sortBySizeFit } from '@/features/shop/sizeFit';
import { formatWeatherCondition } from '@/features/weather/useTodayWeather';
import { weatherIcon } from '@/features/weather/weatherIcon';
import { useOnboarding } from '@/onboarding/OnboardingContext';

interface ClosetHomeScreenProps {
  onAddPiece: () => void;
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
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const activeOutfit =
    daily.outfit ?? (daily.status === 'error' ? daily.yesterdayOutfit : null);

  const conditionText = formatWeatherCondition(daily.condition, daily.rainChance);
  const weatherWords =
    daily.temperature != null
      ? `${daily.temperature}°${conditionText ? ` and ${conditionText.toLowerCase()}` : ''}`
      : null;
  const weatherLine = daily.weatherOff
    ? 'Weather is off'
    : weatherWords
      ? `${weatherWords}${daily.placeName ? ` in ${daily.placeName}` : ''}`
      : daily.placeName || 'Set your city';
  const openWeather = () => (daily.weatherOff ? router.navigate('/profile') : setPlacesOpen(true));

  const recentGarments = daily.garments.slice(0, 6);

  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([daily.refresh({ forceNew: false }), featured.reload()]);
    } finally {
      setRefreshing(false);
    }
  };

  const badge = !activeOutfit
    ? null
    : activeOutfit.isYesterdayFallback
      ? 'Yesterday’s outfit'
      : activeOutfit.planned
        ? 'Planned for today'
        : weatherWords
          ? `Picked for ${weatherWords}`
          : 'Today’s look';

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void handlePullRefresh();
            }}
            tintColor={Closet.brass}
          />
        }
        contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerWords}>
            <Text accessibilityRole="header" style={styles.greeting} numberOfLines={1} adjustsFontSizeToFit>
              {`${greeting}, ${name}`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Weather and city"
              hitSlop={8}
              onPress={openWeather}
              style={styles.weather}>
              <SymbolView name={weatherIcon(daily.condition)} tintColor={Closet.brassLight} size={17} />
              <Text style={styles.weatherText} numberOfLines={1}>
                {weatherLine}
              </Text>
            </Pressable>
          </View>
          <IconButton
            icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
            label="Reminders"
            onPress={() => router.navigate('/profile')}
          />
        </View>
        <NoteForJana name={name} />

        {daily.status === 'loading' ? (
          <LitBox shelf>
            <HookLoader onIvory body="Muse is picking today’s look" style={styles.boardWait} />
          </LitBox>
        ) : daily.status === 'too_few_pieces' ? (
          <NoOutfitCard
            noOutfit={daily.noOutfit}
            selectedChip={daily.selectedChip}
            changingOccasion={daily.changingOccasion}
            onSelectOccasion={(chip) => {
              void daily.selectOccasion(chip);
            }}
            onAddPiece={onAddPiece}
          />
        ) : daily.status === 'error' && !activeOutfit ? (
          <LitBox>
            <View style={styles.empty}>
              <EmptyHangers count={3} lit={1} />
              <Text style={styles.emptyTitle}>Couldn’t make today’s outfit</Text>
              <Text style={styles.emptyBody}>
                {daily.error || 'Check your connection and try again.'}
              </Text>
              <ClosetButton
                label="Try again"
                kind="navy"
                onPress={() => {
                  void daily.refresh({ forceNew: true });
                }}
                style={styles.emptyButton}
              />
            </View>
          </LitBox>
        ) : activeOutfit ? (
          <View style={styles.look}>
            {daily.status === 'error' && activeOutfit.isYesterdayFallback ? (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>Couldn’t reach Muse. This is yesterday’s outfit.</Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => {
                    void daily.refresh({ forceNew: true });
                  }}>
                  <Text style={styles.noticeAction}>Try again</Text>
                </Pressable>
              </View>
            ) : null}
            {daily.planNotice ? (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>{daily.planNotice}</Text>
              </View>
            ) : null}
            {daily.shuffleNotice ? (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>{daily.shuffleNotice}</Text>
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
              onPress={() => router.push('/today')}>
              <OutfitBoard
                pieces={activeOutfit.pieces}
                height={290}
                badge={badge}
                badgeIcon={activeOutfit.planned ? { ios: 'calendar', android: 'event', web: 'event' } : Icons.sparkles}
              />
            </Pressable>

            <Text style={styles.reason} numberOfLines={2}>
              {activeOutfit.planned && activeOutfit.planNote ? activeOutfit.planNote : activeOutfit.reason}
            </Text>

            <View style={styles.actions}>
              <LookAction
                icon={activeOutfit.worn ? Icons.check : Icons.hanger}
                title={activeOutfit.worn ? 'Wearing it' : 'Wear today'}
                selected={activeOutfit.worn}
                disabled={daily.feedbackBusy}
                onPress={() => {
                  void daily.wearToday();
                }}
              />
              <LookAction
                icon={{ ios: 'shuffle', android: 'shuffle', web: 'shuffle' }}
                title="Shuffle"
                busy={daily.shuffling}
                onPress={() => {
                  void daily.shuffle();
                }}
              />
              <LookAction
                icon={{
                  ios: activeOutfit.saved ? 'bookmark.fill' : 'bookmark',
                  android: activeOutfit.saved ? 'bookmark' : 'bookmark_border',
                  web: activeOutfit.saved ? 'bookmark' : 'bookmark_border',
                }}
                title={activeOutfit.saved ? 'Saved' : 'Save'}
                selected={activeOutfit.saved}
                disabled={daily.feedbackBusy}
                onPress={() => {
                  void daily.toggleSave();
                }}
              />
              <LookAction
                icon={Icons.person}
                title="See it on me"
                onPress={() =>
                  router.push({ pathname: '/see-it-on-me', params: tryOnParams(activeOutfit.pieces) })
                }
              />
            </View>
          </View>
        ) : null}

        <View style={styles.group}>
          <SectionTitle title="Quick drawers" />
          <Drawer title="Add a piece" subtitle="Take a photo or pick one" onPress={onAddPiece} />
          <Drawer
            title="Plan my week"
            subtitle="Outfits and events on your calendar"
            onPress={() => router.push('/calendar')}
          />
        </View>

        {recentGarments.length > 0 ? (
          <View style={styles.group}>
            <SectionTitle title="Recently added" action="See all" onAction={() => router.navigate('/closet')} />
            <ShelfRow>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shelf}>
                {recentGarments.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={garmentDisplayName(item)}
                    onPress={() => router.navigate('/closet')}
                    style={styles.shelfItem}>
                    {item.cutout_url ? (
                      <ExpoImage
                        source={{ uri: item.cutout_url }}
                        style={styles.shelfImage}
                        contentFit="contain"
                        contentPosition="bottom"
                      />
                    ) : (
                      <SymbolView name={Icons.hanger} size={30} tintColor={Closet.oak} />
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            </ShelfRow>
          </View>
        ) : null}

        {!featured.loading && !featured.error && sortedFeatured.length > 0 ? (
          <View style={styles.group}>
            <SectionTitle title="Featured in the shop" action="Shop" onAction={() => router.navigate('/shop')} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.bleed}
              contentContainerStyle={styles.featured}>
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
      </ScrollView>

      <FeaturedProductSheet
        product={featuredProduct}
        source="home"
        onClose={() => setFeaturedProduct(null)}
      />

      {user?.id ? (
        <PlacesManagerModal
          visible={placesOpen}
          userId={user.id}
          onClose={() => setPlacesOpen(false)}
          onActivePlace={() => {
            setPlacesOpen(false);
            void daily.refresh({ forceNew: false });
          }}
          onNoPlaces={() => void daily.refresh({ forceNew: false })}
        />
      ) : null}
    </SafeAreaView>
  );
}

function LookAction({
  icon,
  title,
  onPress,
  selected = false,
  disabled = false,
  busy = false,
}: {
  icon: ClosetIcon;
  title: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <View style={styles.action}>
      <IconButton
        icon={icon}
        label={title}
        size={48}
        tone={selected ? 'brass' : 'panel'}
        disabled={disabled}
        busy={busy}
        onPress={onPress}
      />
      <Text style={styles.actionText} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 8, paddingBottom: 124, gap: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerWords: { flex: 1, gap: 2 },
  greeting: { ...Type.title, color: Closet.ivory },
  weather: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  weatherText: { flexShrink: 1, ...Type.small, color: Closet.muted },
  boardWait: { height: 330 },
  empty: { alignItems: 'center', gap: 6, paddingTop: 34, paddingBottom: 24, paddingHorizontal: 0 },
  emptyTitle: { ...Type.heading, color: Closet.ink, textAlign: 'center', marginTop: 20 },
  emptyBody: { ...Type.small, color: Closet.mutedInk, textAlign: 'center', paddingHorizontal: 28 },
  emptyButton: { alignSelf: 'stretch', marginTop: 18, marginHorizontal: 32 },
  look: { gap: 16 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Closet.brass,
    backgroundColor: Closet.brassTint,
  },
  noticeText: { flex: 1, ...Type.small, color: Closet.brassLight },
  noticeAction: { ...Type.smallBold, color: Closet.brass },
  reason: { ...Type.small, color: Closet.muted, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-between' },
  action: { flex: 1, alignItems: 'center', gap: 8 },
  actionText: { ...Type.tiny, color: Closet.ivory },
  group: { gap: 12 },
  shelf: { flexGrow: 1, alignItems: 'flex-end', paddingHorizontal: 16, paddingTop: 16, gap: 16 },
  shelfItem: { width: 66, height: 76, alignItems: 'center', justifyContent: 'flex-end' },
  shelfImage: { width: '100%', height: '100%' },
  bleed: { marginHorizontal: -PageGutter },
  featured: { paddingHorizontal: PageGutter, gap: 18 },
});
