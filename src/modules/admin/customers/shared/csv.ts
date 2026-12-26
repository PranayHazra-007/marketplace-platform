import type { Row, Cell } from './contracts';
export function encodeCsv(rows: Row[]) {
  if (!rows.length) return '';
  const escape = (v: Cell) => {
    const s = String(v ?? 'Unavailable');
    return '"' + (typeof v !== 'number' && /^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
  };
  const csv = [Object.keys(rows[0].values), ...rows.map((r) => Object.values(r.values))]
    .map((r) => r.map(escape).join(','))
    .join('\r\n');
  return csv;
}
