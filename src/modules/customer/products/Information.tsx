import { createElement, useMemo, useState, type ReactNode } from 'react';
import type { Spec, Review } from './model';
import { ratingSummary, reviewList } from './domain';
import { Gallery } from './Gallery';
import { ProductImage } from '../components/cards';

export function Facts({ rows }: { rows: Spec[] }) {
  return (
    <dl>
      {rows.map(({ name, value }, i) => (
        <div key={i}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Specs({ rows }: { rows: Spec[] }) {
  return rows.length ? (
    <section>
      <h2>Specifications</h2>
      {Array.from(new Set(rows.map((r) => r.group))).map((group) => (
        <div key={group}>
          <h3>{group}</h3>
          <Facts rows={rows.filter((r) => r.group === group)} />
        </div>
      ))}
    </section>
  ) : null;
}
function renderContent(text: string): ReactNode {
  if (typeof document === 'undefined' || !/<[a-z]/i.test(text)) return text;
  const template = document.createElement('template');
  template.innerHTML = text;
  function children(parent: Node): ReactNode {
    return Array.from(parent.childNodes).map((node, key) => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent;
      if (!(node instanceof HTMLElement)) return null;
      const tag = node.localName;
      if (tag === 'img') {
        const src = node.getAttribute('src') || '';
        return /^(https?:\/\/|product-media:|\/(?!\/))/i.test(src) ? (
          <ProductImage key={key} image={src} alt={node.getAttribute('alt') || 'Product detail'} />
        ) : null;
      }
      if (['script', 'style', 'iframe', 'object', 'embed'].includes(tag)) return null;
      return createElement(
        /^h[1-6]$/.test(tag)
          ? 'h3'
          : ['p', 'strong', 'em', 'b', 'i', 'ul', 'ol', 'li', 'br', 'div'].includes(tag)
            ? tag
            : 'span',
        { key },
        tag === 'br' ? undefined : children(node),
      );
    });
  }
  return children(template.content);
}
export function Description({ text }: { text: string }) {
  const [open, set] = useState(false);
  const content = useMemo(() => renderContent(text), [text]);
  if (!text) return null;
  const long = text.length > 650;
  return (
    <section>
      <h2>Product description</h2>
      <div className={'pd-rich' + (long && !open ? ' pd-fold' : '')}>{content}</div>
      {long && (
        <button className="pd-link" aria-expanded={open} onClick={() => set(!open)}>
          Read {open ? 'less' : 'more'}
        </button>
      )}
    </section>
  );
}
export function Reviews({ items }: { items: Review[] }) {
  const [rating, filter] = useState(0),
    [photos, toggle] = useState(false),
    [sort, order] = useState('newest'),
    [limit, more] = useState(5);
  const summary = ratingSummary(items),
    list = reviewList(items, rating, photos, sort);
  return (
    <section id="pd-reviews">
      <h2>Ratings & reviews</h2>
      {!summary.count ? (
        <p>No published reviews yet.</p>
      ) : (
        <>
          <strong>
            {summary.average?.toFixed(1)} / 5 · {summary.count} reviews · {summary.images} images
          </strong>
          {summary.distribution.map((n, i) => (
            <div key={i} className="pd-line">
              {5 - i} star{' '}
              <meter min={0} max={summary.count} value={n} aria-label={5 - i + ' star reviews'} />{' '}
              {n}
            </div>
          ))}
          <div className="pd-line" onChange={() => more(5)}>
            <select aria-label="Sort reviews" value={sort} onChange={(e) => order(e.target.value)}>
              <option value="newest">Newest</option>
              <option value="highest">Highest rating</option>
              <option value="lowest">Lowest rating</option>
            </select>
            <select
              aria-label="Rating"
              value={rating}
              onChange={(e) => filter(Number(e.target.value))}
            >
              <option value="0">All ratings</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} stars
                </option>
              ))}
            </select>
            <label>
              <input type="checkbox" checked={photos} onChange={(e) => toggle(e.target.checked)} />{' '}
              With images
            </label>
          </div>
          {!list.length && <p>No matching reviews.</p>}
          {list.slice(0, limit).map((r) => (
            <article key={r.id}>
              <h3>
                {r.rating}/5 · {r.title}
              </h3>
              <small>
                {r.author} {r.verified && '· Verified purchase'} ·{' '}
                {new Date(r.date).toLocaleDateString()} {r.variant}
              </small>
              <p>{r.body}</p>
              {!!r.images.length && <Gallery items={r.images} />}
            </article>
          ))}
          {list.length > limit && (
            <button className="pd-link" onClick={() => more(limit + 5)}>
              Load more
            </button>
          )}
        </>
      )}
    </section>
  );
}
