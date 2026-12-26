import { extensions, type ExportFormat } from '../../constants';
import type { ReportResult } from '../../types';
import { toChartImage } from './chart-image';
import { toCsv } from './csv';
import { toDocument } from './document';
import { toPdf } from './pdf';
import { toXlsx } from './xlsx';

export const fileNameFor = (
  title: string,
  format: ExportFormat,
  range: { from: string; to: string },
) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) +
  '_' +
  range.from +
  '_to_' +
  range.to +
  '.' +
  extensions[format];

/** A file for the report in the chosen format. Throws a readable error when the file cannot be made. */
export async function buildFile(
  result: ReportResult,
  format: ExportFormat,
  generatedBy: string,
): Promise<Blob> {
  if (format === 'Chart image') return toChartImage(result);
  const doc = toDocument(result, generatedBy);
  if (format === 'CSV') return toCsv(doc);
  if (format === 'Excel') return toXlsx(doc);
  return toPdf(doc);
}
export { toDocument };
