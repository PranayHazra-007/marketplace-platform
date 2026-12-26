import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '@/modules/admin/attributes/components/Common';
import { useConfig, useSave } from '../shared/service';
import { Page, Panel, Fields, Wait, Select } from '../shared/UI';
import type { Config } from '../shared/contracts';
export default function Settings() {
  const q = useConfig();
  return q.data ? <Form config={q.data} /> : <Wait query={q} />;
}
function Form({ config: c }: { config: Config }) {
  const [data, set] = useState(c.settings),
    save = useSave(),
    committed = useRef(false);
  return (
    <Page
      title="Customer settings"
      description="Defaults apply to new accounts. These settings control the browser simulation only."
    >
      <UnsavedWarning
        committed={committed}
        dirty={JSON.stringify(data) !== JSON.stringify(c.settings)}
        pending={save.isPending}
      />
      <Panel title="Registration and profile">
        <Fields
          data={data}
          set={set}
          keys={[
            'registration',
            'requireBirth',
            'requireGender',
            'requireEmail',
            'requirePhone',
            'sources',
            'updates',
            'maxAddresses',
            'restrictions',
            'closure',
          ]}
        />
        <p>
          Separate registration sources with commas. Email and phone requirements determine order
          eligibility.
        </p>
      </Panel>
      <Panel title="Groups and engagement">
        <Select
          title="Default group"
          empty="None"
          value={data.defaultGroup}
          set={(defaultGroup) => set({ ...data, defaultGroup })}
          options={c.groups.filter((g) => g.active)}
        />
        <Fields
          data={data}
          set={set}
          keys={[
            'multipleGroups',
            'benefitPriority',
            'newDays',
            'frequentOrders',
            'loyalOrders',
            'riskDays',
            'dormantDays',
          ]}
          choices={{ benefitPriority: ['Display order', 'Highest multiplier'] }}
        />
      </Panel>
      <Panel title="Mock wallet">
        <Fields
          data={data}
          set={set}
          keys={['wallet', 'promotions', 'refunds', 'manual', 'freezeOnRestriction']}
        />
      </Panel>
      <Panel title="Rewards">
        <Select
          title="Default tier"
          empty=""
          value={data.defaultTier}
          options={c.tiers.filter((t) => t.active)}
          set={(defaultTier) => set({ ...data, defaultTier })}
        />
        <Fields
          data={data}
          set={set}
          keys={['rewards', 'pointsPer100', 'minRedemption', 'expiryDays']}
        />
        <p>
          Points per ₹100 on eligible orders. Set expiry days to zero for no automatic expiry date.
        </p>
      </Panel>
      <Panel title="Communication defaults">
        <Fields data={data} set={set} keys={['emailAlerts', 'sms', 'consent', 'language']} />
      </Panel>
      <Button permission="customers.manage" disabled={save.isPending} onClick={() => save.mutate({ action: 'settings', data })}>
        Save settings
      </Button>
    </Page>
  );
}
