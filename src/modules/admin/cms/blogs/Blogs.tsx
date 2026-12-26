import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal, Page, Panel, Table } from '../../customers/shared/UI';
import { Records } from '../../payments/shared/UI';
import { useEntryActions } from '../shared/hooks/use-ask';
import { Go } from '../shared/components/Go';
import { common } from '../shared/components/Listing';
import { cmsSource, useCmsConfig, useSend } from '../shared/services/cms-service';
import { root } from '../shared/types/domain';

function Categories({ close }: { close: () => void }) {
  const config = useCmsConfig();
  const send = useSend();
  const [name, setName] = useState('');
  return (
    <Modal title="Blog categories" close={close}>
      <Records
        columns={['Category', 'Slug']}
        empty="No category yet."
        rows={(config.data?.blogCategories ?? []).map((c) => ({
          id: c.id,
          cells: [c.name, c.slug],
        }))}
      />
      <form
        className="cu-line"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate(
            { action: 'blogCategorySave', id: '', name, description: '' },
            { onSuccess: () => setName('') },
          );
        }}
      >
        <label>
          New category
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <Button type="submit" disabled={!name.trim() || send.isPending}>
          Add category
        </Button>
      </form>
      {send.error && <p role="alert">{send.error.message}</p>}
    </Modal>
  );
}
export default function Blogs() {
  const { actions, dialog } = useEntryActions();
  const [cats, show] = useState(false);
  return (
    <Page
      title="Blogs & articles"
      description="Original sample articles. Reading time is estimated at 200 words a minute."
      actions={
        <>
          <Button variant="outline" onClick={() => show(true)}>
            Blog categories
          </Button>
          <Go to="blogs/create" variant="default">
            Create article
          </Go>
        </>
      }
    >
      <Panel>
        <p>
          All sample articles are original fictional content for demonstration. They are not
          verified editorial material.
        </p>
      </Panel>
      <Table
        resource="customers"
        source={cmsSource('blogs', 'Title, slug or tag')}
        filters={common}
        columns
        bulk={() => null}
        to={(r) => root + 'blogs/' + r.id}
        actions={(r) => actions(r)}
      />
      {cats && <Categories close={() => show(false)} />}
      {dialog}
    </Page>
  );
}
