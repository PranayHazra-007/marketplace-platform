import { normalize } from '../search/model';
import { SearchHelp, Recovery } from '../search/Results';
import { track, useResultEvent } from '../search/service';
import { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams, useOutletContext } from 'react-router-dom';
import { ChevronRight, LayoutGrid, List, SlidersHorizontal } from 'lucide-react';
import { ResponsiveDrawer } from '../components/common';
import { ProductCard } from '../components/cards';
import { NotFound, ErrorState, ProductSkeleton } from '../components/feedback';
import type { Config } from '../types';
import { ApiError } from '@/services/api/client';
import { useListing, useMetadata, useDebounced } from './service';
import {
  collections,
  parse,
  serialize,
  sorts,
  sizes,
  viewKey,
  type Filters,
  type RequestState,
  type Scope,
  type Listing as Result,
} from './model';
import { Chips, Panel } from './Filters';
import { Tiles } from './Directory';
import './catalog.css';
function Pagination({ data, go }: { data: Result; go: (page: number) => void }) {
  const { page, pages } = data;
  if (pages <= 1) return null;
  const show = Array.from(new Set([1, page - 1, page, page + 1, pages]))
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  return (
    <nav className="cat-pages" aria-label="Product pages">
      <button onClick={() => go(page - 1)} disabled={page === 1}>
        Previous
      </button>
      {show.map((n, i) => (
        <span key={n}>
          {n - show[i - 1] > 1 && '…'}
          <button
            aria-label={'Page ' + n}
            aria-current={page === n ? 'page' : undefined}
            onClick={() => go(n)}
          >
            {n}
          </button>
        </span>
      ))}
      <button disabled={page === pages} onClick={() => go(page + 1)}>
        Next
      </button>
    </nav>
  );
}
const count = (filters: Filters) => Object.values(filters).flat().length;
function Mobile({
  scope,
  state,
  config,
  change,
}: {
  scope: Scope;
  state: RequestState;
  config: Config;
  change: (f: Filters) => void;
}) {
  const [open, set] = useState(false),
    [draft, update] = useState(state.filters);
  const deferred = useDebounced(draft);
  const rangesInvalid = Object.entries(draft).some(([k, [v]]) => {
    if (!/^(min|max)(Price|\.)/.test(k)) return false;
    if (!(k.endsWith('Price') ? /^\d{1,11}(\.\d{1,2})?$/ : /^-?\d{1,12}(\.\d+)?$/).test(v))
      return true;
    return k.startsWith('min') && Number(v) > Number(draft['max' + k.slice(3)]?.[0]);
  });
  const request = useListing(
    scope,
    { ...state, filters: deferred, page: 1 },
    open && !rangesInvalid,
  );
  return (
    <ResponsiveDrawer
      title={'Filters (' + count(draft) + ')'}
      open={open}
      set={(v) => {
        if (v) update(state.filters);
        set(v);
      }}
      trigger={
        <button className="cat-mobile">
          <SlidersHorizontal size={17} /> Filters ({count(state.filters)})
        </button>
      }
    >
      {request.isError ? (
        <ErrorState retry={() => request.refetch()} />
      ) : request.data ? (
        <>
          <Chips filters={draft} change={update} facets={request.data.facets} />
          <Panel
            mobile
            config={config}
            filters={draft}
            change={update}
            facets={request.data.facets}
          />
        </>
      ) : (
        <ProductSkeleton />
      )}
      <div className="cat-apply">
        <button onClick={() => update({})}>Clear all</button>
        <button
          className="sf-button"
          disabled={
            rangesInvalid ||
            deferred !== draft ||
            request.isFetching ||
            !request.data ||
            request.isError
          }
          onClick={() => {
            change(draft);
            set(false);
          }}
        >
          Apply filters ({request.data?.total ?? 0})
        </button>
      </div>
    </ResponsiveDrawer>
  );
}
export default function Listing({ mode }: { mode: string }) {
  const { config } = useOutletContext<{ config: Config }>(),
    { slug } = useParams(),
    [params, set] = useSearchParams();
  const searching = mode === 'search';
  const state = parse(params, localStorage.getItem(viewKey));
  if (!searching) delete state.query;
  const term = state.query || '';
  const scope = searching
    ? { query: term }
    : mode === 'category'
      ? { category: slug }
      : mode === 'brand'
        ? { brand: slug }
        : {};

  if (mode !== 'products') state.collection = undefined;
  const q = useListing(scope, state, !searching || !!normalize(term));
  useResultEvent(term, q.isFetching || q.isPlaceholderData ? undefined : q.data?.total);
  const data = q.data,
    category = data?.path.at(-1),
    brand = data?.brand;
  const title = searching
    ? term
      ? 'Search results for “' + term + '”'
      : 'Search products'
    : category?.name ||
      brand?.name ||
      (state.collection ? collections[state.collection] : 'All products');
  const info = category ?? brand;
  useMetadata(
    (info?.metaTitle || title) + ' | ' + config.name,
    info?.metaDescription || info?.description || 'Browse ' + title + ' at ' + config.name,
    searching || !!count(state.filters) || state.page > 1 || state.sort !== 'recommended',
    state.collection,
    term,
  );
  const canonical = serialize({
    ...state,
    page: data && !q.isPlaceholderData ? data.page : state.page,
  }).toString();
  const corrected = canonical === params.toString() ? null : canonical;
  useEffect(() => {
    if (corrected) set(corrected, { replace: true, preventScrollReset: true });
  }, [corrected, set]);
  function update(part: Partial<RequestState>) {
    if (part.view) localStorage.setItem(viewKey, part.view);
    if (part.filters && term) track('filtered', term);
    set(serialize({ ...state, page: part.view ? state.page : 1, ...part }), {
      preventScrollReset: true,
    });
  }
  const change = (filters: Filters) => update({ filters });
  if (searching && !normalize(term)) return <Recovery />;
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;
  if (!data && q.isError)
    return (
      <>
        <h1>{title}</h1>
        <ErrorState retry={() => q.refetch()} />
      </>
    );
  if (!data)
    return (
      <div className="cat-layout" aria-label="Loading filters and products" aria-busy="true">
        <aside>
          <ProductSkeleton />
        </aside>
        <div className={'cat-' + state.view}>
          {[1, 2, 3, 4].map((n) => (
            <ProductSkeleton key={n} />
          ))}
        </div>
      </div>
    );
  return (
    <div className="cat-page">
      <nav className="cat-path" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        {category && (
          <>
            <ChevronRight />
            <Link to="/categories">All categories</Link>
            {data.path.slice(0, -1).map((c) => (
              <span key={c.slug}>
                <ChevronRight />
                <Link to={'/category/' + c.slug}>{c.name}</Link>
              </span>
            ))}
          </>
        )}
        {brand && (
          <>
            <ChevronRight />
            <Link to="/brands">All brands</Link>
          </>
        )}
        {state.collection && (
          <>
            <ChevronRight />
            <Link to="/products">All products</Link>
          </>
        )}
        <ChevronRight />
        <span aria-current="page">{title}</span>
      </nav>
      <header>
        {brand?.logo && <img src={brand.logo} alt="" />}
        <div>
          <h1>{title}</h1>
          {info?.description && <p>{info.description}</p>}
          {info && <small>{data.count} eligible products</small>}
        </div>
      </header>
      {data.search && <SearchHelp info={data.search} />}
      {info?.banner && <img className="cat-banner" src={info.banner} alt={title} />}
      {!!category?.children.length && <Tiles items={category.children} />}
      {data.search && !data.count && !count(state.filters) ? (
        <Recovery info={data.search} />
      ) : (
        <div className="cat-layout" aria-busy={q.isFetching}>
          <aside>
            <div className="sf-row">
              <h2>Filters ({count(state.filters)})</h2>
              {!!count(state.filters) && <button onClick={() => change({})}>Clear all</button>}
            </div>
            <Panel filters={state.filters} facets={data.facets} config={config} change={change} />
          </aside>
          <section className="cat-results" aria-label="Products">
            <div className="cat-toolbar">
              <strong role="status">
                {q.isFetching
                  ? 'Updating…'
                  : data.total + ' ' + (data.total === 1 ? 'product' : 'products')}
              </strong>
              <Mobile
                key={mode + slug + term}
                scope={scope}
                config={config}
                state={state}
                change={change}
              />
              <select
                aria-label="Sort products"
                value={state.sort}
                onChange={(e) => update({ sort: e.target.value as RequestState['sort'] })}
              >
                {Object.entries(sorts).map(([value, label]) => (
                  <option value={value} key={value}>
                    {searching && value === 'recommended' ? 'Relevance' : label}
                  </option>
                ))}
              </select>
              <div>
                {(['grid', 'list'] as const).map((v) => (
                  <button
                    key={v}
                    aria-label={v + ' view'}
                    aria-pressed={state.view === v}
                    onClick={() => update({ view: v })}
                  >
                    {v === 'grid' ? <LayoutGrid size={17} /> : <List size={18} />}
                  </button>
                ))}
              </div>
            </div>
            <Chips filters={state.filters} change={change} facets={data.facets} />
            {q.isError ? (
              <ErrorState retry={() => q.refetch()} />
            ) : data.items.length ? (
              <>
                <div className={'cat-' + state.view}>
                  {data.items.map((p) => (
                    <ProductCard
                      key={p.slug}
                      query={term}
                      onOpen={
                        searching
                          ? () => track('clicked', term, undefined, 'product/' + p.slug)
                          : undefined
                      }
                      p={p}
                      detailed={state.view === 'list'}
                      config={config}
                      isNew={state.collection === 'new-arrivals'}
                    />
                  ))}
                </div>
                <div className="cat-bottom">
                  <label>
                    Per page{' '}
                    <select
                      value={state.pageSize}
                      onChange={(e) => update({ pageSize: +e.target.value })}
                    >
                      {sizes.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <Pagination
                    data={data}
                    go={(page) => {
                      update({ page });
                      document.querySelector('.cat-toolbar')?.scrollIntoView({ block: 'start' });
                    }}
                  />
                  <span>
                    Page {data.page} of {data.pages}
                  </span>
                </div>
              </>
            ) : (
              <div className="sf-state">
                <h2>No matching products</h2>
                <p>
                  {data.count
                    ? 'Try removing a filter or widening your price range.'
                    : 'There are currently no eligible products here.'}
                </p>
                {!!count(state.filters) && (
                  <button className="sf-button" onClick={() => change({})}>
                    Clear filters
                  </button>
                )}
                <Link to={category ? '/categories' : '/products'}>
                  {category ? 'Explore categories' : 'All products'}
                </Link>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
