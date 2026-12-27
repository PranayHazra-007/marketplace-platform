import { Fragment, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Link } from 'react-router-dom';
import { ChevronRight, Layers3, Minus, Plus, X } from 'lucide-react';
import type { Config } from '../types';
export function Container({ children }: { children: ReactNode }) {
  return <div className="sf-wrap">{children}</div>;
}
export function Logo({ config }: { config: Config }) {
  return (
    <Link to="/" className="sf-logo">
      {config.logo ? <img alt="" src={config.logo} /> : <Layers3 aria-hidden />}
      {config.name}
    </Link>
  );
}
export function Breadcrumbs({
  title,
  parents = [],
}: {
  title: string;
  parents?: { name: string; to: string }[];
}) {
  return (
    <nav aria-label="Breadcrumb" className="sf-flex">
      <Link to="/">Home</Link>
      <ChevronRight size={15} />
      {parents.map((c) => (
        <Fragment key={c.to}>
          <Link to={c.to}>{c.name}</Link>
          <ChevronRight size={15} />
        </Fragment>
      ))}
      <span aria-current="page">{title}</span>
    </nav>
  );
}
export function PageHeader({ title }: { title: string }) {
  return (
    <div className="sf-heading">
      <Breadcrumbs title={title} />
      <h1>{title}</h1>
    </div>
  );
}
export function SectionHeading({ title, to }: { title: string; to?: string }) {
  return (
    <div className="sf-row">
      <h2>{title}</h2>
      {to && (
        <Link className="sf-flex" to={to}>
          View all <ChevronRight size={16} />
        </Link>
      )}
    </div>
  );
}
type OverlayProps = {
  title: string;
  open: boolean;
  set: (v: boolean) => void;
  children: ReactNode;
  trigger?: ReactNode;
  center?: boolean;
};
export function ResponsiveDrawer({ title, open, set, trigger, children, center }: OverlayProps) {
  return (
    <Dialog.Root open={open} onOpenChange={set}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="sf-overlay" />
        <Dialog.Content
          className={'sf sf-dialog ' + (center ? 'sf-center' : '')}
          aria-describedby={undefined}
        >
          <div className="sf-row">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function ConfirmationDialog({
  onConfirm,
  ...props
}: OverlayProps & { onConfirm: () => void }) {
  return (
    <ResponsiveDrawer {...props} center>
      {props.children}
      <div className="sf-flex">
        <Dialog.Close>Cancel</Dialog.Close>
        <Dialog.Close className="sf-button" onClick={onConfirm}>
          Confirm
        </Dialog.Close>
      </div>
    </ResponsiveDrawer>
  );
}
export function QuantitySelector({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="sf-flex">
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={value <= 1}
        onClick={() => onChange(Number.isFinite(value) ? Math.max(1, value - 1) : 1)}
      >
        <Minus />
      </button>
      <input
        type="number"
        min={1}
        max={max}
        step={1}
        aria-label="Quantity"
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={value >= max}
        onClick={() => onChange(Number.isFinite(value) ? Math.min(max, value + 1) : 1)}
      >
        <Plus />
      </button>
    </div>
  );
}
