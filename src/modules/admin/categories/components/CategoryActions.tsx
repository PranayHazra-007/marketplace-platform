import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Eye, MoreHorizontal, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { MenuContent, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { categoriesPath, maxCategoryDepth } from '../constants';
import { useCategoryAction } from '../hooks/use-categories';
import type { Category, CategoryAction } from '../types';

export function CategoryActions({
  item,
  onAction,
}: {
  item: Category;
  onAction: (action: CategoryAction, trigger: HTMLElement | null) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const path = categoriesPath + '/' + item.id;
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button ref={trigger} size="icon" variant="ghost" aria-label={'Actions for ' + item.name}>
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
            <Pencil /> Edit category
          </Link>
        </MenuItem>
        {item.depth < maxCategoryDepth && (
          <MenuItem asChild>
            <Link to={categoriesPath + '/create?parent=' + item.id}>
              <Plus /> Add subcategory
            </Link>
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem permission="catalog.categories.update"
          onSelect={() => onAction(item.active ? 'deactivate' : 'activate', trigger.current)}
        >
          <Power /> {item.active ? 'Deactivate' : 'Activate'}
        </MenuItem>
        <MenuItem permission="catalog.categories.delete" className="logout-item" onSelect={() => onAction('delete', trigger.current)}>
          <Trash2 /> Delete category
        </MenuItem>
      </MenuContent>
    </Dropdown.Root>
  );
}

export type PendingCategoryAction = {
  action: CategoryAction;
  ids: string[];
  label: string;
  trigger: HTMLElement | null;
};

const labels = { delete: 'Delete', activate: 'Activate', deactivate: 'Deactivate' };

export function CategoryActionDialog({
  pending,
  onClose,
  onSuccess,
}: {
  pending: PendingCategoryAction | null;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const mutation = useCategoryAction();
  const action = pending?.action ?? 'delete';
  const lastTrigger = useRef<HTMLElement | null>(null);
  const description =
    action === 'delete'
      ? 'This permanently removes selected categories. Categories with children or products will block the entire deletion.'
      : action === 'deactivate'
        ? 'Inactive categories and their descendants are hidden from storefront visibility.'
        : 'An active category is visible only when its ancestors are active.';
  return (
    <DialogPanel
      open={Boolean(pending)}
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) {
          mutation.reset();
          onClose();
        }
      }}
      title={labels[action] + ' ' + (pending?.label ?? 'categories') + '?'}
      description={description}
      onOpenAutoFocus={() => {
        lastTrigger.current = pending?.trigger ?? null;
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        lastTrigger.current?.focus();
      }}
    >
      {mutation.error && (
        <p className="form-error category-dialog-error" role="alert">
          {mutation.error.message}
        </p>
      )}
      <div className="dialog-actions">
        <Button
          variant="outline"
          disabled={mutation.isPending}
          onClick={() => {
            mutation.reset();
            onClose();
          }}
        >
          Cancel
        </Button>
        <Button
          variant={action === 'delete' ? 'destructive' : 'default'}
          disabled={mutation.isPending}
          onClick={() => {
            if (!pending) return;
            mutation.mutate(pending, {
              onSuccess: () => {
                mutation.reset();
                onSuccess?.();
                onClose();
              },
            });
          }}
        >
          {mutation.isPending ? 'Saving…' : labels[action]}
        </Button>
      </div>
    </DialogPanel>
  );
}
