import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { useAllowed, type PermissionKey } from '@/shared/access-control/hooks/use-allowed';

const buttonStyles = cva('button', {
  variants: {
    variant: {
      default: 'button-primary',
      outline: 'button-outline',
      ghost: 'button-ghost',
      destructive: 'button-destructive',
    },
    size: { default: '', icon: 'button-icon', sm: 'button-small' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonStyles> & { asChild?: boolean; permission?: PermissionKey };

export function Button({
  className,
  variant,
  size,
  asChild,
  type = 'button',
  permission,
  ...props
}: ButtonProps) {
  // Hidden without the permission, or when it links to a page the admin may not open.
  if (!useAllowed(permission, asChild ? props.children : undefined)) return null;
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      type={asChild ? undefined : type}
      className={cn(buttonStyles({ variant, size }), className)}
      {...props}
    />
  );
}
