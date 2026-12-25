import type { ReactNode } from 'react';
import { DialogPanel } from '@/components/ui/dialog';

export function DetailsDrawer({
  title,
  description,
  open,
  onOpenChange,
  onCloseAutoFocus,
  children,
}: {
  title: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}) {
  return (
    <DialogPanel
      title={title}
      description={description}
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      placement="right"
    >
      <div className="drawer-body">{children}</div>
    </DialogPanel>
  );
}
