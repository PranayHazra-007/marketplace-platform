import type { Cell } from '../../types';
import type { ExportDocument } from './document';

/** A text cell that starts with one of these is read as a formula by a spreadsheet. A leading apostrophe makes it text. */
export const safeText = (v: string) => (/^[=+\-@\t\r]/.test(v) ? "'" + v : v);
const cell = (v: Cell) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  const t = safeText(v);
  return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
export const csvLine = (cells: Cell[]) => cells.map(cell).join(',');
export function toCsv(doc: ExportDocument): Blob {
  const lines: string[] = [csvLine([doc.title]), ...doc.meta.map((m) => csvLine([m])), ''];
  for (const s of doc.sections) {
    lines.push(csvLine([s.title]), csvLine(s.header), ...s.rows.map(csvLine));
    if (s.note) lines.push(csvLine(['Note: ' + s.note]));
    lines.push('');
  }
  if (doc.notes.length) lines.push(csvLine(['Notes']), ...doc.notes.map((n) => csvLine([n])));
  // The byte order mark lets Excel read the rupee sign and other characters correctly.
  return new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
