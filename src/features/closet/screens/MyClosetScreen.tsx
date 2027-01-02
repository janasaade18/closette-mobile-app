import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClosetButton, IconButton, Icons, PageHeading, SectionTitle } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { SavedOutfitsTab } from '@/features/calendar/components/SavedOutfitsTab';
import { registerClosetRefresh } from '@/features/calendar/outfitRefresh';
import { useSavedOutfits } from '@/features/calendar/useSavedOutfits';
import { ClosetCategoryRail } from '@/features/closet/components/ClosetCategoryRail';
import { ClosetColorFilter } from '@/features/closet/components/ClosetColorFilter';
import { ClosetFilterSheet } from '@/features/closet/components/ClosetFilterSheet';
import { ClosetGarmentSheet } from '@/features/closet/components/ClosetGarmentSheet';
import { ClosetSearchField } from '@/features/closet/components/ClosetSearchField';
import { ClosetShelves } from '@/features/closet/components/ClosetShelves';
import { slotForGarment } from '@/features/tryon/slots';
import {
  ClosetEmptyState,
  ClosetErrorState,
  ClosetLoadingState,
} from '@/features/closet/components/ClosetStates';
import { confirmAndDeleteItem } from '@/features/closet/deleteItem';
import type { GarmentFit } from '@/features/closet/fit';
import { fetchClosetGarments, saveGarmentFit } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import type { ColorFamily } from '@/features/closet/utils/colorFamilies';
import {
  CLOSET_BUCKETS,
  colorFamilyGroups,
  countByBucket,
  filterAndSortGarments,
  resolveClosetBucket,
  uniquePatterns,
  type ClosetBucket,
  type ClosetSortKey,
} from '@/features/closet/utils/closetOrganize';

