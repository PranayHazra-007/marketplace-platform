import { useRef } from 'react';
import { DialogPanel } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export function ConfirmationDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  pending: boolean;
  returnFocus: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <DialogPanel
      open={open}
      onOpenChange={onOpenChange}
      title="Sign out?"
      description="You’ll return to the Super Admin sign-in page."
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        returnFocus();
      }}
    >
      <div className="dialog-actions">
        <Button ref={cancel} variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={onConfirm} disabled={pending}>
          {pending ? 'Signing out…' : 'Sign out'}
        </Button>
      </div>
    </DialogPanel>
  );
}
