import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogPanel } from '@/components/ui/dialog';
import { ProductImage } from './ProductImage';

export type GalleryImage = { id: string; src: string; alt: string };

export function ProductImageGallery({
  images,
  name,
  spriteIndex,
  preferredSrc,
}: {
  images: GalleryImage[];
  name: string;
  spriteIndex: number;
  preferredSrc?: string | null;
}) {
  const [selectedSrc, setSelectedSrc] = useState<string>();
  const [viewerOpen, setViewerOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const currentSrc = selectedSrc ?? preferredSrc ?? images[0]?.src ?? '';
  const currentImage = images.find((item) => item.src === currentSrc);
  const currentAlt = currentImage?.alt || name;
  const viewerImages = images.length ? images : [{ id: 'fallback', src: '', alt: name }];
  const currentIndex = Math.max(0, viewerImages.findIndex((item) => item.src === currentSrc));

  useEffect(() => {
    setSelectedSrc(undefined);
  }, [preferredSrc]);

  function moveImage(offset: number) {
    if (viewerImages.length < 2) return;
    const next = (currentIndex + offset + viewerImages.length) % viewerImages.length;
    setSelectedSrc(viewerImages[next].src);
    setZoom(1);
  }

  function showViewer() {
    setZoom(1);
    setViewerOpen(true);
  }

  return (
    <div className="product-gallery">
      <button
        type="button"
        className="product-gallery-main"
        onClick={showViewer}
        aria-label="Open enlarged product image"
      >
        <ProductImage
          className="product-gallery-image"
          src={currentSrc || undefined}
          alt={currentAlt}
          spriteIndex={spriteIndex}
        />
        <span className="product-gallery-expand" aria-hidden="true"><Maximize2 /></span>
      </button>
      {images.length > 1 && (
        <div className="product-gallery-thumbnails" aria-label="Product images">
          {images.map((item) => (
            <button
              type="button"
              key={item.id}
              className={item.src === currentSrc ? 'selected' : ''}
              aria-label={'View image: ' + (item.alt || name)}
              aria-pressed={item.src === currentSrc}
              onClick={() => {
                setSelectedSrc(item.src);
                showViewer();
              }}
            >
              <ProductImage src={item.src} alt={item.alt || name} />
            </button>
          ))}
        </div>
      )}
      <DialogPanel
        open={viewerOpen}
        onOpenChange={(open) => {
          setViewerOpen(open);
          if (!open) setZoom(1);
        }}
        title={currentAlt}
        description={viewerImages.length > 1 ? `Image ${currentIndex + 1} of ${viewerImages.length}` : 'Product image'}
        className="product-image-viewer"
      >
        <div className="product-image-viewer-stage">
          {viewerImages.length > 1 && (
            <Button
              variant="outline"
              size="icon"
              className="product-image-viewer-prev"
              aria-label="Previous image"
              onClick={() => moveImage(-1)}
            >
              <ChevronLeft />
            </Button>
          )}
          <div className="product-image-viewer-frame">
            <ProductImage
              className={'product-image-viewer-image' + (zoom > 1 ? ' zoomed' : '')}
              src={currentSrc || undefined}
              alt={currentAlt}
              spriteIndex={spriteIndex}
              dataZoom={zoom}
            />
          </div>
          {viewerImages.length > 1 && (
            <Button
              variant="outline"
              size="icon"
              className="product-image-viewer-next"
              aria-label="Next image"
              onClick={() => moveImage(1)}
            >
              <ChevronRight />
            </Button>
          )}
        </div>
        <div className="product-image-viewer-controls">
          <Button
            variant="outline"
            size="sm"
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => setZoom((value) => Math.max(1, value - 0.5))}
          >
            <ZoomOut />
          </Button>
          <span>{Math.round(zoom * 100)}%</span>
          <Button
            variant="outline"
            size="sm"
            aria-label="Zoom in"
            disabled={zoom >= 3}
            onClick={() => setZoom((value) => Math.min(3, value + 0.5))}
          >
            <ZoomIn />
          </Button>
        </div>
      </DialogPanel>
    </div>
  );
}
