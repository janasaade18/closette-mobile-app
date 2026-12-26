import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import { ClosetButton, ClosetField } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { Closet } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  checkOlderProductPhotos,
  decideProductPhoto,
  fetchAllProductsForAdmin,
  hideProductByAdmin,
  setProductFeatured,
  setProductOutOfStock,
  unhideProductByAdmin,
} from '@/features/catalog/api';
import { PhotoStatus } from '@/features/catalog/components/PhotoStatus';
import { REJECT_REASONS, photoSummary, type PhotoNote } from '@/features/catalog/photoCheck';
import { isOnSale } from '@/features/catalog/sale';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { Grid, Line, Notice, Pill, PortalPage, portalText, ProductTile, SearchBox, Segments, TextAction } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

type ProductFilter = 'all' | 'review' | 'rejected' | 'featured' | 'hidden' | 'out_of_stock' | 'sale';

const FILTERS: { id: ProductFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'review', label: 'Needs review' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'featured', label: 'Featured' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'out_of_stock', label: 'Out of stock' },
  { id: 'sale', label: 'On sale' },
];

export default function AdminProductsScreen() {
  const params = useLocalSearchParams<{ q?: string; filter?: string }>();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [query, setQuery] = useState(params.q ?? '');
  const [filter, setFilter] = useState<ProductFilter>('all');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [otherReason, setOtherReason] = useState('');
  const [askOlder, setAskOlder] = useState(false);
  const [hidingId, setHidingId] = useState<string | null>(null);
  const [hideReason, setHideReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // The dashboard links here with ?filter=review.
  useEffect(() => {
    if (params.filter === 'review') setFilter('review');
  }, [params.filter]);

  const load = useCallback(async () => {
    try {
      setError(null);
      setProducts(await fetchAllProductsForAdmin());
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'admin-products-live',
    tables: ['brand_products', 'brands'],
    onChange: () => void load(),
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'review' && p.photoStatus !== 'review') return false;
      if (filter === 'rejected' && p.photoStatus !== 'rejected') return false;
      if (filter === 'featured' && !p.isFeatured) return false;
      if (filter === 'hidden' && !p.hiddenByAdmin) return false;
      if (filter === 'out_of_stock' && !p.outOfStock) return false;
      if (filter === 'sale' && !isOnSale(p)) return false;
      if (!q) return true;
      return `${p.name} ${p.brandName} ${p.category ?? ''}`.toLowerCase().includes(q);
    });
  }, [products, query, filter]);

  /** Shown before the photo check existed, and nobody has asked for a check yet. */
  const older = products.filter(
    (p) => p.photoStatus === 'approved' && !p.photoCheckedAt && !p.photoCheckRequested && p.imageUrl,
  ).length;
  const beingRechecked = products.filter((p) => p.photoCheckRequested).length;

  const decide = async (productId: string, reason: PhotoNote | null) => {
    setBusyId(productId);
    setActionError(null);
    try {
      replaceProduct(await decideProductPhoto(productId, reason ? { approve: false, reason } : { approve: true }));
      setRejectingId(null);
      setOtherReason('');
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const checkOlder = async () => {
    setAskOlder(false);
    setActionError(null);
    try {
      await checkOlderProductPhotos();
      await load();
    } catch (err) {
      setActionError(authErrorMessage(err));
    }
  };

  const replaceProduct = (updated: CatalogProduct) => {
    setProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleHideImmediate = async (productId: string, reason = 'Hidden by Closette') => {
    setBusyId(productId);
    setActionError(null);
    try {
      const updated = await hideProductByAdmin(productId, reason);
      replaceProduct(updated);
      setHidingId(null);
      setHideReason('');
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStock = async (product: CatalogProduct) => {
    setBusyId(product.id);
    setActionError(null);
    try {
      const updated = await setProductOutOfStock(product.id, !product.outOfStock);
      replaceProduct(updated);
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnhide = async (productId: string) => {
    setBusyId(productId);
    setActionError(null);
    try {
      const updated = await unhideProductByAdmin(productId);
      replaceProduct(updated);
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnfeature = async (productId: string) => {
    setBusyId(productId);
    setActionError(null);
    try {
      const updated = await setProductFeatured(productId, false);
      replaceProduct(updated);
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PortalPage
      title="Products"
      subtitle={
        products.length
          ? `Check photos and moderate every brand. Photos: ${photoSummary(products).replace(/ · /g, ', ')}`
          : 'Check photos and moderate products from every brand'
      }>
      <Line>
        <SearchBox value={query} onChange={setQuery} placeholder="Search by product name or brand" />
        <Segments options={FILTERS} value={filter} onChange={setFilter} />
      </Line>

      {older > 0 ? (
        <Notice
          title={`${older} ${older === 1 ? 'product was' : 'products were'} added before photo checks existed`}
          body="They stay on the app until you check them. Any that fail are taken off."
          action={askOlder ? `Yes, check ${older}` : 'Check their photos'}
          onAction={() => (askOlder ? void checkOlder() : setAskOlder(true))}>
          {askOlder ? <ClosetButton label="Not now" kind="line" compact onPress={() => setAskOlder(false)} /> : null}
        </Notice>
      ) : null}
      {beingRechecked > 0 ? (
        <Text style={portalText.muted}>
          Checking {beingRechecked} older {beingRechecked === 1 ? 'photo' : 'photos'}…
        </Text>
      ) : null}
      {actionError ? <Text style={portalText.error}>{actionError}</Text> : null}

      {loading ? <StatusBlock title="Loading products" /> : null}
      {!loading && error ? (
        <StatusBlock
          title="Could not load products"
          body={error}
          actionLabel="Try again"
          onAction={() => void load()}
        />
      ) : null}
      {!loading && !error && visible.length === 0 ? <StatusBlock title="No matching products" /> : null}

      <Grid>
        {visible.map((product) => {
          const busy = busyId === product.id;
          const onSale = isOnSale(product) && product.salePrice != null;
          const isHiding = hidingId === product.id;
          const isRejecting = rejectingId === product.id;
          const saveReason = () =>
            void handleHideImmediate(product.id, hideReason.trim() || 'Hidden by Closette');
          return (
            <ProductTile
              key={product.id}
              name={product.name}
              detail={[product.brandName, product.category].filter(Boolean).join(', ')}
              imageUrl={product.imageUrl}
              price={product.price != null ? formatPrice(onSale ? product.salePrice : product.price) : null}
              oldPrice={onSale ? formatPrice(product.price) : null}>
              <Line style={styles.pills}>
                <PhotoStatus product={product} compact />
                {product.isFeatured ? <Pill label="Featured" tone="brass" /> : null}
                {isOnSale(product) ? <Pill label="Sale" tone="rust" /> : null}
                {product.hiddenByAdmin ? <Pill label="Hidden" tone="grey" /> : null}
                {product.outOfStock ? <Pill label="Out of stock" tone="grey" /> : null}
              </Line>
              {product.hiddenByAdmin ? (
                <Text style={portalText.muted}>Hidden because: {product.hiddenReason ?? 'Hidden by Closette'}</Text>
              ) : null}

              {product.imageUrl ? (
                <Line style={styles.buttons}>
                  {product.photoStatus !== 'approved' ? (
                    <ClosetButton
                      label="Approve"
                      kind="navy"
                      compact
                      accessibilityLabel={`Approve the photo of ${product.name}`}
                      disabled={busy}
                      onPress={() => void decide(product.id, null)}
                    />
                  ) : null}
                  {product.photoStatus !== 'rejected' ? (
                    <ClosetButton
                      label={isRejecting ? 'Cancel' : product.photoStatus === 'approved' ? 'Reject photo' : 'Reject'}
                      kind={isRejecting ? 'quiet' : 'dangerInk'}
                      compact
                      accessibilityLabel={isRejecting ? 'Cancel' : `Reject the photo of ${product.name}`}
                      disabled={busy}
                      onPress={() => {
                        setRejectingId(isRejecting ? null : product.id);
                        setOtherReason('');
                      }}
                    />
                  ) : null}
                </Line>
              ) : null}

              {isRejecting ? (
                <View style={styles.form}>
                  <Text style={portalText.label}>Why? The brand sees this.</Text>
                  {REJECT_REASONS.map((reason) => (
                    <TextAction
                      key={reason.code}
                      label={reason.message}
                      disabled={busy}
                      onPress={() => void decide(product.id, reason)}
                    />
                  ))}
                  <ClosetField
                    onIvory
                    accessibilityLabel="Another reason"
                    value={otherReason}
                    onChangeText={setOtherReason}
                    maxLength={200}
                    placeholder="Or write a reason"
                  />
                  <ClosetButton
                    label="Reject with this reason"
                    kind="navy"
                    compact
                    disabled={busy || !otherReason.trim()}
                    onPress={() => void decide(product.id, { code: 'other', message: otherReason.trim() })}
                  />
                </View>
              ) : null}

              <View style={styles.links}>
                {product.hiddenByAdmin ? (
                  <>
                    <TextAction label="Show again" disabled={busy} onPress={() => void handleUnhide(product.id)} />
                    <TextAction
                      label={isHiding ? 'Close reason' : 'Edit reason'}
                      tone="muted"
                      disabled={busy}
                      onPress={() => {
                        setHidingId(isHiding ? null : product.id);
                        setHideReason(product.hiddenReason ?? '');
                      }}
                    />
                  </>
                ) : (
                  <TextAction
                    label="Hide"
                    tone="danger"
                    disabled={busy}
                    onPress={() => void handleHideImmediate(product.id)}
                  />
                )}
                <TextAction
                  label={product.outOfStock ? 'Mark in stock' : 'Mark out of stock'}
                  tone="muted"
                  disabled={busy}
                  onPress={() => void handleToggleStock(product)}
                />
                {product.isFeatured ? (
                  <TextAction
                    label="Unfeature"
                    tone="muted"
                    disabled={busy}
                    onPress={() => void handleUnfeature(product.id)}
                  />
                ) : null}
              </View>

              {isHiding ? (
                <View style={styles.form}>
                  <ClosetField
                    onIvory
                    accessibilityLabel="Why it is hidden"
                    value={hideReason}
                    onChangeText={(v) => {
                      setHideReason(v);
                      setActionError(null);
                    }}
                    placeholder="Reason shown to the brand"
                    onSubmitEditing={saveReason}
                  />
                  <ClosetButton label="Save reason" kind="navy" compact disabled={busy} onPress={saveReason} />
                </View>
              ) : null}
            </ProductTile>
          );
        })}
      </Grid>
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  pills: { gap: 6 },
  buttons: { gap: 8 },
  form: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: Closet.ivory },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 'auto' },
});
