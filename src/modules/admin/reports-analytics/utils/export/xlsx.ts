import type { Cell } from '../../types';
import { safeText } from './csv';
import type { ExportDocument } from './document';
import { zip } from './zip';

const esc = (s: string) =>
  s
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    .split('')
    .filter((c) => {
      const n = c.charCodeAt(0);
      return n >= 32 || n === 9 || n === 10 || n === 13;
    })
    .join('');
const col = (i: number) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const cell = (v: Cell, r: number, c: number, style = 0) => {
  const ref = col(c) + (r + 1);
  const s = style ? ' s="' + style + '"' : '';
  if (v === null || v === undefined || v === '') return '<c r="' + ref + '"' + s + '/>';
  if (typeof v === 'number')
    return Number.isFinite(v)
      ? '<c r="' + ref + '"' + s + '><v>' + v + '</v></c>'
      : '<c r="' + ref + '"' + s + '/>';
  return (
    '<c r="' +
    ref +
    '" t="inlineStr"' +
    s +
    '><is><t xml:space="preserve">' +
    esc(safeText(v)) +
    '</t></is></c>'
  );
};
const sheetXml = (rows: { cells: Cell[]; style?: number }[], widths: number[]) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>' +
  widths
    .map(
      (w, i) =>
        '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>',
    )
    .join('') +
  '</cols><sheetData>' +
  rows
    .map(
      (r, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        r.cells.map((v, c) => cell(v, i, c, r.style)).join('') +
        '</row>',
    )
    .join('') +
  '</sheetData></worksheet>';
const styles =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>';
const sheetName = (t: string, used: Set<string>) => {
  const base =
    t
      .replace(/[[\]:*?/\\]/g, ' ')
      .trim()
      .slice(0, 28) || 'Sheet';
  let n = base;
  for (let i = 2; used.has(n.toLowerCase()); i++) n = base.slice(0, 26) + ' ' + i;
  used.add(n.toLowerCase());
  return n;
};
/** A real .xlsx workbook: a sheet for the summary and one for each table. Numbers stay numbers. */
export function toXlsx(doc: ExportDocument): Blob {
  const used = new Set<string>();
  const sheets: { name: string; xml: string }[] = [];
  const width = (rows: Cell[][]) =>
    (rows[0] ?? []).map((_, c) =>
      Math.min(60, Math.max(10, ...rows.map((r) => String(r[c] ?? '').length + 2))),
    );
  const info: Cell[][] = [
    [doc.title],
    ...doc.meta.map((m) => [m] as Cell[]),
    [],
    ...doc.notes.map((n) => ['Note: ' + n] as Cell[]),
  ];
  sheets.push({
    name: sheetName('About', used),
    xml: sheetXml(
      info.map((cells, i) => ({ cells, style: i === 0 ? 1 : 0 })),
      [100],
    ),
  });
  for (const s of doc.sections) {
    const body: Cell[][] = [s.header, ...s.rows];
    sheets.push({
      name: sheetName(s.title.replace(/^Chart data: /, 'Chart '), used),
      xml: sheetXml(
        [{ cells: s.header, style: 1 }, ...s.rows.map((cells) => ({ cells }))],
        width(body),
      ),
    });
  }
  const files = [
    {
      name: '[Content_Types].xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets
          .map(
            (_, i) =>
              '<Override PartName="/xl/worksheets/sheet' +
              (i + 1) +
              '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
          )
          .join('') +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        sheets
          .map(
            (s, i) =>
              '<sheet name="' +
              esc(s.name) +
              '" sheetId="' +
              (i + 1) +
              '" r:id="rId' +
              (i + 1) +
              '"/>',
          )
          .join('') +
        '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets
          .map(
            (_, i) =>
              '<Relationship Id="rId' +
              (i + 1) +
              '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' +
              (i + 1) +
              '.xml"/>',
          )
          .join('') +
        '<Relationship Id="rId' +
        (sheets.length + 1) +
        '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    },
    { name: 'xl/styles.xml', data: styles },
    ...sheets.map((s, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: s.xml })),
  ];
  return new Blob([zip(files) as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
