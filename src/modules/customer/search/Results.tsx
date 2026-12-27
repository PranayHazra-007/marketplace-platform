import { Link, useOutletContext } from 'react-router-dom';
import { useSubmitSearch } from './service';
import type { SearchInfo } from './model';
export function SearchHelp({ info }: { info: SearchInfo }) {
  const submit = useSubmitSearch();
  return (
    <>
      {(info.expanded || info.correction) && (
        <div className="qs-correction">
          {info.expanded && 'Including close matches. '}
          {info.correction && (
            <>
              Did you mean{' '}
              <button onClick={() => submit(info.correction!, undefined, true)}>
                {info.correction}
              </button>
              ?
            </>
          )}
        </div>
      )}
      {!!info.related.length && (
        <div className="qs-related">
          <strong>Related searches</strong>
          {info.related.map((term) => (
            <button key={term} onClick={() => submit(term)}>
              {term}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
export function Recovery({ info }: { info?: SearchInfo }) {
  const submit = useSubmitSearch();
  const { categories } = useOutletContext<{ categories: import('../types').Category[] }>();
  return (
    <section className="qs-recovery">
      {info ? (
        <>
          <h2>No products found for “{info.query}”</h2>
          <p>Check your spelling or try a shorter product or brand name.</p>
        </>
      ) : (
        <>
          <h1>Search products</h1>
          <p>Enter a product, brand or category in the search bar.</p>
        </>
      )}
      <div className="qs-related">
        {info?.suggestions
          .filter((s) => s.to)
          .map((s) => (
            <button key={s.to} onClick={() => submit(s.label, s)}>
              Browse {s.label}
            </button>
          ))}
      </div>
      {!info?.suggestions.some((x) => x.to) && categories.length > 0 && (
        <div className="qs-related">
          <strong>Explore categories</strong>
          {categories.slice(0, 4).map((c) => (
            <Link key={c.slug} to={'/category/' + c.slug}>
              {c.name}
            </Link>
          ))}
        </div>
      )}
      <div className="sf-flex">
        <Link className="sf-button" to="/products">
          All products
        </Link>
        <Link to="/categories">Browse categories</Link>
      </div>
    </section>
  );
}
