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
import { fitLabel } from '@/features/closet/fit';
import { parseSheetRow, templateRows, type ParsedRow } from '@/features/brands/importRows';
import { formatSizeLabel } from '@/features/brands/productAttributes';
import { bulkCreateProducts, fetchBrand, type BulkProductInput } from '@/features/catalog/api';
import { formatPrice } from '@/features/catalog/types';
import { DataTable, Line, Notice, Pill, PortalCard, PortalIcons, PortalPage, portalText, TextAction, TwoLines, type TableColumn } from '@/features/portal/ui';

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
    const sheet = XLSX.utils.json_to_sheet(templateRows());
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
        fit: r.fit,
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
          {row.fit ? <Text style={portalText.muted}>{fitLabel(row.fit)} fit</Text> : null}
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
          Columns are matched by name: name, description, price, category, gender, styles, sizes, fit, image_url,
          sale_price, sale_starts_at, sale_ends_at, out_of_stock.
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
