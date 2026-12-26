import { downloadCsv } from '@/modules/admin/products/utils/products';
import type { AuditEvent } from '@/shared/audit/log';
import { cells, columns } from './csv';

const escape = (v: string) => v.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
/** Spreadsheet programs run cells that start like a formula, so those get an apostrophe. */
export const safeCell = (v: string) => escape(/^[=+\-@\t\r]/.test(v) ? "'" + v : v);
const table = (events: AuditEvent[]) =>
  `<table border="1" cellspacing="0" cellpadding="4"><tr>${columns.map((c) => `<th>${c}</th>`).join('')}</tr>${events.map((e) => `<tr>${cells(e).map((v) => `<td>${safeCell(v)}</td>`).join('')}</tr>`).join('')}</table>`;

export function downloadBlob(name: string, content: string, type: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function writeExport(format: string, name: string, events: AuditEvent[]) {
  if (format === 'CSV') return downloadCsv(name + '.csv', columns, events.map(cells));
  const html = `<!doctype html><meta charset="utf-8"><title>${escape(name)}</title>`;
  if (format === 'Excel') return downloadBlob(name + '.xls', html + table(events), 'application/vnd.ms-excel');
  // PDF goes through the browser print dialog: "Save as PDF".
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.srcdoc = `${html}<style>body{font:10px sans-serif}table{border-collapse:collapse;width:100%}@page{size:landscape}</style><h1>${escape(name)}</h1>${table(events)}`;
  frame.onload = () => {
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.append(frame);
}
