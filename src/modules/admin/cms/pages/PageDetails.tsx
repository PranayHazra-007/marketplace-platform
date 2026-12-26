import { EntryDetails } from '../shared/components/EntryDetails';
import type { Page } from '../shared/types/domain';

export default function PageDetails() {
  return (
    <EntryDetails
      kind="page"
      facts={(d) => {
        const p = d.entry.draft as Page;
        return {
          Title: p.title,
          Slug: '/pages/' + p.slug,
          Type: p.type,
          Template: p.template,
          Blocks: p.blocks.length,
          'Short description': p.shortDescription || '—',
          'Demonstration content': p.demoContent,
        };
      }}
    />
  );
}
