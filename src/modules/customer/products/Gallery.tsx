import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Play, Expand, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ProductImage } from '../components/cards';
import { nextIndex, swipe, zoomLevel } from './domain';
import type { Media } from './model';

function Video({ item }: { item: Media }) {
  const [failed, set] = useState(false);
  return failed ? (
    <p role="status">This video is unavailable.</p>
  ) : (
    <video
      controls
      playsInline
      preload="metadata"
      aria-label={item.alt}
      src={item.src}
      onError={() => set(true)}
    />
  );
}
export function Gallery({ items }: { items: Media[] }) {
  const [index, set] = useState(0),
    [zoom, scale] = useState(1),
    [open, show] = useState(false);
  const start = useRef<[number, number]>([0, 0]),
    moved = useRef(false);
  const current = items[index] ? index : 0,
    item = items[current];
  if (!item) return null;
  const select = (i: number) => {
    set(i);
    scale(1);
  };
  const change = (delta: number) => select(nextIndex(current, delta, items.length));
  const navigation = {
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.target instanceof HTMLVideoElement) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        change(e.key === 'ArrowLeft' ? -1 : 1);
      }
    },
    onTouchStart: (e: React.TouchEvent) => {
      moved.current = false;
      start.current = [e.touches[0].clientX, e.touches[0].clientY];
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (
        zoom !== 1 ||
        e.target instanceof HTMLVideoElement ||
        (e.target instanceof Element && e.target.closest('.pd-thumbs'))
      )
        return;
      const t = e.changedTouches[0],
        delta = swipe(t.clientX - start.current[0], t.clientY - start.current[1]);
      if (delta) {
        moved.current = true;
        change(delta);
      }
    },
  };
  const image = (
    <ProductImage key={item.src} image={item.src} alt={item.alt} art={item.art} priority />
  );
  const controls = (
    <div className="pd-media-controls">
      {items.length > 1 && (
        <button aria-label="Previous media" onClick={() => change(-1)}>
          <ChevronLeft />
        </button>
      )}
      <span aria-live="polite">
        {current + 1} / {items.length}
      </span>
      {items.length > 1 && (
        <button aria-label="Next media" onClick={() => change(1)}>
          <ChevronRight />
        </button>
      )}
    </div>
  );
  const thumbs = items.length > 1 && (
    <div className="pd-thumbs">
      {items.map((m, i) => (
        <button
          key={i}
          aria-label={'Show ' + (i + 1) + ' ' + m.alt}
          aria-pressed={i === current}
          onClick={() => select(i)}
        >
          {m.video ? <Play /> : <ProductImage image={m.src} alt="" art={m.art} />}
        </button>
      ))}
    </div>
  );
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        show(value);
        scale(1);
      }}
    >
      <section className="pd-gallery" aria-label="Media gallery" {...navigation}>
        <div className="pd-stage">
          {item.video && !open && <Video key={item.src} item={item} />}
          <Dialog.Trigger
            aria-label="Open fullscreen viewer"
            className={item.video ? 'pd-expand' : 'pd-image'}
            onClick={(e) => {
              if (moved.current && e.detail) e.preventDefault();
              moved.current = false;
            }}
          >
            {!item.video && image}
            <Expand />
          </Dialog.Trigger>
        </div>
        {items.length > 1 && (
          <div className="pd-strip">
            {thumbs}
            {controls}
          </div>
        )}
      </section>
      <Dialog.Portal>
        <Dialog.Overlay className="pd-shade" />
        <Dialog.Content className="sf pd-viewer" aria-describedby={undefined} {...navigation}>
          <div className="pd-strip">
            <Dialog.Title>{item.alt}</Dialog.Title>
            <Dialog.Close aria-label="Close viewer">
              <X />
            </Dialog.Close>
          </div>
          <div className="pd-pan" tabIndex={0} key={item.src}>
            {item.video ? (
              <Video item={item} />
            ) : (
              <div style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>{image}</div>
            )}
          </div>
          <div className="pd-strip">
            {controls}
            {!item.video && (
              <div className="pd-media-controls">
                <button
                  aria-label="Zoom out"
                  disabled={zoom === 1}
                  onClick={() => scale(zoomLevel(zoom - 0.5))}
                >
                  <ZoomOut />
                </button>
                <button aria-label="Reset zoom" disabled={zoom === 1} onClick={() => scale(1)}>
                  {zoom * 100}%
                </button>
                <button
                  aria-label="Zoom in"
                  disabled={zoom === 4}
                  onClick={() => scale(zoomLevel(zoom + 0.5))}
                >
                  <ZoomIn />
                </button>
              </div>
            )}
          </div>
          {thumbs}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
