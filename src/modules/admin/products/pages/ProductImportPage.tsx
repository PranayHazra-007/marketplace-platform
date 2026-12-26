import { Download, FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { productService } from '../services/products';
import { blankProduct, downloadCsv } from '../utils/products';
import type { ProductInput } from '../types';
import '../products.css';
type Row = Record<string, string>;
const columns = [
  'name',
  'slug',
  'code',
  'categoryId',
  'brandId',
  'sellerId',
  'type',
  'shortDescription',
  'description',
  'sku',
  'barcode',
  'mrpINR',
  'sellingINR',
  'openingStock',
  'variantAttributes',
];
function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const headers = (rows.shift() ?? []).map((header, index) =>
    (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim(),
  );
  const unknown = headers.filter((header) => !columns.includes(header));
  if (unknown.length) throw new Error('Unsupported CSV columns: ' + unknown.join(', '));
  const missing = columns.filter((header) => !headers.includes(header));
  if (missing.length) throw new Error('Missing required template columns: ' + missing.join(', '));
  return rows
    .filter((values) => values.some(Boolean))
    .map((values) =>
      Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])),
    );
}
export default function ProductImportPage() {
  const file = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [errors, setErrors] = useState<{ row: number; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [validationReady, setValidationReady] = useState(false);
  function template() {
    const row = [
      'Classic Cotton Tee',
      'classic-cotton-tee',
      'CT-CSV-01',
      'cat-fashion',
      'thread-tandem',
      'seller-urban-thread',
      'variable',
      'Soft cotton everyday T-shirt',
      'A versatile cotton T-shirt.',
      'CT-CSV-01-BLK-M',
      '',
      '1999',
      '1499',
      '0',
      '{"color":"color-v1","size":"size-v3"}',
    ];
    downloadCsv('product-import-template.csv', columns, [row]);
  }
  async function load(fileToRead?: File) {
    if (!fileToRead) return;
    if (!fileToRead.name.toLowerCase().endsWith('.csv')) {
      toast.error('Choose a CSV file.');
      return;
    }
    try {
      setRows(parseCsv(await fileToRead.text()));
      setErrors([]);
      setResult('');
      setValidationReady(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'CSV could not be parsed.');
    }
  }
  async function importRows() {
    setBusy(true);
    try {
      const groups = new Map<string, { first: Row; rows: { row: Row; line: number }[] }>();
      rows.forEach((row, index) => {
        const key = row.code.trim().toLowerCase();
        if (!key) throw new Error('Row ' + (index + 2) + ': Product code is required.');
        const group = groups.get(key) ?? { first: row, rows: [] };
        group.rows.push({ row, line: index + 2 });
        groups.set(key, group);
      });
      const payloads: ProductInput[] = [];
      for (const { first, rows: skuRows } of groups.values()) {
        const base = blankProduct();
        base.name = first.name;
        base.slug = first.slug;
        base.code = first.code;
        base.categoryId = first.categoryId;
        base.brandId = first.brandId || null;
        base.sellerId = first.sellerId || null;
        base.type = first.type === 'variable' ? 'variable' : 'simple';
        base.shortDescription = first.shortDescription;
        base.description = first.description;
        base.metaTitle = first.name;
        base.seoSlug = first.slug;
        base.skus = skuRows.map(({ row }) => {
          let combination: Record<string, string> = {};
          if (row.variantAttributes.trim()) {
            try {
              combination = JSON.parse(row.variantAttributes) as Record<string, string>;
            } catch {
              throw new Error(
                'Variant attributes must be a JSON object of attribute ID to value ID.',
              );
            }
          }
          return {
            ...base.skus[0],
            code: row.sku,
            barcode: row.barcode,
            combination,
            mrpMinor: Math.round(Number(row.mrpINR) * 100),
            sellingMinor: Math.round(Number(row.sellingINR) * 100),
            openingStock: Number(row.openingStock),
          };
        });
        if (base.type === 'variable') {
          const union = new Set(
            skuRows.flatMap(({ row }) =>
              Object.keys(JSON.parse(row.variantAttributes || '{}') as object),
            ),
          );
          base.variantAttributeIds = [...union];
          if (!base.variantAttributeIds.length)
            throw new Error('Variable products require variantAttributes JSON on each SKU row.');
        }
        if (base.type === 'simple' && skuRows.length !== 1)
          throw new Error('Simple products must have one SKU row per product code.');
        payloads.push(base);
      }
      const validation = await productService.validateImport(payloads);
      setErrors(validation.errors);
      if (validation.errors.length) {
        setValidationReady(false);
        toast.error('Fix the reported product groups before importing.');
        return;
      }
      if (!validationReady) {
        setValidationReady(true);
        toast.success('Validation passed. Review the preview, then confirm the import.');
        return;
      }
      const imported = await productService.import(payloads);
      setErrors(imported.errors.map((error) => ({ row: error.row, message: error.message })));
      setResult(
        imported.created +
          ' products imported; ' +
          imported.errors.length +
          ' products need attention.',
      );
      setValidationReady(false);
      toast.success(imported.created + ' products imported');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="product-page">
      <PageHeader
        title="Bulk import & export"
        description="Validate documented simple and variable product rows against the existing catalog before import."
      >
        <Button variant="outline" onClick={template}>
          <Download /> Download CSV template
        </Button>
        <Button variant="outline" asChild>
          <Link to="/admin/products">Back to products</Link>
        </Button>
      </PageHeader>
      <section className="surface product-form product-form-section">
        <h2>Import products</h2>
        <p>
          Use existing category, brand, seller, attribute, and value IDs. For variable products, use
          one row per SKU and put its attribute ID to value ID mapping in variantAttributes JSON.
          All rows for a product share the same product code.
        </p>
        <button type="button" className="product-upload" onClick={() => file.current?.click()}>
          <FileUp /> {rows.length ? rows.length + ' SKU rows ready' : 'Choose product CSV'}
          <input
            ref={file}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(event) => void load(event.target.files?.[0])}
          />
        </button>
        {rows.length > 0 && (
          <>
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    {columns.map((column) => (
                      <th key={column}>{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 20).map((row, index) => (
                    <tr key={index}>
                      {columns.map((column) => (
                        <td key={column}>{row[column]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button permission="catalog.products.create" disabled={busy} onClick={() => void importRows()}>
              {busy
                ? 'Validating…'
                : validationReady
                  ? 'Confirm import ' + rows.length + ' rows'
                  : 'Validate ' + rows.length + ' rows'}
            </Button>
          </>
        )}
        {result && <p role="status">{result}</p>}
        {errors.length > 0 && (
          <div role="alert">
            <h3>Product row errors</h3>
            {errors.map((error) => (
              <p key={error.row}>
                Product group {error.row}: {error.message}
              </p>
            ))}
          </div>
        )}
      </section>
      <section className="surface product-form-section">
        <h2>Export products</h2>
        <p>
          Export the current filtered result set, including every related SKU and stock summary. CSV
          cells are protected against spreadsheet formula injection.
        </p>
        <Button variant="outline" asChild>
          <Link to="/admin/products">Open products and export</Link>
        </Button>
      </section>
    </div>
  );
}
