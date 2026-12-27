import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ClosetButton, Icons } from '@/components/closet';
import { Closet } from '@/constants/theme';
import { SymbolView } from 'expo-symbols';
import * as XLSX from 'xlsx';

import { goBackOr } from '@/lib/navigation';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import {
  formatSizeLabel,
  isShoesCategory,
  parseGender,
  parseSizesColumn,
  parseStylesColumn,
  type ProductGender,
} from '@/features/brands/productAttributes';
import { bulkCreateProducts, fetchBrand, type BulkProductInput } from '@/features/catalog/api';
import { formatPrice } from '@/features/catalog/types';
import { DataTable, Line, Notice, Pill, PortalCard, PortalIcons, PortalPage, portalText, TextAction, TwoLines, type TableColumn } from '@/features/portal/ui';

type ParsedRow = {
  rowNumber: number;
  name: string;
  description: string | null;
  price: number | null;
  category: string | null;
  gender: ProductGender | null;
  styleTags: string[];
  sizes: string[];
  imageUrl: string | null;
  salePrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  outOfStock: boolean;
  error: string | null;
};

const TEMPLATE_ROWS = [
  {
    name: 'Linen Summer Dress',
    description: 'Breathable beige linen midi dress',
    price: 89.99,
    category: 'Dresses',
    gender: 'women',
    styles: 'Minimal, Smart casual',
    sizes: 'XS, S, M, L',
    image_url: 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?w=800',
    sale_price: 69.99,
    sale_starts_at: '',
    sale_ends_at: '',
    out_of_stock: false,
  },
  {
    name: 'Classic Leather Loafers',
    description: 'Hand-stitched tan leather loafers',
    price: 120,
    category: 'Shoes',
    gender: 'unisex',
    styles: 'Classic, Smart casual',
    sizes: 'EU 39, EU 40, EU 40.5, EU 41',
    image_url: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?w=800',
    sale_price: '',
    sale_starts_at: '',
    sale_ends_at: '',
    out_of_stock: false,
  },
];

function normalizeKey(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function pickField(record: Record<string, unknown>, aliases: string[]): string {
  for (const alias of aliases) {
    const val = record[alias];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseNumberField(raw: string): { value: number | null; invalid: boolean } {
  if (!raw) return { value: null, invalid: false };
  const cleaned = raw.replace(/[$,\s]/g, '');
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return { value: null, invalid: true };
  return { value: Math.round(parsed * 100) / 100, invalid: false };
}

function parseBoolField(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === 'true' || v === 'yes' || v === '1' || v === 'out' || v === 'out_of_stock';
}

function parseDateField(raw: string): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function parseSheetRow(rawRow: Record<string, unknown>, rowNumber: number): ParsedRow {
  const normalized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawRow)) {
    normalized[normalizeKey(k)] = v;
  }

  const name = pickField(normalized, ['name', 'product_name', 'title', 'product']);
  const description = pickField(normalized, ['description', 'desc', 'details']) || null;
  const category = pickField(normalized, ['category', 'type', 'department']) || null;
  const genderParsed = parseGender(pickField(normalized, ['gender']));
  const stylesParsed = parseStylesColumn(pickField(normalized, ['styles', 'style', 'style_tags']));
  const sizesParsed = parseSizesColumn(pickField(normalized, ['sizes', 'size']), category);
  const imageUrl =
    pickField(normalized, ['image_url', 'image', 'photo', 'photo_url', 'img', 'picture']) ||
    null;
  const priceParsed = parseNumberField(pickField(normalized, ['price', 'regular_price', 'amount']));
  const saleParsed = parseNumberField(pickField(normalized, ['sale_price', 'discount_price']));
  const saleStartsAt = parseDateField(pickField(normalized, ['sale_starts_at', 'sale_start']));
  const saleEndsAt = parseDateField(pickField(normalized, ['sale_ends_at', 'sale_end']));
  const outOfStockRaw = pickField(normalized, ['out_of_stock', 'outofstock', 'sold_out']);
  const inStockRaw = pickField(normalized, ['in_stock', 'instock', 'available']);
  const outOfStock = outOfStockRaw
    ? parseBoolField(outOfStockRaw)
    : inStockRaw
      ? !parseBoolField(inStockRaw)
      : false;

  let error: string | null = null;
  if (!name) {
    error = 'Missing product name';
  } else if (priceParsed.invalid) {
    error = 'Invalid price';
  } else if (saleParsed.invalid) {
    error = 'Invalid sale price';
  } else if (
    saleParsed.value != null &&
    (priceParsed.value == null || saleParsed.value >= priceParsed.value)
  ) {
    error = 'Sale price must be less than regular price';
  } else if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
    error = 'Image URL must start with http:// or https://';
  } else if (genderParsed.invalid) {
    error = 'Invalid gender (use women, men, or unisex)';
  } else if (stylesParsed.invalid.length > 0) {
    error = `Unknown style: ${stylesParsed.invalid.join(', ')}`;
  } else if (sizesParsed.invalid.length > 0) {
    error = isShoesCategory(category)
      ? `Invalid shoe size: ${sizesParsed.invalid.join(', ')} (use EU 35–46)`
      : `Invalid size: ${sizesParsed.invalid.join(', ')} (use XS–XL)`;
  }

  return {
    rowNumber,
    name,
    description,
    price: priceParsed.value,
    category,
    gender: genderParsed.value,
    styleTags: stylesParsed.tags,
    sizes: sizesParsed.sizes,
    imageUrl,
    salePrice: saleParsed.value,
    saleStartsAt,
    saleEndsAt,
    outOfStock,
    error,
  };
}

