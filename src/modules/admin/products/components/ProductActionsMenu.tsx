import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Archive, Copy, Eye, MoreHorizontal, Pencil, Star, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MenuContent, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { Button } from '@/components/ui/button';
import { productsPath } from '../constants';
import type { Product, ProductAction } from '../types';

type Props = {
  product: Product;
  onAction: (action: ProductAction) => void;
  onDuplicate: () => void;
};

export function ProductActionsMenu({ product, onAction, onDuplicate }: Props) {
  const canPublish = !product.sellerId || product.approval === 'approved';
  const reviewable = product.approval === 'pending-review' || product.approval === 'under-review';

  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={'Actions for ' + product.name}>
          <MoreHorizontal />
        </Button>
      </Dropdown.Trigger>
      <MenuContent align="end" className="product-action-menu">
        <MenuItem asChild>
          <Link to={productsPath + '/' + product.id}>
            <Eye /> View details
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to={productsPath + '/' + product.id + '/edit'}>
            <Pencil /> Edit product
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to={productsPath + '/' + product.id + '/preview'}>Preview product</Link>
        </MenuItem>
        <MenuItem permission="catalog.products.create" onSelect={onDuplicate}>
          <Copy /> Duplicate
        </MenuItem>
        <MenuSeparator />
        {product.publication === 'draft' && (
          <MenuItem permission="catalog.products.update" onSelect={() => onAction('submit')}>Submit for approval</MenuItem>
        )}
        {reviewable && (
          <>
            <MenuItem permission="catalog.products.approve" onSelect={() => onAction('approve')}>Approve</MenuItem>
            <MenuItem permission="catalog.products.reject" onSelect={() => onAction('reject')}>Reject</MenuItem>
          </>
        )}
        {product.publication === 'published' ? (
          <MenuItem permission="catalog.products.publish" onSelect={() => onAction('unpublish')}>Unpublish</MenuItem>
        ) : canPublish && product.publication !== 'archived' ? (
          <MenuItem permission="catalog.products.publish" onSelect={() => onAction('publish')}>Publish</MenuItem>
        ) : null}
        <MenuItem permission="catalog.products.update" onSelect={() => onAction(product.featured ? 'unfeature' : 'feature')}>
          <Star /> {product.featured ? 'Remove featured' : 'Mark as featured'}
        </MenuItem>
        {product.publication !== 'archived' && (
          <MenuItem permission="catalog.products.publish" onSelect={() => onAction('archive')}>
            <Archive /> Archive
          </MenuItem>
        )}
        {product.publication !== 'published' && product.totalStock === 0 && (
          <>
            <MenuSeparator />
            <MenuItem permission="catalog.products.delete" className="destructive" onSelect={() => onAction('delete')}>
              <Trash2 /> Delete
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Dropdown.Root>
  );
}
