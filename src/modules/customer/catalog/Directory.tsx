import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Search } from 'lucide-react';
import { CategoryCard } from '../components/cards';
import { PageHeader } from '../components/common';
import { ErrorState, ProductSkeleton } from '../components/feedback';
import { flatten, type Category, type Brand, type Config } from '../types';
import { useDirectory, useDebounced, useMetadata } from './service';
import './catalog.css';
function Branch({ item, term }: { item: Category; term: string }) {
  const children = item.children.filter((c) =>
    flatten([c]).some((x) => x.name.toLowerCase().includes(term)),
  );
  const link = (
    <Link to={'/category/' + item.slug}>
      {item.name} ({item.count})
    </Link>
  );
  return (
    <li>
      {children.length ? (
        <details open={!!term}>
          <summary>
            {item.name} ({item.count})
          </summary>
          {link}
          <ul>
            {children.map((c) => (
              <Branch key={c.slug} item={c} term={term} />
            ))}
          </ul>
        </details>
      ) : (
        link
      )}
    </li>
  );
}
export function Tiles({
  items,
  term = '',
  expand = false,
}: {
  items: Category[];
  term?: string;
  expand?: boolean;
}) {
  return (
    <div className="cat-tiles">
      {items.map((item) => {
        const children = item.children.filter((c) =>
          flatten([c]).some((x) => x.name.toLowerCase().includes(term)),
        );
        return (
          <article key={item.slug}>
            <CategoryCard item={item} />
            {expand && item.description && <p>{item.description}</p>}
            <small>
              {item.count} products {item.featured && ' · Featured'}
            </small>
            {expand && !!children.length && (
              <details open={!!term}>
                <summary>{children.length} subcategories</summary>
                <ul>
                  {children.map((c) => (
                    <Branch item={c} term={term} key={c.slug} />
                  ))}
                </ul>
              </details>
            )}
          </article>
        );
      })}
    </div>
  );
}
function Logos({ items, title }: { items: Brand[]; title: string }) {
  return items.length ? (
    <section>
      <h2>{title}</h2>
      <div className="cat-logos">
        {items.map((b) => (
          <Link key={b.slug} to={'/brand/' + b.slug}>
            {b.logo ? <img alt="" loading="lazy" src={b.logo} /> : <b>{b.name.slice(0, 2)}</b>}
            <span>
              {b.name}
              <small>{b.count} products</small>
            </span>
          </Link>
        ))}
      </div>
    </section>
  ) : null;
}
export default function Directory({ mode }: { mode: string }) {
  const { config } = useOutletContext<{ config: Config }>(),
    q = useDirectory(),
    [query, set] = useState('');
  const term = useDebounced(query.trim().toLowerCase()),
    brands = mode === 'brands',
    title = brands ? 'All brands' : 'All categories';
  useMetadata(title + ' | ' + config.name, 'Discover ' + mode + ' on ' + config.name);
  const items =
    q.data?.brands
      .filter((x) => x.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name)) ?? [];
  const roots =
    q.data?.categories.filter((c) =>
      flatten([c]).some((x) => x.name.toLowerCase().includes(term)),
    ) ?? [];
  return (
    <div className="cat-directory">
      <PageHeader title={title} />
      <label className="cat-search">
        <Search size={18} />
        <input
          type="search"
          placeholder={'Find ' + mode}
          aria-label={'Find ' + mode}
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {q.isError ? (
        <ErrorState retry={() => q.refetch()} />
      ) : !q.data ? (
        <div className="cat-tiles">
          {[1, 2, 3, 4].map((i) => (
            <ProductSkeleton key={i} />
          ))}
        </div>
      ) : !(brands ? items : roots).length ? (
        <p role="status">No matching {mode}.</p>
      ) : brands ? (
        <>
          <Logos items={items.filter((b) => b.featured)} title="Featured brands" />
          {Array.from(new Set(items.map((b) => b.name[0].toUpperCase()))).map((letter) => (
            <Logos
              key={letter}
              title={letter}
              items={items.filter((x) => x.name[0].toUpperCase() === letter)}
            />
          ))}
        </>
      ) : (
        <Tiles items={roots} term={term} expand />
      )}
    </div>
  );
}