export default function BrandImportProductsScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const validRows = useMemo(() => rows.filter((r) => !r.error), [rows]);
  const invalidCount = rows.length - validRows.length;

  const handleDownloadTemplate = () => {
    const sheet = XLSX.utils.json_to_sheet(TEMPLATE_ROWS);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, 'Products');
    XLSX.writeFile(workbook, 'closette-products-template.xlsx');
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setImportSuccess(null);
    setFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseError('The uploaded workbook has no sheets.');
        setRows([]);
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (rawRows.length === 0) {
        setParseError('No product rows found in the first sheet.');
        setRows([]);
        return;
      }
      const parsed = rawRows.map((row, idx) => parseSheetRow(row, idx + 2));
      setRows(parsed);
    } catch (err) {
      setParseError(authErrorMessage(err));
      setRows([]);
    } finally {
      event.target.value = '';
    }
  };

  const handleRemoveRow = (rowNumber: number) => {
    setRows((prev) => prev.filter((r) => r.rowNumber !== rowNumber));
  };

  const handleImport = async () => {
    if (!brandId || validRows.length === 0) return;
    setImporting(true);
    setParseError(null);
    setImportSuccess(null);
    try {
      const payload: BulkProductInput[] = validRows.map((r) => ({
        name: r.name,
        description: r.description,
        price: r.price,
        category: r.category,
        gender: r.gender,
        styleTags: r.styleTags,
        sizes: r.sizes,
        imageUrl: r.imageUrl,
        salePrice: r.salePrice,
        saleStartsAt: r.saleStartsAt,
        saleEndsAt: r.saleEndsAt,
        outOfStock: r.outOfStock,
      }));
      const brand = await fetchBrand(brandId);
      const created = await bulkCreateProducts(brandId, brand?.name ?? '', payload);
      setImportSuccess(
        `Successfully imported ${created.length} ${created.length === 1 ? 'product' : 'products'} into your catalog. Each photo is checked before the product goes on the app.`,
      );
      setRows([]);
      setFileName(null);
    } catch (err) {
      setParseError(authErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const columns: TableColumn<ParsedRow>[] = [
    {
      key: 'product',
      title: 'Product',
      flex: 1.6,
      render: (row) => (
        <TwoLines
          title={row.name || 'No name'}
          detail={[`Row ${row.rowNumber}`, row.category ?? 'No category', row.gender, row.description]
            .filter(Boolean)
            .join(', ')}
          imageUrl={row.imageUrl}
        />
      ),
    },
    {
      key: 'price',
      title: 'Price',
      width: 110,
      render: (row) => (
        <View>
          <Text style={portalText.body}>{row.price != null ? formatPrice(row.price) : 'No price'}</Text>
          {row.salePrice != null ? <Text style={portalText.muted}>Sale {formatPrice(row.salePrice)}</Text> : null}
        </View>
      ),
    },
    {
      key: 'sizes',
      title: 'Sizes and styles',
      render: (row) => (
        <View>
          <Text style={portalText.body}>
            {row.sizes.map((size) => formatSizeLabel(size, row.category)).join(', ') || 'No sizes'}
          </Text>
          {row.styleTags.length ? <Text style={portalText.muted}>{row.styleTags.join(', ')}</Text> : null}
        </View>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      width: 230,
      render: (row) => (
        <Line style={styles.pills}>
          <Pill label={row.error ?? 'Ready'} tone={row.error ? 'rust' : 'olive'} />
          {row.outOfStock ? <Pill label="Out of stock" tone="grey" /> : null}
        </Line>
      ),
    },
    {
      key: 'remove',
      width: 70,
      render: (row) => (
        <TextAction label="Remove" tone="danger" onPress={() => handleRemoveRow(row.rowNumber)} />
      ),
    },
  ];

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <PortalPage
      title="Import Excel sheet"
      subtitle="Add many products at once, with photos, prices, sizes and sales."
      back={{ label: 'My catalog', onPress: () => goBackOr(router, '/brand/catalog') }}
      actions={
        <>
          <ClosetButton
            label="Download template"
            kind="quiet"
            compact
            icon={PortalIcons.download}
            onPress={handleDownloadTemplate}
          />
          {rows.length > 0 ? (
            <ClosetButton
              label={`Import ${validRows.length} ${validRows.length === 1 ? 'product' : 'products'}`}
              kind="navy"
              compact
              busy={importing}
              disabled={validRows.length === 0}
              onPress={() => void handleImport()}
            />
          ) : null}
        </>
      }>
      <PortalCard style={styles.drop}>
        <View style={styles.dropLine}>
          <SymbolView name={PortalIcons.file} size={36} tintColor={Closet.brassInk} />
          <View>
            <Text style={portalText.strong}>{fileName ?? 'Choose your spreadsheet'}</Text>
            <Text style={portalText.muted}>
              {rows.length > 0
                ? `${rows.length} rows read, ${validRows.length} ready to import${invalidCount > 0 ? `, ${invalidCount} to fix` : ''}`
                : 'An .xlsx, .xls or .csv file'}
            </Text>
          </View>
          <ClosetButton
            label={fileName ? 'Choose another file' : 'Choose file'}
            kind={fileName ? 'quiet' : 'navy'}
            compact
            onPress={() => fileInputRef.current?.click()}
          />
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Spreadsheet"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => void handleFileChange(e)}
            style={{ display: 'none' }}
          />
        </View>
        <Text style={[portalText.muted, styles.columns]}>
          Columns are matched by name: name, description, price, category, gender, styles, sizes, image_url, sale_price,
          sale_starts_at, sale_ends_at, out_of_stock.
        </Text>
      </PortalCard>

      {parseError ? <Text style={portalText.error}>{parseError}</Text> : null}
      {importSuccess ? (
        <Notice
          title={importSuccess}
          icon={Icons.check}
          action="View my catalog"
          onAction={() => router.replace('/brand/catalog')}
        />
      ) : null}

      {rows.length > 0 ? (
        <PortalCard title="Check each product before importing">
          <DataTable columns={columns} rows={rows} keyOf={(row) => String(row.rowNumber)} />
        </PortalCard>
      ) : null}
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  drop: { borderColor: Closet.brass, paddingVertical: 34 },
  dropLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 18 },
  columns: { textAlign: 'center' },
  pills: { gap: 6 },
});
