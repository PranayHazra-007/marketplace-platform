import type { ComponentProps } from 'react';
import { Go as PlainGo } from '../../../payments/shared/UI';
import { root } from '../types/domain';

export function Go({ to, ...props }: ComponentProps<typeof PlainGo>) {
  return <PlainGo to={to.startsWith('/') ? to : root + to} {...props} />;
}
