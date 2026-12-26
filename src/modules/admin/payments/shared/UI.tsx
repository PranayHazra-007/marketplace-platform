import { Banknote, CreditCard, Landmark, Smartphone, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Panel } from '../../customers/shared/UI';
import type { Cell } from '../../customers/shared/contracts';
import { root } from './domain';

export function Go({
  to,
  children,
  variant = 'outline',
}: {
  to: string;
  children: ReactNode;
  variant?: 'outline' | 'default';
}) {
  return (
    <Button variant={variant} asChild>
      <Link to={to.startsWith('/') ? to : root + to}>{children}</Link>
    </Button>
  );
}
const icons = { Phone: Smartphone, Card: CreditCard, Bank: Landmark, Cash: Banknote, Wallet };
const iconOf: Record<string, keyof typeof icons> = {
  UPI: 'Phone',
  'Credit Card': 'Card',
  'Debit Card': 'Card',
  'Net Banking': 'Bank',
  'Cash on Delivery': 'Cash',
  Wallet: 'Wallet',
};
export function MethodLabel({ name, icon }: { name: string; icon?: keyof typeof icons }) {
  const Icon = icons[icon ?? iconOf[name] ?? 'Card'];
  return (
    <strong className="cu-cell">
      <Icon size={18} aria-hidden="true" />
      {name}
    </strong>
  );
}
export function Records({
  columns,
  rows,
  empty = 'Nothing recorded.',
}: {
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty?: string;
}) {
  if (!rows.length) return <p>{empty}</p>;
  return (
    <div className="cu-scroll" tabIndex={0} role="region" aria-label={columns[0] + ' table'}>
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {r.cells.map((cell, i) => (
                <td key={columns[i]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Breakdown({
  title,
  data,
  note,
}: {
  title: string;
  data: Record<string, Cell>;
  note?: string;
}) {
  return (
    <Panel title={title}>
      <dl className="grid gap-2">
        {Object.entries(data).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b pb-2">
            <dt>{k}</dt>
            <dd className="text-right font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {note && <p>{note}</p>}
    </Panel>
  );
}
