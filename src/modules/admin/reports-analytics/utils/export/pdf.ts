import type { ExportDocument } from './document';

// A4 landscape in points. Helvetica is a built-in PDF font, so no font file is embedded.
const W = 842;
const H = 595;
const M = 36;
const map: Record<string, string> = {
  '₹': 'Rs.',
  '−': '-',
  '–': '-',
  '—': '-',
  '÷': '/',
  '×': 'x',
  '≤': '<=',
  '≥': '>=',
  '…': '...',
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '•': '-',
};
/** Helvetica in a PDF reads Latin-1. Other characters are written in plain letters, because a missing glyph is worse than a changed one. */
const latin = (s: string) =>
  [...s].map((ch) => map[ch] ?? (ch.charCodeAt(0) < 256 ? ch : '?')).join('');
const pdfText = (s: string) =>
  latin(s)
    .replace(/[\\()]/g, (c) => '\\' + c)
    .replace(/[\r\n\t]/g, ' ');
const widthOf = (s: string, size: number) => latin(s).length * size * 0.5;
const fit = (s: string, max: number, size: number) => {
  let t = latin(s);
  if (widthOf(t, size) <= max) return t;
  const keep = Math.max(1, Math.floor(max / (size * 0.5)) - 3);
  t = t.slice(0, keep) + '...';
  return t;
};
export function toPdf(doc: ExportDocument): Blob {
  const pages: string[][] = [];
  let ops: string[] = [];
  let y = H - M;
  const newPage = () => {
    ops = [];
    pages.push(ops);
    y = H - M;
  };
  const text = (s: string, x: number, yy: number, size = 9, bold = false) =>
    ops.push(
      'BT /' +
        (bold ? 'F2' : 'F1') +
        ' ' +
        size +
        ' Tf ' +
        x.toFixed(1) +
        ' ' +
        yy.toFixed(1) +
        ' Td (' +
        pdfText(s) +
        ') Tj ET',
    );
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    ops.push('0.8 0.8 0.8 RG 0.5 w ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S');
  const need = (h: number) => {
    if (y - h < M + 14) newPage();
  };
  newPage();
  text(doc.title, M, y - 14, 16, true);
  y -= 30;
  for (const m of doc.meta) {
    need(12);
    text(fit(m, W - 2 * M, 8), M, y - 8, 8);
    y -= 11;
  }
  y -= 8;
  for (const s of doc.sections) {
    need(60);
    text(s.title, M, y - 11, 11, true);
    y -= 18;
    const n = s.header.length;
    const rows = [s.header, ...s.text];
    const raw = s.header.map((_, c) => Math.max(...rows.map((r) => latin(r[c] ?? '').length), 4));
    const budget = W - 2 * M;
    const total = raw.reduce((a, b) => a + Math.min(b, 40), 0);
    const widths = raw.map((w) => (Math.min(w, 40) / total) * budget);
    const head = () => {
      let x = M;
      s.header.forEach((h, c) => {
        text(fit(h, widths[c] - 4, 8), x + 2, y - 9, 8, true);
        x += widths[c];
      });
      line(M, y - 12, W - M, y - 12);
      y -= 15;
    };
    need(30);
    head();
    for (const r of s.text) {
      if (y - 13 < M + 14) {
        newPage();
        head();
      }
      let x = M;
      for (let c = 0; c < n; c++) {
        const numeric =
          /^[-+]?[₹\d.,%\s/A-Za-z]*$/.test(r[c] ?? '') && /\d/.test(r[c] ?? '') && c > 0;
        const t = fit(r[c] ?? '', widths[c] - 4, 8);
        text(t, numeric ? Math.max(x + 2, x + widths[c] - 4 - widthOf(t, 8)) : x + 2, y - 9, 8);
        x += widths[c];
      }
      y -= 13;
    }
    if (s.note) {
      for (const part of s.note.match(/.{1,170}(\s|$)/g) ?? []) {
        need(11);
        text(part.trim(), M, y - 8, 7.5);
        y -= 10;
      }
    }
    y -= 12;
  }
  if (doc.notes.length) {
    need(30);
    text('Notes', M, y - 11, 11, true);
    y -= 18;
    for (const n of doc.notes)
      for (const part of n.match(/.{1,170}(\s|$)/g) ?? []) {
        need(11);
        text(part.trim(), M, y - 8, 8);
        y -= 10;
      }
  }
  pages.forEach((p, i) =>
    p.push(
      'BT /F1 8 Tf ' +
        (W - M - 60) +
        ' ' +
        (M - 14) +
        ' Td (Page ' +
        (i + 1) +
        ' of ' +
        pages.length +
        ') Tj ET',
    ),
  );
  // Objects: 1 catalog, 2 page tree, 3 and 4 fonts, then a page and a content stream for each page.
  const objs: string[] = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] =
    '<< /Type /Pages /Kids [' +
    pages.map((_, i) => 5 + i * 2 + ' 0 R').join(' ') +
    '] /Count ' +
    pages.length +
    ' >>';
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((p, i) => {
    const content = p.join('\n');
    objs[5 + i * 2] =
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
      W +
      ' ' +
      H +
      '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' +
      (6 + i * 2) +
      ' 0 R >>';
    objs[6 + i * 2] = '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream';
  });
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += i + ' 0 obj\n' + objs[i] + '\nendobj\n';
  }
  const xref = out.length;
  out +=
    'xref\n0 ' +
    objs.length +
    '\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((o) => String(o).padStart(10, '0') + ' 00000 n \n')
      .join('') +
    'trailer\n<< /Size ' +
    objs.length +
    ' /Root 1 0 R >>\nstartxref\n' +
    xref +
    '\n%%EOF';
  // Every character is below 256, so a byte for each character is the file.
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
