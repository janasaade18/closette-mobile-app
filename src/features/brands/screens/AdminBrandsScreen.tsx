import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { ClosetButton, Icons } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { Closet, Type } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { authErrorMessage } from '@/features/auth/userProfile';
import { fetchAllBrands } from '@/features/catalog/api';
import type { CatalogBrand } from '@/features/catalog/types';
import { DataTable, LetterCircle, Line, Pill, PortalCard, PortalPage, SearchBox, Segments, TwoLines, type TableColumn } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

type Filter = 'all' | 'active' | 'inactive';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
];

export default function AdminBrandsScreen() {
  const router = useRouter();
  const [brands, setBrands] = useState<CatalogBrand[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [nextBrands, products] = await Promise.all([
        fetchAllBrands(),
        supabase.from('brand_products').select('brand_id'),
      ]);
      if (products.error) throw products.error;
      const nextCounts: Record<string, number> = {};
      for (const row of products.data ?? []) {
        nextCounts[row.brand_id] = (nextCounts[row.brand_id] ?? 0) + 1;
      }
      setBrands(nextBrands);
      setCounts(nextCounts);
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
    channel: 'admin-brands-live',
    tables: ['brands', 'brand_products'],
    onChange: () => void load(),
  });

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return brands.filter((brand) => {
      if (filter === 'active' && !brand.isActive) return false;
      if (filter === 'inactive' && brand.isActive) return false;
      if (!search) return true;
      return brand.name.toLowerCase().includes(search);
    });
  }, [brands, filter, query]);

  const activeCount = brands.filter((brand) => brand.isActive).length;
  const columns: TableColumn<CatalogBrand>[] = [
    {
      key: 'brand',
      title: 'Brand',
      flex: 2,
      render: (brand) => (
        <TwoLines
          title={brand.name}
          detail={brand.contactEmail}
          {...(brand.logoUrl ? { imageUrl: brand.logoUrl } : { before: <LetterCircle name={brand.name} dark /> })}
        />
      ),
    },
    {
      key: 'status',
      title: 'Status',
      width: 110,
      render: (brand) => (
        <Pill label={brand.isActive ? 'Active' : 'Inactive'} tone={brand.isActive ? 'olive' : 'grey'} />
      ),
    },
    { key: 'products', title: 'Products', width: 100, render: (brand) => counts[brand.id] ?? 0 },
    {
      key: 'open',
      width: 50,
      render: () => <Text style={styles.open}>Open</Text>,
    },
  ];

  return (
    <PortalPage
      title="Brands"
      subtitle={brands.length ? `${activeCount} active, ${brands.length - activeCount} inactive` : undefined}
      actions={
        <ClosetButton
          label="Add brand"
          kind="navy"
          compact
          icon={Icons.add}
          onPress={() => router.push('/admin/brand/new')}
        />
      }>
      <PortalCard>
        <Line>
          <SearchBox value={query} onChange={setQuery} placeholder="Search brands" />
          <Segments options={FILTERS} value={filter} onChange={setFilter} />
        </Line>
        {loading ? <StatusBlock title="Loading brands" /> : null}
        {!loading && error ? (
          <StatusBlock title="Could not load brands" body={error} actionLabel="Try again" onAction={() => void load()} />
        ) : null}
        {!loading && !error && visible.length === 0 ? (
          brands.length ? (
            <StatusBlock title="No matching brands" />
          ) : (
            <StatusBlock title="No brands yet" body="Add a brand and a login so they can upload a catalog." />
          )
        ) : null}
        {visible.length > 0 ? (
          <DataTable
            columns={columns}
            rows={visible}
            keyOf={(brand) => brand.id}
            onOpen={(brand) => router.push({ pathname: '/admin/brand/[brandId]', params: { brandId: brand.id } })}
          />
        ) : null}
      </PortalCard>
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  open: { ...Type.smallBold, color: Closet.brassInk },
});
