import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  addProductToCollection,
  createBrandCollection,
  deleteBrandCollection,
  fetchBrandCollections,
  removeProductFromCollection,
  renameBrandCollection,
  reorderBrandCollections,
  reorderCollectionProducts,
  type BrandCollection,
} from '@/features/brands/collectionsApi';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import { fetchBrand, fetchOwnedProducts } from '@/features/catalog/api';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { confirmAsync } from '@/features/portal/dialog';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

export default function BrandCollectionsScreen() {
  const { brandId, brandActive } = useAuth();
  const [collections, setCollections] = useState<BrandCollection[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [addingToId, setAddingToId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!brandId) return;
    try {
      setError(null);
      const [brand, nextCollections] = await Promise.all([
        fetchBrand(brandId),
        fetchBrandCollections(brandId),
      ]);
      const owned = brand ? await fetchOwnedProducts(brandId, brand.name) : [];
      setProducts(owned);
      setCollections(nextCollections);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: `brand-collections-${brandId ?? 'none'}`,
    tables: ['brand_collections', 'brand_collection_products', 'brand_products'],
    onChange: () => void load(),
    enabled: Boolean(brandId),
  });

  const productById = useMemo(() => {
    const map = new Map<string, CatalogProduct>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const handleCreate = async () => {
    if (!brandId || creating) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      setActionError('Enter a name for the collection.');
      return;
    }
    setCreating(true);
    setActionError(null);
    try {
      const created = await createBrandCollection(brandId, trimmed, collections.length);
      setCollections((prev) => [...prev, created]);
      setNewName('');
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveRename = async (collectionId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setActionError('Collection name cannot be empty.');
      return;
    }
    setBusyId(collectionId);
    setActionError(null);
    try {
      await renameBrandCollection(collectionId, trimmed);
      setCollections((prev) =>
        prev.map((c) => (c.id === collectionId ? { ...c, name: trimmed } : c)),
      );
      setEditingId(null);
      setEditingName('');
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveCollection = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= collections.length) return;
    const next = [...collections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);
    const reordered = next.map((c, idx) => ({ ...c, sortOrder: idx }));
    setCollections(reordered);
    setActionError(null);
    try {
      await reorderBrandCollections(reordered.map((c) => c.id));
    } catch (err) {
      setActionError(authErrorMessage(err));
      void load();
    }
  };

  const handleDelete = async (collection: BrandCollection) => {
    const confirmed = await confirmAsync(
      'Delete collection',
      `Delete "${collection.name}"? The products inside stay in your catalog.`,
      'Delete',
      true,
    );
    if (!confirmed) return;
    setBusyId(collection.id);
    setActionError(null);
    try {
      await deleteBrandCollection(collection.id);
      setCollections((prev) => prev.filter((c) => c.id !== collection.id));
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleAddProduct = async (collection: BrandCollection, productId: string) => {
    setBusyId(collection.id);
    setActionError(null);
    try {
      await addProductToCollection(collection.id, productId, collection.productIds.length);
      setCollections((prev) =>
        prev.map((c) =>
          c.id === collection.id
            ? { ...c, productIds: [...c.productIds, productId] }
            : c,
        ),
      );
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveProduct = async (collectionId: string, productId: string) => {
    setBusyId(collectionId);
    setActionError(null);
    try {
      await removeProductFromCollection(collectionId, productId);
      setCollections((prev) =>
        prev.map((c) =>
          c.id === collectionId
            ? { ...c, productIds: c.productIds.filter((id) => id !== productId) }
            : c,
        ),
      );
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveProduct = async (
    collection: BrandCollection,
    index: number,
    delta: -1 | 1,
  ) => {
    const target = index + delta;
    if (target < 0 || target >= collection.productIds.length) return;
    const nextIds = [...collection.productIds];
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(target, 0, moved!);
    setCollections((prev) =>
      prev.map((c) => (c.id === collection.id ? { ...c, productIds: nextIds } : c)),
    );
    setActionError(null);
    try {
      await reorderCollectionProducts(collection.id, nextIds);
    } catch (err) {
      setActionError(authErrorMessage(err));
      void load();
    }
  };

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Collections</Text>
          <Text style={styles.subtitle}>
            Group products into named rows that appear in order on your brand page in the app.
          </Text>
        </View>

        <View style={styles.createBar}>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="e.g. Summer 2027"
            placeholderTextColor={Colors.light.textSecondary}
            maxLength={80}
            onSubmitEditing={() => void handleCreate()}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            disabled={creating}
            onPress={() => void handleCreate()}
            style={[styles.primaryButton, creating && styles.disabled]}>
            <Text style={styles.primaryButtonText}>
              {creating ? 'Creating…' : 'Create collection'}
            </Text>
          </Pressable>
        </View>

        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}

        {loading ? <StatusBlock title="Loading collections" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load collections"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}
        {!loading && !error && collections.length === 0 ? (
          <StatusBlock
            title="No collections yet"
            body="Create a collection above to curate horizontal rows on your brand page."
          />
        ) : null}

        {collections.map((collection, index) => {
          const isEditing = editingId === collection.id;
          const isAdding = addingToId === collection.id;
          const isBusy = busyId === collection.id;
          const existingSet = new Set(collection.productIds);
          const availableProducts = products.filter((p) => !existingSet.has(p.id));

          return (
            <View key={collection.id} style={styles.card}>
              <View style={styles.cardHeader}>
                {isEditing ? (
                  <View style={styles.renameRow}>
                    <TextInput
                      value={editingName}
                      onChangeText={setEditingName}
                      maxLength={80}
                      style={[styles.input, styles.renameInput]}
                      onSubmitEditing={() => void handleSaveRename(collection.id)}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={isBusy}
                      onPress={() => void handleSaveRename(collection.id)}
                      style={styles.smallPrimary}>
                      <Text style={styles.smallPrimaryText}>Save</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setEditingId(null);
                        setEditingName('');
                      }}
                      style={styles.smallGhost}>
                      <Text style={styles.smallGhostText}>Cancel</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.titleWrap}>
                    <Text style={styles.collectionName}>{collection.name}</Text>
                    <Text style={styles.collectionCount}>
                      {collection.productIds.length}{' '}
                      {collection.productIds.length === 1 ? 'product' : 'products'}
                    </Text>
                  </View>
                )}

                {!isEditing ? (
                  <View style={styles.headerActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Move collection up"
                      disabled={index === 0 || isBusy}
                      onPress={() => void handleMoveCollection(index, -1)}
                      style={[styles.smallGhost, index === 0 && styles.disabled]}>
                      <Text style={styles.smallGhostText}>↑</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Move collection down"
                      disabled={index === collections.length - 1 || isBusy}
                      onPress={() => void handleMoveCollection(index, 1)}
                      style={[
                        styles.smallGhost,
                        index === collections.length - 1 && styles.disabled,
                      ]}>
                      <Text style={styles.smallGhostText}>↓</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setEditingId(collection.id);
                        setEditingName(collection.name);
                      }}
                      style={styles.smallGhost}>
                      <Text style={styles.smallGhostText}>Rename</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setAddingToId(isAdding ? null : collection.id)
                      }
                      style={styles.smallPrimary}>
                      <Text style={styles.smallPrimaryText}>
                        {isAdding ? 'Done' : 'Add products'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isBusy}
                      onPress={() => void handleDelete(collection)}
                      style={styles.smallDanger}>
                      <Text style={styles.smallDangerText}>Delete</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {isAdding ? (
                <View style={styles.picker}>
                  <Text style={styles.pickerTitle}>Add from your catalog</Text>
                  {availableProducts.length === 0 ? (
                    <Text style={styles.emptyHint}>
                      All of your catalog products are already in this collection.
                    </Text>
                  ) : (
                    <View style={styles.pickerList}>
                      {availableProducts.map((product) => (
                        <View key={product.id} style={styles.pickerRow}>
                          {product.imageUrl ? (
                            <Image source={{ uri: product.imageUrl }} style={styles.thumb} />
                          ) : (
                            <View style={styles.thumb} />
                          )}
                          <View style={styles.itemCopy}>
                            <Text style={styles.itemName} numberOfLines={1}>
                              {product.name}
                            </Text>
                            <Text style={styles.itemMeta} numberOfLines={1}>
                              {product.isActive ? 'Live' : 'Hidden'}
                              {product.price != null ? ` · ${formatPrice(product.price)}` : ''}
                            </Text>
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            disabled={isBusy}
                            onPress={() => void handleAddProduct(collection, product.id)}
                            style={styles.smallPrimary}>
                            <Text style={styles.smallPrimaryText}>Add</Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ) : null}

              {collection.productIds.length === 0 ? (
                <Text style={styles.emptyHint}>
                  No products in this collection yet. Tap Add products to choose pieces.
                </Text>
              ) : (
                <View style={styles.itemsList}>
                  {collection.productIds.map((productId, pIndex) => {
                    const product = productById.get(productId);
                    if (!product) return null;
                    return (
                      <View key={productId} style={styles.itemRow}>
                        {product.imageUrl ? (
                          <Image source={{ uri: product.imageUrl }} style={styles.thumb} />
                        ) : (
                          <View style={styles.thumb} />
                        )}
                        <View style={styles.itemCopy}>
                          <Text style={styles.itemName} numberOfLines={1}>
                            {product.name}
                          </Text>
                          <Text style={styles.itemMeta} numberOfLines={1}>
                            {product.isActive ? 'Live' : 'Hidden'}
                            {product.price != null ? ` · ${formatPrice(product.price)}` : ''}
                          </Text>
                        </View>
                        <View style={styles.itemActions}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Move product up"
                            disabled={pIndex === 0 || isBusy}
                            onPress={() => void handleMoveProduct(collection, pIndex, -1)}
                            style={[styles.smallGhost, pIndex === 0 && styles.disabled]}>
                            <Text style={styles.smallGhostText}>↑</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Move product down"
                            disabled={pIndex === collection.productIds.length - 1 || isBusy}
                            onPress={() => void handleMoveProduct(collection, pIndex, 1)}
                            style={[
                              styles.smallGhost,
                              pIndex === collection.productIds.length - 1 && styles.disabled,
                            ]}>
                            <Text style={styles.smallGhostText}>↓</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={isBusy}
                            onPress={() => void handleRemoveProduct(collection.id, productId)}
                            style={styles.smallDanger}>
                            <Text style={styles.smallDangerText}>Remove</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 16 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: {
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.textSecondary,
    marginTop: 4,
  },
  createBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  input: {
    flex: 1,
    minWidth: 220,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    paddingHorizontal: 14,
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.primary,
  },
  primaryButton: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.onPrimary },
  disabled: { opacity: 0.4 },
  errorText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  card: {
    borderRadius: 24,
    padding: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleWrap: { gap: 2 },
  collectionName: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  collectionCount: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  renameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  renameInput: { minWidth: 180, height: 38 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  smallPrimary: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimaryText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.onPrimary },
  smallGhost: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallGhostText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  smallDanger: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#F3C6C6',
    backgroundColor: '#FFF5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallDangerText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  picker: {
    borderRadius: 18,
    padding: 14,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  pickerTitle: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  pickerList: { gap: 8 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emptyHint: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  itemsList: { gap: 8 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: Colors.light.canvas,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: Colors.light.softBlue,
  },
  itemCopy: { flex: 1, gap: 2 },
  itemName: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  itemMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  itemActions: { flexDirection: 'row', gap: 6, alignItems: 'center' },
});
