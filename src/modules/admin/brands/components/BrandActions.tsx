import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Eye, MoreHorizontal, Pencil, Power, Star, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { MenuContent, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { brandActionLabels, brandsPath } from '../constants';
import { useBrandAction } from '../hooks/use-brands';
import type { Brand, BrandAction, BrandActionRequest } from '../types';

export type PendingBrandAction = BrandActionRequest & {
  label: string;
  trigger: HTMLElement | null;
};

export function BrandActions({
  brand,
  onAction,
}: {
  brand: Brand;
  onAction: (action: BrandAction, trigger: HTMLElement | null) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const path = brandsPath + '/' + brand.id;
  const status = brand.active ? 'deactivate' : 'activate';
  const featured = brand.featured ? 'unfeature' : 'feature';
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button ref={trigger} variant="ghost" size="icon" aria-label={'Actions for ' + brand.name}>
          <MoreHorizontal />
        </Button>
      </Dropdown.Trigger>
      <MenuContent>
        <MenuItem asChild>
          <Link to={path}>
            <Eye /> View details
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to={path + '/edit'}>
            <Pencil /> Edit brand
          </Link>
        </MenuItem>
        <MenuSeparator />
        <MenuItem permission="catalog.brands.update" onSelect={() => onAction(status, trigger.current)}>
          <Power /> {brandActionLabels[status]}
        </MenuItem>
        <MenuItem permission="catalog.brands.update" onSelect={() => onAction(featured, trigger.current)}>
          <Star /> {brandActionLabels[featured]}
        </MenuItem>
        <MenuItem permission="catalog.brands.delete" className="logout-item" onSelect={() => onAction('delete', trigger.current)}>
          <Trash2 /> Delete brand
        </MenuItem>
      </MenuContent>
    </Dropdown.Root>
  );
}

const descriptions = {
  activate: 'Active brands can be assigned to new products.',
  deactivate:
    'Deactivation blocks new product assignments. Existing product and seller relationships stay linked.',
  feature: 'Featured placement is available while the brand is active.',
  unfeature: 'This removes the brand from featured storefront placement.',
  delete: 'Brands with existing products block the entire deletion.',
};

export function BrandActionDialog({
  pending,
  onClose,
  onSuccess,
}: {
  pending: PendingBrandAction | null;
  onClose: () => void;
  onSuccess?: (action: BrandAction) => void;
}) {
  const mutation = useBrandAction();
  const focus = useRef<HTMLElement | null>(null);
  const action = pending?.action ?? 'delete';

  function close() {
    mutation.reset();
    onClose();
  }

  return (
    <DialogPanel
      open={Boolean(pending)}
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) close();
      }}
      title={brandActionLabels[action] + ' · ' + (pending?.label ?? 'Brands')}
      description={descriptions[action]}
      onOpenAutoFocus={() => {
        focus.current = pending?.trigger ?? null;
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        focus.current?.focus();
      }}
    >
      {mutation.error && (
        <p className="form-error brand-dialog-error" role="alert">
          {mutation.error.message}
        </p>
      )}
      <div className="dialog-actions">
        <Button variant="outline" disabled={mutation.isPending} onClick={close}>
          Cancel
        </Button>
        <Button
          variant={action === 'delete' ? 'destructive' : 'default'}
          disabled={mutation.isPending}
          onClick={() => {
            if (!pending) return;
            mutation.mutate(pending, {
              onSuccess: () => {
                close();
                onSuccess?.(pending.action);
              },
            });
          }}
        >
          {mutation.isPending ? 'Saving…' : brandActionLabels[action]}
        </Button>
      </div>
    </DialogPanel>
  );
}
