import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as XLSX from 'xlsx';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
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
  affiliateUrl: string | null;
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
    affiliate_url: 'https://example.com/products/linen-summer-dress',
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
    affiliate_url: 'https://example.com/products/classic-loafers',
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
  const affiliateUrl =
    pickField(normalized, ['affiliate_url', 'buy_url', 'buy_link', 'url', 'link', 'product_url']) ||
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
    affiliateUrl,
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
        affiliateUrl: r.affiliateUrl,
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

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Import Excel sheet</Text>
            <Text style={styles.subtitle}>
              Bulk-add multiple products at once with image URLs, prices, categories, and sale details.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => goBackOr(router, '/brand/catalog')}
            style={styles.ghostButton}>
            <Text style={styles.ghostButtonText}>Back to catalog</Text>
          </Pressable>
        </View>

        <View style={styles.panel}>
          <Text style={styles.panelTitle}>1. Prepare or upload your spreadsheet</Text>
          <Text style={styles.panelBody}>
            Supported formats: .xlsx, .xls, or .csv. Columns auto-match: name, description, price,
            category, gender, styles, sizes, image_url, affiliate_url, sale_price, sale_starts_at,
            sale_ends_at, out_of_stock.
          </Text>
          <View style={styles.buttonRow}>
            <Pressable
              accessibilityRole="button"
              onPress={handleDownloadTemplate}
              style={styles.ghostButton}>
              <Text style={styles.ghostButtonText}>Download .xlsx template</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => fileInputRef.current?.click()}
              style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>
                {fileName ? `Replace file (${fileName})` : 'Choose Excel / CSV file'}
              </Text>
            </Pressable>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleFileChange(e)}
              style={{ display: 'none' }}
            />
          </View>
        </View>

        {parseError ? <Text style={styles.error}>{parseError}</Text> : null}

        {importSuccess ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{importSuccess}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/brand/catalog')}
              style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>View in My catalog</Text>
            </Pressable>
          </View>
        ) : null}

        {rows.length > 0 ? (
          <View style={styles.panel}>
            <View style={styles.previewHeader}>
              <View>
                <Text style={styles.panelTitle}>
                  2. Review auto-filled products ({validRows.length} ready
                  {invalidCount > 0 ? `, ${invalidCount} with issues` : ''})
                </Text>
                <Text style={styles.panelBody}>
                  Check each product photo and fields below before importing.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={importing || validRows.length === 0}
                onPress={() => void handleImport()}
                style={[
                  styles.primaryButton,
                  (importing || validRows.length === 0) && styles.disabled,
                ]}>
                {importing ? (
                  <ActivityIndicator color={Colors.light.onPrimary} size="small" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Import {validRows.length} {validRows.length === 1 ? 'product' : 'products'}
                  </Text>
                )}
              </Pressable>
            </View>

            <View style={styles.table}>
              {rows.map((row) => (
                <View
                  key={row.rowNumber}
                  style={[styles.rowCard, row.error ? styles.rowCardError : null]}>
                  {row.imageUrl ? (
                    <Image source={{ uri: row.imageUrl }} style={styles.thumb} />
                  ) : (
                    <View style={styles.thumbPlaceholder}>
                      <Text style={styles.thumbPlaceholderText}>No img</Text>
                    </View>
                  )}
                  <View style={styles.rowInfo}>
                    <View style={styles.rowTitleLine}>
                      <Text style={styles.rowName}>
                        Row {row.rowNumber}: {row.name || '(Missing name)'}
                      </Text>
                      {row.error ? (
                        <View style={styles.errorPill}>
                          <Text style={styles.errorPillText}>{row.error}</Text>
                        </View>
                      ) : (
                        <View style={styles.okPill}>
                          <Text style={styles.okPillText}>Ready</Text>
                        </View>
                      )}
                      {row.outOfStock ? (
                        <View style={styles.errorPill}>
                          <Text style={styles.errorPillText}>Out of stock</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.rowMeta}>
                      {row.category ?? 'Uncategorized'}
                      {row.gender ? ` · ${row.gender}` : ''}
                      {row.price != null ? ` · ${formatPrice(row.price)}` : ' · No price'}
                      {row.salePrice != null ? ` → Sale ${formatPrice(row.salePrice)}` : ''}
                    </Text>
                    {row.styleTags.length > 0 || row.sizes.length > 0 ? (
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        {[
                          row.styleTags.length ? `Styles: ${row.styleTags.join(', ')}` : null,
                          row.sizes.length
                            ? `Sizes: ${row.sizes.map((s) => formatSizeLabel(s, row.category)).join(', ')}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    ) : null}
                    {row.description ? (
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        {row.description}
                      </Text>
                    ) : null}
                    {row.affiliateUrl ? (
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        Buy link: {row.affiliateUrl}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleRemoveRow(row.rowNumber)}
                    style={styles.removeBtn}>
                    <Text style={styles.removeBtnText}>Remove</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 60, gap: 16 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: { fontFamily: Typeface.display, fontSize: 30, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
  panel: {
    padding: 20,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  panelTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  panelBody: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary, lineHeight: 19 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  primaryButton: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },
  primaryButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.onPrimary },
  ghostButton: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  ghostButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  disabled: { opacity: 0.5 },
  error: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  successBox: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#ECFDF3',
    borderWidth: 1,
    borderColor: '#ABEFC6',
    gap: 12,
    alignItems: 'flex-start',
  },
  successText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: '#067647' },
  previewHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  table: { gap: 10 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  rowCardError: { borderColor: '#F04438', backgroundColor: '#FEF3F2' },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: Colors.light.softBlue },
  thumbPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: Colors.light.softBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbPlaceholderText: { fontFamily: Typeface.body, fontSize: 11, color: Colors.light.textSecondary },
  rowInfo: { flex: 1, gap: 3, minWidth: 0 },
  rowTitleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  rowName: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  rowMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  okPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: '#ECFDF3' },
  okPillText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#067647' },
  errorPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: '#FEE4E2' },
  errorPillText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#B42318' },
  removeBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  removeBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#B42318' },
});
