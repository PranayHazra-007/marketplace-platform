import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SearchInput } from '@/components/forms/SearchInput';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import type { Category } from '@/modules/admin/categories/types';
import { attributesPath } from '../../constants';

const categoryLabel = (item: Category) => item.path.map(({ name }) => name).join(' / ');

export function CategorySelect({
  categories,
  id,
  onChange,
  label = 'Preview category',
}: {
  categories: Category[];
  id: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const [term, setTerm] = useState('');
  const options = categories
    .filter(
      (item) =>
        categoryLabel(item).toLowerCase().includes(term.trim().toLowerCase()) || item.id === id,
    )
    .sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b)));
  return (
    <div className="attribute-fields">
      <SearchInput
        aria-label={'Search ' + label.toLowerCase()}
        placeholder="Search category paths…"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
      />
      <FilterDropdown
        aria-label={label}
        value={id}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Select a category</option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {categoryLabel(item)}
          </option>
        ))}
      </FilterDropdown>
    </div>
  );
}

export function CategoryTreePicker({
  categories,
  current,
}: {
  categories: Category[];
  current: string;
}) {
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const matches = categories.filter((item) => categoryLabel(item).toLowerCase().includes(term));
  const visible = new Set(matches.flatMap((item) => item.path.map(({ id }) => id)));
  function branch(id: string | null) {
    const items = categories.filter((item) => item.parentId === id && visible.has(item.id));
    return (
      <ul className={id ? 'attribute-category-branch' : ''}>
        {items.map((item) => {
          const link = (
            <Link
              className="attribute-link"
              to={attributesPath + '/category-mapping/' + item.id}
              aria-current={item.id === current ? 'page' : undefined}
            >
              {item.name}
            </Link>
          );
          return (
            <li key={item.id}>
              {categories.some((child) => child.parentId === item.id && visible.has(child.id)) ? (
                <details
                  open={
                    Boolean(term) ||
                    item.path.some(({ id }) => id === current) ||
                    categories.some(
                      (child) =>
                        child.id === current && child.path.some(({ id }) => id === item.id),
                    )
                  }
                >
                  <summary>{link}</summary>
                  {branch(item.id)}
                </details>
              ) : (
                link
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div className="attribute-stack">
      <SearchInput
        aria-label="Search category hierarchy"
        placeholder="Search category paths…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="attribute-category-tree" aria-label="Category hierarchy">
        {matches.length ? branch(null) : <p className="muted">No matching categories.</p>}
      </div>
    </div>
  );
}
