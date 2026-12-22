import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  LayoutAnimation,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { SavedOutfitsTab } from '@/features/calendar/components/SavedOutfitsTab';
import { useSavedOutfits } from '@/features/calendar/useSavedOutfits';
import { ClosetCategoryRail } from '@/features/closet/components/ClosetCategoryRail';
import { ClosetColorFilter } from '@/features/closet/components/ClosetColorFilter';
import { ClosetFilterStrip } from '@/features/closet/components/ClosetFilterStrip';
import { ClosetGarmentCard } from '@/features/closet/components/ClosetGarmentCard';
import { ClosetGarmentSheet } from '@/features/closet/components/ClosetGarmentSheet';
import { ClosetSearchField } from '@/features/closet/components/ClosetSearchField';
import { slotForGarment } from '@/features/tryon/slots';
import {
  ClosetEmptyState,
  ClosetErrorState,
  ClosetLoadingState,
} from '@/features/closet/components/ClosetStates';
import {
  deleteClosetGarment,
  fetchClosetGarments,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import type { ColorFamily } from '@/features/closet/utils/colorFamilies';
import {
  colorFamilyGroups,
  countByBucket,
  filterAndSortGarments,
  resolveClosetBucket,
  uniquePatterns,
  type ClosetBucket,
  type ClosetSortKey,
} from '@/features/closet/utils/closetOrganize';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function MyClosetScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [garments, setGarments] = useState<ClosetGarment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [bucket, setBucket] = useState<ClosetBucket>('all');
  const [pickedColor, setPickedColor] = useState<{
    family: ColorFamily | null;
    shade: string | null;
  }>({ family: null, shade: null });
  const [selectedPattern, setSelectedPattern] = useState<string | null>(null);
  const [sort, setSort] = useState<ClosetSortKey>('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedGarment, setSelectedGarment] = useState<ClosetGarment | null>(
    null,
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [view, setView] = useState<'pieces' | 'outfits'>('pieces');
  const {
    outfits,
    error: outfitsError,
    reload: reloadOutfits,
  } = useSavedOutfits(user?.id ?? null);
  const showingOutfits = view === 'outfits';

  const loadGarments = useCallback(async () => {
    if (!user?.id) {
      setGarments([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      setError(null);
      const rows = await fetchClosetGarments(user.id);
      setGarments(rows);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadGarments();
      void reloadOutfits();
    }, [loadGarments, reloadOutfits]),
  );

  // Null until the closet has loaded, so no saved piece looks deleted meanwhile.
  const garmentById = useMemo(
    () =>
      (loading || error) && garments.length === 0
        ? null
        : new Map(garments.map((garment) => [garment.id, garment])),
    [garments, loading, error],
  );

  const counts = useMemo(() => countByBucket(garments), [garments]);
  // The colors in the open category, so no swatch leads to an empty closet.
  const colorGroups = useMemo(
    () =>
      colorFamilyGroups(
        bucket === 'all'
          ? garments
          : garments.filter((garment) => resolveClosetBucket(garment) === bucket),
      ),
    [garments, bucket],
  );
  const openGroup =
    colorGroups.find((group) => group.family === pickedColor.family) ?? null;
  const colorFamily = openGroup?.family ?? null;
  const shade =
    openGroup?.shades.find((item) => item.shade === pickedColor.shade)?.shade ?? null;
  const patterns = useMemo(() => uniquePatterns(garments), [garments]);

  const visiblePieces = useMemo(
    () =>
      filterAndSortGarments({
        garments,
        bucket,
        colorFamily,
        shade,
        pattern: selectedPattern,
        query,
        sort,
      }),
    [garments, bucket, colorFamily, shade, selectedPattern, query, sort],
  );

  const filtersActive = Boolean(
    colorFamily || selectedPattern || query.trim() || sort !== 'newest',
  );

  const clearFilters = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setQuery('');
    setPickedColor({ family: null, shade: null });
    setSelectedPattern(null);
    setSort('newest');
    setBucket('all');
  };

  const confirmDelete = (garment: ClosetGarment) => {
    if (!user?.id) return;
    Alert.alert(
      'Remove from closet?',
      `${garmentDisplayName(garment)} will be deleted from your wardrobe.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setDeletingId(garment.id);
              try {
                await deleteClosetGarment(garment.id, user.id);
                setGarments((current) =>
                  current.filter((item) => item.id !== garment.id),
                );
                setSelectedGarment(null);
              } catch (err) {
                Alert.alert('Could not delete', authErrorMessage(err));
              } finally {
                setDeletingId(null);
              }
            })();
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.screen}>
        <View pointerEvents="none" style={styles.topOrb} />
        <View pointerEvents="none" style={styles.bottomOrb} />

        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadGarments();
                void reloadOutfits();
              }}
              tintColor={Colors.light.primary}
            />
          }>
          <Animated.View entering={FadeIn.duration(280)} style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>Wardrobe</Text>
              <Text style={styles.title}>My Closet</Text>
              <Text style={styles.subtitle}>
                {showingOutfits
                  ? 'Outfits you saved'
                  : garments.length === 0
                    ? 'Build a wardrobe that feels like you'
                    : `${garments.length} piece${garments.length === 1 ? '' : 's'} · curated by you`}
              </Text>
            </View>
            {!showingOutfits ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={filtersOpen ? 'Hide filters' : 'Show filters'}
                accessibilityState={{ selected: filtersOpen || filtersActive }}
                onPress={() => {
                  LayoutAnimation.configureNext(
                    LayoutAnimation.Presets.easeInEaseOut,
                  );
                  setFiltersOpen((open) => !open);
                }}
                style={[
                  styles.filterButton,
                  (filtersOpen || filtersActive) && styles.filterButtonOn,
                ]}>
                <SymbolView
                  name={{
                    ios: 'line.3.horizontal.decrease',
                    android: 'filter_list',
                    web: 'filter_list',
                  }}
                  tintColor={
                    filtersOpen || filtersActive
                      ? Colors.light.onPrimary
                      : Colors.light.primary
                  }
                  size={20}
                />
              </Pressable>
            ) : null}
          </Animated.View>

          <View style={styles.switch} accessibilityRole="tablist">
            {(['pieces', 'outfits'] as const).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="tab"
                accessibilityState={{ selected: view === option }}
                onPress={() => setView(option)}
                style={[styles.switchOption, view === option && styles.switchOptionOn]}>
                <Text style={[styles.switchText, view === option && styles.switchTextOn]}>
                  {option === 'pieces' ? 'Pieces' : 'Outfits'}
                </Text>
              </Pressable>
            ))}
          </View>

          {showingOutfits && user?.id ? (
            <SavedOutfitsTab
              userId={user.id}
              outfits={outfits}
              error={outfitsError}
              closet={garmentById}
              onReload={() => void reloadOutfits()}
            />
          ) : (
            <>
              <View style={styles.searchRow}>
                <View style={styles.searchFlex}>
                  <ClosetSearchField value={query} onChangeText={setQuery} />
                </View>
              </View>

              <ClosetCategoryRail
                selected={bucket}
                counts={counts}
                onSelect={(next) => {
                  LayoutAnimation.configureNext(
                    LayoutAnimation.Presets.easeInEaseOut,
                  );
                  setBucket(next);
                }}
              />

              {colorGroups.length > 0 ? (
                <ClosetColorFilter
                  groups={colorGroups}
                  family={colorFamily}
                  shade={shade}
                  onSelect={(family, nextShade) => {
                    LayoutAnimation.configureNext(
                      LayoutAnimation.Presets.easeInEaseOut,
                    );
                    setPickedColor({ family, shade: nextShade });
                  }}
                />
              ) : null}

              {filtersOpen ? (
                <View style={styles.filtersPanel}>
                  <ClosetFilterStrip
                    patterns={patterns}
                    selectedPattern={selectedPattern}
                    sort={sort}
                    onSelectPattern={setSelectedPattern}
                    onSelectSort={setSort}
                  />
                </View>
              ) : null}

              <View style={styles.resultRow}>
                <Text style={styles.resultText}>
                  {loading
                    ? 'Updating…'
                    : `${visiblePieces.length} shown${
                        filtersActive || bucket !== 'all' ? ' · filtered' : ''
                      }`}
                </Text>
                {filtersActive || bucket !== 'all' ? (
                  <Pressable onPress={clearFilters} hitSlop={8}>
                    <Text style={styles.clearText}>Reset</Text>
                  </Pressable>
                ) : null}
              </View>

              {loading ? (
                <ClosetLoadingState />
              ) : error ? (
                <ClosetErrorState
                  message={error}
                  onRetry={() => {
                    setLoading(true);
                    void loadGarments();
                  }}
                />
              ) : visiblePieces.length === 0 ? (
                <ClosetEmptyState
                  filtered={garments.length > 0}
                  onAdd={() => router.push('/home')}
                  onClearFilters={clearFilters}
                />
              ) : (
                <View style={styles.grid}>
                  {visiblePieces.map((garment, index) => (
                    <ClosetGarmentCard
                      key={garment.id}
                      garment={garment}
                      index={index}
                      onPress={() => setSelectedGarment(garment)}
                    />
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>

        {!showingOutfits ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add clothing item"
            onPress={() => router.push('/home')}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
            <Text style={styles.addText}>+</Text>
          </Pressable>
        ) : null}

        <ClosetGarmentSheet
          garment={selectedGarment}
          deleting={Boolean(
            selectedGarment && deletingId === selectedGarment.id,
          )}
          onClose={() => setSelectedGarment(null)}
          onDelete={() => {
            if (selectedGarment) confirmDelete(selectedGarment);
          }}
          onTryOn={
            selectedGarment && slotForGarment(selectedGarment)
              ? () => {
                  const garmentId = selectedGarment.id;
                  setSelectedGarment(null);
                  router.push({ pathname: '/see-it-on-me', params: { garment: garmentId } });
                }
              : undefined
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas },
  screen: { flex: 1, overflow: 'hidden', backgroundColor: Colors.light.canvas },
  scrollView: { flex: 1 },
  content: {
    paddingHorizontal: PageGutter,
    paddingTop: 8,
    paddingBottom: 148,
    gap: 14,
  },
  topOrb: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    right: -70,
    top: -100,
    backgroundColor: Colors.light.warmOrb,
  },
  bottomOrb: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    left: -120,
    top: 540,
    backgroundColor: Colors.light.coolOrb,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.light.textSecondary,
  },
  title: {
    fontSize: 36,
    lineHeight: 42,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  subtitle: {
    fontFamily: Typeface.body,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  filterButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  filterButtonOn: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  switch: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 999,
    backgroundColor: Colors.light.backgroundSelected,
  },
  switchOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 999,
  },
  switchOptionOn: { backgroundColor: Colors.light.backgroundElement },
  switchText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.textSecondary,
  },
  switchTextOn: { color: Colors.light.primary },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchFlex: { flex: 1 },
  filtersPanel: {
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultText: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  clearText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: Colors.light.primary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  addButton: {
    position: 'absolute',
    right: 24,
    bottom: 104,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.light.sand,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.light.shadow,
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 7,
  },
  addText: {
    color: Colors.light.primary,
    fontSize: 36,
    lineHeight: 40,
    fontFamily: Typeface.displayMedium,
  },
  pressed: { opacity: 0.82 },
});
