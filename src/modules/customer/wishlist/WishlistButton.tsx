import { Heart, LoaderCircle } from 'lucide-react';
import { useWishlistItem } from './useWishlist';
export function WishlistButton({
  productId,
  variantId,
  name,
  disabled = false,
}: {
  productId?: string;
  variantId?: string;
  name: string;
  disabled?: boolean;
}) {
  const state = useWishlistItem({ productId: productId || '', variantId });
  const label =
    (state.saved ? 'Remove ' : 'Save ') +
    name +
    (variantId ? ' · selected variant' : ' · product') +
    (state.saved ? ' from wishlist' : ' to wishlist');
  return (
    <button
      type="button"
      title={label}
      className="wl-heart"
      aria-label={label}
      aria-pressed={!!state.saved}
      aria-busy={state.loading}
      disabled={!productId || state.disabled || (disabled && !state.saved)}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        state.toggle();
      }}
    >
      {state.loading ? (
        <LoaderCircle className="sf-spin" size={19} />
      ) : (
        <Heart size={20} fill={state.saved ? 'currentColor' : 'none'} />
      )}
    </button>
  );
}
