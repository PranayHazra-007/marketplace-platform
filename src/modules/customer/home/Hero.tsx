import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { slideIndex, type Banner } from './model';
import type { Config, LinkItem } from '../types';
import { ProductImage, PriceDisplay } from '../components/cards';
export function Action({ link }: { link?: LinkItem }) {
  return link &&
    /^\/(?:categories|brands|products(?:\?collection=(?:best-sellers|trending|featured|new-arrivals|deals))?|(?:product|category|brand)\/[\w-]+|login|register|account)?$/.test(
      link.to,
    ) ? (
    <Link className="sf-button" to={link.to}>
      {link.title}
      <ArrowRight size={16} />
    </Link>
  ) : null;
}
export function Art({ banner: b, priority = false }: { banner: Banner; priority?: boolean }) {
  const [failed, set] = useState(false);
  if (b.product) return <ProductImage {...b.product} priority={priority} />;
  if (failed || !b.image) return null;
  return (
    <picture>
      {b.mobile && <source media="(max-width:760px)" srcSet={b.mobile} />}
      <img
        className="sf-art"
        src={b.image}
        alt={b.heading}
        fetchPriority={priority ? 'high' : 'auto'}
        loading={priority ? 'eager' : 'lazy'}
        onError={() => set(true)}
      />
    </picture>
  );
}
export default function Hero({
  items,
  config,
  interval,
}: {
  items: Banner[];
  config: Config;
  interval?: number;
}) {
  const [pos, move] = useState(0),
    [hover, over] = useState(false),
    [focus, within] = useState(false),
    [paused, pause] = useState(false),
    [reduced, reduce] = useState(true);
  const touch = useRef<number | null>(null);
  const count = items.length,
    index = slideIndex(pos, count),
    b = items[index];
  const auto = count > 1 && interval && interval >= 4000 && !reduced;
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)'),
      sync = () => reduce(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    if (!auto || paused || hover || focus) return;
    const timer = setInterval(() => {
      if (!document.hidden) move((x) => x + 1);
    }, interval);
    return () => clearInterval(timer);
  }, [auto, interval, hover, focus, paused]);
  if (!b) return null;
  return (
    <section
      className={'sf-hero hp-hero ' + (b.position === 'right' ? 'hp-right' : '')}
      style={{ backgroundColor: b.background }}
      aria-roledescription="carousel"
      aria-label="Product spotlight"
      onMouseEnter={() => over(true)}
      onMouseLeave={() => over(false)}
      onFocus={() => within(true)}
      onBlur={(e) => within(e.currentTarget.contains(e.relatedTarget))}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          move(pos + (e.key === 'ArrowRight' ? 1 : -1));
        }
      }}
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touch.current !== null) {
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 45) move(pos - Math.sign(dx));
          touch.current = null;
        }
      }}
    >
      <div className="sf-copy" aria-live={auto && !focus && !paused && !hover ? 'off' : 'polite'}>
        <small>{b.label || config.name}</small>
        <h2>{b.heading}</h2>
        {b.message && <p>{b.message}</p>}
        {b.product && <PriceDisplay p={b.product} config={config} />}
        <div className="hp-actions">
          <Action link={b.cta} />
          <Action link={b.secondary} />
        </div>
      </div>
      <div className="sf-stage">
        <Art key={b.id} banner={b} priority />
      </div>
      {count > 1 && (
        <div className="sf-controls sf-flex">
          <button aria-label="Previous slide" onClick={() => move(pos - 1)}>
            <ArrowLeft size={18} />
          </button>
          {items.map((x, i) => (
            <button
              className="hp-dot"
              key={x.id}
              aria-current={index === i}
              aria-label={'Show slide ' + (i + 1)}
              onClick={() => move(i)}
            />
          ))}
          <button aria-label="Next slide" onClick={() => move(pos + 1)}>
            <ArrowRight size={18} />
          </button>
          {auto && (
            <button
              aria-label={paused ? 'Resume rotation' : 'Pause rotation'}
              onClick={() => pause(!paused)}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
