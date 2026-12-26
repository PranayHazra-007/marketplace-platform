import * as Dropdown from '@radix-ui/react-dropdown-menu';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { useAllowed, type PermissionKey } from '@/shared/access-control/hooks/use-allowed';

export function MenuContent({
  className,
  align = 'end',
  sideOffset = 8,
  ...props
}: ComponentProps<typeof Dropdown.Content>) {
  return (
    <Dropdown.Portal>
      <Dropdown.Content
        align={align}
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn('menu-content', className)}
        {...props}
      />
    </Dropdown.Portal>
  );
}

export function MenuItem({
  className,
  permission,
  ...props
}: ComponentProps<typeof Dropdown.Item> & { permission?: PermissionKey }) {
  if (!useAllowed(permission, props.asChild ? props.children : undefined)) return null;
  return <Dropdown.Item className={cn('menu-item', className)} {...props} />;
}

export function MenuSeparator() {
  return <Dropdown.Separator className="menu-separator" />;
}