export default function MyClosetScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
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

  /** Shows the new fit at once, and puts the old one back if it can't be saved. */
  const changeFit = async (fit: GarmentFit) => {
    const garment = selectedGarment;
    if (!garment || !user?.id || garment.fit === fit) return;
    const show = (value: ClosetGarment['fit']) => {
      const update = (row: ClosetGarment) => (row.id === garment.id ? { ...row, fit: value } : row);
      setGarments((rows) => rows.map(update));
      setSelectedGarment((row) => (row ? update(row) : row));
    };
    show(fit);
    try {
      await saveGarmentFit(garment.id, user.id, fit);
    } catch (err) {
      show(garment.fit);
      Alert.alert('Could not save the fit', authErrorMessage(err));
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    return registerClosetRefresh(user.id, loadGarments);
  }, [user?.id, loadGarments]);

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

  // Every category on its own shelves, unless one is open or the order matters.
  const sections = useMemo(
    () =>
      CLOSET_BUCKETS.flatMap(({ id, label }) => {
        const items = visiblePieces.filter((garment) => resolveClosetBucket(garment) === id);
        return items.length ? [{ id, label, items }] : [];
      }),
    [visiblePieces],
  );

  const filtersActive = Boolean(
    colorFamily || selectedPattern || query.trim() || sort !== 'newest',
  );

  const clearFilters = () => {
    setQuery('');
    setPickedColor({ family: null, shade: null });
    setSelectedPattern(null);
    setSort('newest');
    setBucket('all');
  };

  const confirmDelete = async (garment: ClosetGarment) => {
    if (!user?.id || deletingId) return;
    try {
      await confirmAndDeleteItem(garment, user, {
        profile,
        onConfirmed: () => setDeletingId(garment.id),
        onDeleted: () => {
          setGarments((current) => current.filter((item) => item.id !== garment.id));
          setSelectedGarment(null);
        },
      });
    } finally {
      setDeletingId(null);
    }
  };

  const newOutfit = () => {
    // So the new outfit is on screen when they come back.
    setView('outfits');
    router.push('/new-outfit');
  };

  const filterButton = (
    <IconButton
      icon={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }}
      label="Filters"
      size={34}
      tone={filtersActive ? 'brass' : 'panel'}
      selected
      onPress={() => setFiltersOpen(true)}
      style={filtersActive ? undefined : styles.filterButton}
    />
  );

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <ScrollView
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
            tintColor={Closet.brass}
          />
        }>
        <PageHeading
          title="My closet"
          subtitle={
            loading && !garments.length
              ? 'Loading your closet…'
              : [
                  `${garments.length} ${garments.length === 1 ? 'piece' : 'pieces'}`,
                  outfits ? `${outfits.length} ${outfits.length === 1 ? 'outfit' : 'outfits'}` : null,
                ]
                  .filter(Boolean)
                  .join(', ')
          }
          right={
            <>
              <IconButton icon={Icons.trash} label="Trash" onPress={() => router.push('/trash')} />
              <IconButton
                icon={Icons.add}
                label="New outfit"
                tone="brass"
                onPress={newOutfit}
              />
            </>
          }
        />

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
            onNew={newOutfit}
          />
        ) : (
          <>
            {garments.length > 0 ? (
              <>
                <ClosetSearchField value={query} onChangeText={setQuery} right={filterButton} />
                <ClosetCategoryRail selected={bucket} counts={counts} onSelect={setBucket} />
                <ClosetButton
                  label="Add a piece"
                  kind="line"
                  compact
                  icon={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }}
                  onPress={() => router.push('/add-piece')}
                />
              </>
            ) : null}

            {filtersActive ? (
              <View style={styles.resultRow}>
                <Text style={styles.resultText}>
                  {visiblePieces.length} {visiblePieces.length === 1 ? 'piece' : 'pieces'} found
                </Text>
                <Pressable accessibilityRole="button" onPress={clearFilters} hitSlop={8}>
                  <Text style={styles.clearText}>Reset</Text>
                </Pressable>
              </View>
            ) : null}

            {loading && !garments.length ? (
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
                onAdd={() => router.push('/add-piece')}
                onClearFilters={clearFilters}
              />
            ) : sort !== 'newest' ? (
              <ClosetShelves garments={visiblePieces} onPress={setSelectedGarment} />
            ) : (
              sections.map((section) => (
                <View key={section.id} style={styles.section}>
                  <SectionTitle title={section.label} action={String(section.items.length)} />
                  <ClosetShelves garments={section.items} onPress={setSelectedGarment} />
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      <ClosetFilterSheet
        visible={filtersOpen}
        patterns={patterns}
        selectedPattern={selectedPattern}
        sort={sort}
        resultCount={visiblePieces.length}
        onSelectPattern={setSelectedPattern}
        onSelectSort={setSort}
        onReset={clearFilters}
        onClose={() => setFiltersOpen(false)}>
        {colorGroups.length > 0 ? (
          <ClosetColorFilter
            groups={colorGroups}
            family={colorFamily}
            shade={shade}
            onSelect={(family, nextShade) => setPickedColor({ family, shade: nextShade })}
          />
        ) : null}
      </ClosetFilterSheet>

      <ClosetGarmentSheet
        garment={selectedGarment}
        deleting={Boolean(
          selectedGarment && deletingId === selectedGarment.id,
        )}
        onClose={() => setSelectedGarment(null)}
        onDelete={() => {
          if (selectedGarment) void confirmDelete(selectedGarment);
        }}
        onChangeFit={(fit) => void changeFit(fit)}
        onFixCutout={() => {
          if (!selectedGarment) return;
          const garmentId = selectedGarment.id;
          setSelectedGarment(null);
          router.push({ pathname: '/fix-cutout', params: { garment: garmentId } });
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 8, paddingBottom: 124, gap: 20 },
  switch: {
    height: 46,
    flexDirection: 'row',
    padding: 4,
    borderRadius: 23,
    backgroundColor: Closet.night,
    borderWidth: 1,
    borderColor: Closet.edge,
  },
  switchOption: { flex: 1, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  switchOptionOn: { ...Surface.brass },
  switchText: { ...Type.smallBold, color: Closet.muted },
  switchTextOn: { color: Closet.ink },
  filterButton: { borderColor: Closet.panel },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  resultText: { ...Type.small, color: Closet.muted },
  clearText: { ...Type.smallBold, color: Closet.brass },
  section: { gap: 14 },
});
