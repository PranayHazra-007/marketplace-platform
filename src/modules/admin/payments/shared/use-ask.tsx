import { useState } from 'react';
import { ActionDialog } from './ActionDialog';
import type { Ask } from './asks';
import { useSend } from './service';

/** One accessible confirmation dialog for every payment mutation. */
export function useAsk() {
  const [ask, open] = useState<Ask>();
  const send = useSend();
  return {
    ask: open,
    dialog: ask && (
      <ActionDialog key={ask.title} ask={ask} send={send} close={() => open(undefined)} />
    ),
  };
}
