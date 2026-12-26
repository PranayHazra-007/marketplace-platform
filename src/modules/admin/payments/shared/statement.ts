import { statementSchema, type StatementRecord } from './domain';

export function cells(line: string) {
  const out = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') out[out.length - 1] += line[++i];
      else quoted = !quoted;
    } else if (c === ',' && !quoted) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((c) => c.trim());
}
/** Reads reference, amount, fee, currency and status columns. Amounts are in INR. */
export function parseStatement(text: string): StatementRecord[] {
  const [head, ...lines] = text
    .replace(/^\ufeff/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim());
  const columns = cells(head ?? '').map((c) => c.toLowerCase());
  if (!columns.includes('reference') || !columns.includes('amount'))
    throw Error('The CSV needs reference and amount columns.');
  if (!lines.length) throw Error('The CSV has no statement records.');
  const minor = (value: string, line: number, name: string) => {
    if (!/^\d+(\.\d{1,2})?$/.test(value))
      throw Error(
        'Line ' + line + ': ' + name + ' must be a positive number with up to two decimals.',
      );
    return Math.round(Number(value) * 100);
  };
  const rows = lines.map((text, i) => {
    const row = cells(text);
    const get = (name: string) => row[columns.indexOf(name)] ?? '';
    return {
      reference: get('reference'),
      amount: minor(get('amount'), i + 2, 'amount'),
      fee: minor(get('fee') || '0', i + 2, 'fee'),
      currency: get('currency') || 'INR',
      status: get('status') || 'Successful',
    };
  });
  const parsed = statementSchema.safeParse(rows);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw Error(
    (typeof issue.path[0] === 'number'
      ? 'Line ' + (issue.path[0] + 2) + ': ' + String(issue.path[1]) + ' '
      : '') + issue.message,
  );
}
