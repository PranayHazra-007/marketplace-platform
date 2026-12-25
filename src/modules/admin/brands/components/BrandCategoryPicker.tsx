import { X } from 'lucide-react';
import { useState } from 'react';
import { SearchInput } from '@/components/forms/SearchInput';
import type { Category } from '@/modules/admin/categories/types';

export function BrandCategoryPicker({
  categories,
  selected,
  change,
  error,
}: {
  categories: Category[];
  selected: string[];
  change: (ids: string[]) => void;
  error?: string;
}) {
  const [search, setSearch] = useState('');
  const selectedIds = new Set(selected);
  const paths = new Map(
    categories.map((category) => [category.id, category.path.map(({ name }) => name).join(' / ')]),
  );
  const matches = categories.filter(
    (category) =>
      paths.get(category.id)?.toLowerCase().includes(search.trim().toLowerCase()) ||
      category.slug.includes(search.trim().toLowerCase()),
  );
  const remove = (id: string) => change(selected.filter((item) => item !== id));

  return (
    <>
      <SearchInput
        aria-label="Search categories for brand"
        placeholder="Find a category by name or path…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {selected.length > 0 && (
        <ul className="brand-chips" aria-label="Selected categories">
          {selected.map((id) => (
            <li key={id} className="brand-chip">
              <span>{paths.get(id) ?? 'Unavailable category'}</span>
              <button
                type="button"
                aria-label={'Remove ' + (paths.get(id) ?? 'unavailable category')}
                onClick={() => remove(id)}
              >
                <X />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        className="brand-category-options"
        role="group"
        aria-label="Available categories"
        aria-describedby={error ? 'brand-category-error' : undefined}
      >
        {matches.length ? (
          matches.map(({ id }) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={selectedIds.has(id)}
                onChange={(event) => {
                  if (event.target.checked) change([...selected, id]);
                  else remove(id);
                }}
              />
              <span>{paths.get(id)}</span>
            </label>
          ))
        ) : (
          <p className="muted">No matching categories.</p>
        )}
      </div>
      {error && (
        <p id="brand-category-error" role="alert" className="form-error">
          {error}
        </p>
      )}
    </>
  );
}
