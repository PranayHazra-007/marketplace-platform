export type DocumentContent = {
  title: string;
  sections: {
    code: string;
    facts: [name: string, value: string][];
    table?: { head: string[]; rows: string[][] };
  }[];
};
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
/** Looks like a barcode but encodes nothing that a scanner can read. */
function barcode(value: string) {
  let x = 0;
  const bars = [...value].flatMap((c) =>
    [6, 4, 2, 0].map((shift) => {
      const width = 1 + ((c.charCodeAt(0) >> shift) & 3);
      const bar = `<rect x="${x}" width="${width}" height="46"/>`;
      x += width + 2;
      return bar;
    }),
  );
  return `<svg viewBox="0 0 ${x} 46" height="46" role="img" aria-label="Mock barcode">${bars.join('')}</svg>`;
}
export function buildDocument({ title, sections }: DocumentContent) {
  const body = sections
    .map(
      ({ code, facts, table }) => `<section><h1>${escape(title)}</h1>
<p class="note">DEMONSTRATION ONLY. Not a carrier document, invoice or tax record.</p>
${barcode(code)}<p class="code">${escape(code)}</p>
<dl>${facts.map(([k, v]) => `<dt>${escape(k)}</dt><dd>${escape(v)}</dd>`).join('')}</dl>
${
  table
    ? `<table><thead><tr>${table.head.map((h) => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${table.rows
        .map((r) => `<tr>${r.map((c) => `<td>${escape(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`
    : ''
}</section>`,
    )
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
body{font:14px system-ui,sans-serif;color:#111;background:#fff;margin:16px}
section{border:2px solid #111;padding:16px;margin:0 auto 16px;max-width:640px;break-after:page}
h1{font-size:20px;margin:0}.note{font-weight:700;color:#a11}.code{font:600 15px monospace;margin:4px 0 12px}
svg{max-width:100%}dl{display:grid;grid-template-columns:130px 1fr;gap:6px;margin:0}dt{color:#555}dd{margin:0;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #999;padding:6px;text-align:left}
</style></head><body>${body}</body></html>`;
}
