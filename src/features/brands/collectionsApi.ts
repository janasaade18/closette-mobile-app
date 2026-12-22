import type { CatalogProduct } from '@/features/catalog/types';
import type {
  BrandCollectionProductRow,
  BrandCollectionRow,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type BrandCollection = {
  id: string;
  brandId: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  productIds: string[];
};

export type PublicBrandCollection = {
  id: string;
  name: string;
  sortOrder: number;
  products: CatalogProduct[];
};

export async function fetchBrandCollections(
  brandId: string,
): Promise<BrandCollection[]> {
  const { data: collectionsData, error: collectionsError } = await supabase
    .from('brand_collections')
    .select('*')
    .eq('brand_id', brandId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (collectionsError) throw collectionsError;
  const collections = (collectionsData ?? []) as BrandCollectionRow[];
  if (collections.length === 0) return [];

  const ids = collections.map((c) => c.id);
  const { data: linksData, error: linksError } = await supabase
    .from('brand_collection_products')
    .select('*')
    .in('collection_id', ids)
    .order('sort_order', { ascending: true });

  if (linksError) throw linksError;
  const links = (linksData ?? []) as BrandCollectionProductRow[];

  const byCollection = new Map<string, string[]>();
  for (const link of links) {
    const list = byCollection.get(link.collection_id) ?? [];
    list.push(link.product_id);
    byCollection.set(link.collection_id, list);
  }

  return collections.map((row) => ({
    id: row.id,
    brandId: row.brand_id,
    name: row.name,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    productIds: byCollection.get(row.id) ?? [],
  }));
}

export async function fetchPublicBrandCollections(
  brandId: string,
  activeProducts: CatalogProduct[],
): Promise<PublicBrandCollection[]> {
  const collections = await fetchBrandCollections(brandId);
  if (collections.length === 0) return [];

  const productById = new Map<string, CatalogProduct>();
  for (const product of activeProducts) {
    productById.set(product.id, product);
  }

  return collections
    .map((collection) => ({
      id: collection.id,
      name: collection.name,
      sortOrder: collection.sortOrder,
      products: collection.productIds
        .map((id) => productById.get(id))
        .filter((item): item is CatalogProduct => Boolean(item)),
    }))
    .filter((collection) => collection.products.length > 0);
}

export async function createBrandCollection(
  brandId: string,
  name: string,
  sortOrder: number,
): Promise<BrandCollection> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Collection name is required.');
  const { data, error } = await supabase
    .from('brand_collections')
    .insert({
      brand_id: brandId,
      name: trimmed,
      sort_order: sortOrder,
    })
    .select('*')
    .single();

  if (error) throw error;
  const row = data as BrandCollectionRow;
  return {
    id: row.id,
    brandId: row.brand_id,
    name: row.name,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    productIds: [],
  };
}

export async function renameBrandCollection(
  collectionId: string,
  name: string,
): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Collection name is required.');
  const { error } = await supabase
    .from('brand_collections')
    .update({ name: trimmed })
    .eq('id', collectionId);
  if (error) throw error;
}

export async function reorderBrandCollections(
  orderedIds: string[],
): Promise<void> {
  const updates = orderedIds.map((id, index) =>
    supabase
      .from('brand_collections')
      .update({ sort_order: index })
      .eq('id', id),
  );
  const results = await Promise.all(updates);
  const firstError = results.find((res) => res.error)?.error;
  if (firstError) throw firstError;
}

export async function deleteBrandCollection(
  collectionId: string,
): Promise<void> {
  const { error } = await supabase
    .from('brand_collections')
    .delete()
    .eq('id', collectionId);
  if (error) throw error;
}

export async function addProductToCollection(
  collectionId: string,
  productId: string,
  sortOrder: number,
): Promise<void> {
  const { error } = await supabase.from('brand_collection_products').insert({
    collection_id: collectionId,
    product_id: productId,
    sort_order: sortOrder,
  });
  if (error) throw error;
}

export async function removeProductFromCollection(
  collectionId: string,
  productId: string,
): Promise<void> {
  const { error } = await supabase
    .from('brand_collection_products')
    .delete()
    .eq('collection_id', collectionId)
    .eq('product_id', productId);
  if (error) throw error;
}

export async function reorderCollectionProducts(
  collectionId: string,
  orderedProductIds: string[],
): Promise<void> {
  const updates = orderedProductIds.map((productId, index) =>
    supabase
      .from('brand_collection_products')
      .update({ sort_order: index })
      .eq('collection_id', collectionId)
      .eq('product_id', productId),
  );
  const results = await Promise.all(updates);
  const firstError = results.find((res) => res.error)?.error;
  if (firstError) throw firstError;
}
