import { ChevronDown, ChevronRight, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/feedback/States';
import { Button } from '@/components/ui/button';
import { categoriesPath, maxCategoryDepth } from '../constants';
import type { Category, CategoryFilters } from '../types';
import { matchesCategory } from '../utils/categories';
import { CategoryMedia } from './CategoryMedia';

export function CategoryTree({ items, filters }: { items: Category[]; filters: CategoryFilters }) {
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(items.filter(({ depth }) => depth === 1).map(({ id }) => id)),
  );
  const searchActive = Boolean(
    filters.search.trim() ||
    filters.parent ||
    filters.status !== 'all' ||
    filters.featured !== 'all',
  );
  const matches = items.filter((item) => matchesCategory(item, filters));
  const shown = new Set(matches.flatMap((item) => item.path.map(({ id }) => id)));
  const branches = new Map<string | null, Category[]>();
  for (const item of items) {
    if (shown.has(item.id)) {
      const branch = branches.get(item.parentId) ?? [];
      branch.push(item);
      branches.set(item.parentId, branch);
    }
  }

  function renderBranch(parent: string | null) {
    return (
      <ul className={parent ? 'category-branch' : 'category-tree-list'}>
        {branches.get(parent)?.map((item) => {
          const hasChildren = Boolean(branches.get(item.id)?.length);
          const open = searchActive || expanded.has(item.id);
          const path = categoriesPath + '/' + item.id;
          return (
            <li key={item.id}>
              <div className="category-tree-row">
                {hasChildren ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={(open ? 'Collapse ' : 'Expand ') + item.name}
                    aria-expanded={open}
                    disabled={searchActive}
                    onClick={() =>
                      setExpanded((old) => {
                        const next = new Set(old);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      })
                    }
                  >
                    {open ? <ChevronDown /> : <ChevronRight />}
                  </Button>
                ) : (
                  <span className="category-tree-spacer" />
                )}
                <CategoryMedia icon={item.icon} image={item.image} />
                <div className="category-tree-name">
                  <Link className="category-link" to={path}>
                    {item.name}
                  </Link>
                  <small>
                    {item.childCount} {item.childCount === 1 ? 'subcategory' : 'subcategories'}
                  </small>
                </div>
                <StatusBadge status={item.active ? 'Active' : 'Inactive'} />
                <div className="category-tree-actions">
                  {item.depth < maxCategoryDepth && (
                    <Button asChild size="icon" variant="ghost">
                      <Link
                        aria-label={'Add subcategory to ' + item.name}
                        to={categoriesPath + '/create?parent=' + item.id}
                      >
                        <Plus />
                      </Link>
                    </Button>
                  )}
                  <Button asChild size="icon" variant="ghost">
                    <Link aria-label={'Edit ' + item.name} to={path + '/edit'}>
                      <Pencil />
                    </Link>
                  </Button>
                </div>
              </div>
              {hasChildren && open && renderBranch(item.id)}
            </li>
          );
        })}
      </ul>
    );
  }

  if (!matches.length)
    return (
      <EmptyState
        title="No categories found"
        description="Adjust the filters to see more categories."
      />
    );
  return (
    <div className="category-tree">
      <div className="category-tree-toolbar">
        <span className="muted">
          {matches.length} {matches.length === 1 ? 'category' : 'categories'}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={searchActive}
          onClick={() => setExpanded(new Set(items.map((item) => item.id)))}
        >
          Expand all
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={searchActive}
          onClick={() => setExpanded(new Set())}
        >
          Collapse all
        </Button>
      </div>
      {renderBranch(null)}
    </div>
  );
}
