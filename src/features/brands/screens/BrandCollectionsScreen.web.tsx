import { Image } from 'expo-image';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ClosetButton, ClosetField, IconButton, Icons, ShelfRow } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { Closet, Type } from '@/constants/theme';
import { useFocusEffect } from 'expo-router';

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
import { Line, PortalCard, PortalIcons, PortalPage, portalText, TwoLines } from '@/features/portal/ui';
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
    <PortalPage title="Collections" subtitle="Each collection is a shelf on your brand page, in this order.">
      <View style={styles.create}>
        <View style={styles.createField}>
          <ClosetField
            onIvory
            accessibilityLabel="Name of the new collection"
            value={newName}
            onChangeText={setNewName}
            placeholder="Summer 2027"
            maxLength={80}
            onSubmitEditing={() => void handleCreate()}
          />
        </View>
        <ClosetButton
          label={creating ? 'Creating…' : 'Create collection'}
          kind="navy"
          icon={Icons.add}
          disabled={creating}
          onPress={() => void handleCreate()}
        />
      </View>

      {actionError ? <Text style={portalText.error}>{actionError}</Text> : null}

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
        <StatusBlock title="No collections yet" body="Create one above to group products on your brand page." />
      ) : null}

      {collections.map((collection, index) => {
        const isEditing = editingId === collection.id;
        const isAdding = addingToId === collection.id;
        const isBusy = busyId === collection.id;
        const existingSet = new Set(collection.productIds);
        const availableProducts = products.filter((p) => !existingSet.has(p.id));

        return (
          <PortalCard key={collection.id}>
            {isEditing ? (
              <View style={styles.create}>
                <View style={styles.createField}>
                  <ClosetField
                    onIvory
                    accessibilityLabel="Name of the collection"
                    value={editingName}
                    onChangeText={setEditingName}
                    maxLength={80}
                    onSubmitEditing={() => void handleSaveRename(collection.id)}
                  />
                </View>
                <ClosetButton
                  label="Save"
                  kind="navy"
                  compact
                  disabled={isBusy}
                  onPress={() => void handleSaveRename(collection.id)}
                />
                <ClosetButton
                  label="Cancel"
                  kind="quiet"
                  compact
                  onPress={() => {
                    setEditingId(null);
                    setEditingName('');
                  }}
                />
              </View>
            ) : (
              <View style={styles.head}>
                <View style={styles.headWords}>
                  <Text style={styles.name}>{collection.name}</Text>
                  <Text style={portalText.muted}>
                    {collection.productIds.length} {collection.productIds.length === 1 ? 'product' : 'products'}
                  </Text>
                </View>
                <Line>
                  <IconButton
                    icon={PortalIcons.up}
                    tone="linen"
                    label="Move collection up"
                    disabled={index === 0 || isBusy}
                    onPress={() => void handleMoveCollection(index, -1)}
                  />
                  <IconButton
                    icon={PortalIcons.down}
                    tone="linen"
                    label="Move collection down"
                    disabled={index === collections.length - 1 || isBusy}
                    onPress={() => void handleMoveCollection(index, 1)}
                  />
                  <ClosetButton
                    label="Rename"
                    kind="quiet"
                    compact
                    onPress={() => {
                      setEditingId(collection.id);
                      setEditingName(collection.name);
                    }}
                  />
                  <ClosetButton
                    label={isAdding ? 'Done' : 'Add products'}
                    kind={isAdding ? 'navy' : 'quiet'}
                    compact
                    icon={isAdding ? undefined : Icons.add}
                    onPress={() => setAddingToId(isAdding ? null : collection.id)}
                  />
                  <ClosetButton
                    label="Delete"
                    kind="dangerInk"
                    compact
                    disabled={isBusy}
                    onPress={() => void handleDelete(collection)}
                  />
                </Line>
              </View>
            )}

            {collection.productIds.length === 0 ? (
              <Text style={portalText.muted}>Nothing on this shelf yet. Press Add products to fill it.</Text>
            ) : (
              <ShelfRow>
                <ScrollView horizontal contentContainerStyle={styles.shelf}>
                  {collection.productIds.map((productId, pIndex) => {
                    const product = productById.get(productId);
                    if (!product) return null;
                    return (
                      <View key={productId} style={styles.piece}>
                        {product.imageUrl ? (
                          <Image source={{ uri: product.imageUrl }} style={styles.picture} contentFit="contain" />
                        ) : (
                          <View style={styles.picture} />
                        )}
                        <Text style={styles.pieceName} numberOfLines={1}>
                          {product.name}
                        </Text>
                        <Text style={portalText.muted} numberOfLines={1}>
                          {[product.isActive ? 'Live' : 'Hidden', product.price != null ? formatPrice(product.price) : null]
                            .filter(Boolean)
                            .join(', ')}
                        </Text>
                        <View style={styles.pieceActions}>
                          <IconButton
                            icon={PortalIcons.left}
                            tone="linen"
                            size={30}
                            label={`Move ${product.name} left`}
                            disabled={pIndex === 0 || isBusy}
                            onPress={() => void handleMoveProduct(collection, pIndex, -1)}
                          />
                          <IconButton
                            icon={PortalIcons.right}
                            tone="linen"
                            size={30}
                            label={`Move ${product.name} right`}
                            disabled={pIndex === collection.productIds.length - 1 || isBusy}
                            onPress={() => void handleMoveProduct(collection, pIndex, 1)}
                          />
                          <IconButton
                            icon={Icons.close}
                            tone="linen"
                            size={30}
                            label={`Remove ${product.name}`}
                            disabled={isBusy}
                            onPress={() => void handleRemoveProduct(collection.id, productId)}
                          />
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              </ShelfRow>
            )}

            {isAdding ? (
              <View style={styles.picker}>
                <Text style={portalText.label}>Add from your catalog</Text>
                {availableProducts.length === 0 ? (
                  <Text style={portalText.muted}>Everything in your catalog is already in this collection.</Text>
                ) : (
                  availableProducts.map((product) => (
                    <View key={product.id} style={styles.pickerRow}>
                      <View style={styles.pickerWords}>
                        <TwoLines
                          title={product.name}
                          detail={[
                            product.isActive ? 'Live' : 'Hidden',
                            product.price != null ? formatPrice(product.price) : null,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                          imageUrl={product.imageUrl}
                        />
                      </View>
                      <ClosetButton
                        label="Add"
                        kind="navy"
                        compact
                        accessibilityLabel={`Add ${product.name}`}
                        disabled={isBusy}
                        onPress={() => void handleAddProduct(collection, product.id)}
                      />
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </PortalCard>
        );
      })}
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  create: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  createField: { flexGrow: 1, flexBasis: 260 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  headWords: { gap: 1 },
  name: { ...Type.heading, color: Closet.ink },
  shelf: { gap: 14, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 12 },
  piece: { width: 132, alignItems: 'center', gap: 2 },
  picture: { width: 112, height: 112, marginBottom: 4 },
  pieceName: { ...Type.smallBold, color: Closet.ink, textAlign: 'center' },
  pieceActions: { flexDirection: 'row', gap: 6, marginTop: 6 },
  picker: { gap: 12, padding: 18, borderRadius: 14, backgroundColor: Closet.ivory },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickerWords: { flex: 1, minWidth: 0 },
});
