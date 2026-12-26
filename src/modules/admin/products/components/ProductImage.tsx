import { useEffect, useState } from 'react';
import { resolveProductImage } from '../utils/product-media';

export function ProductImage({
  src,
  alt,
  className,
  spriteIndex,
  dataZoom,
}: {
  src?: string;
  alt: string;
  className?: string;
  spriteIndex?: number;
  dataZoom?: number;
}) {
  const [resolved, setResolved] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    if (!src) {
      setResolved('');
      return;
    }
    void resolveProductImage(src)
      .then((value) => {
        if (!active) {
          if (value.startsWith('blob:')) URL.revokeObjectURL(value);
          return;
        }
        objectUrl = value.startsWith('blob:') ? value : '';
        setResolved(value);
      })
      .catch(() => setResolved(''));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);
  if (!resolved)
    return (
      <span
        className={[className, spriteIndex !== undefined ? 'product-sprite' : '']
          .filter(Boolean)
          .join(' ')}
        role="img"
        aria-label={alt}
        data-sprite-index={spriteIndex}
        data-zoom={dataZoom}
      />
    );
  return <img src={resolved} alt={alt} className={className} data-zoom={dataZoom} />;
}
