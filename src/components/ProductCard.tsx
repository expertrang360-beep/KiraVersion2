import { Heart, Scale, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { prefetchProductBySlug } from '../lib/clientCache';
import type { Product } from '../types/commerce';
import { SmartImage } from './SmartImage';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
}

export function ProductCard({ product, compact = false }: ProductCardProps) {
  const {
    openProductModal,
    addToCart,
    wishlistIds,
    toggleWishlist,
    compareIds,
    toggleCompare,
    showToast,
    formatPrice,
  } = useStore();

  const isWishlisted = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const isOutOfStock = product.stock_status === 'outofstock';
  const primaryCategory = product.categories[0]?.name || 'Skincare';
  const primaryImage = product.images[0];

  const handleOpenProduct = (e: React.MouseEvent) => {
    e.preventDefault();
    openProductModal(product);
  };

  const handlePrefetch = () => {
    prefetchProductBySlug(product.slug);
  };

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    if (product.type === 'variable') {
      openProductModal(product);
      return;
    }
    try {
      await addToCart(product.id, 1, undefined, { product });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add item');
    }
  };

  const regularNum = Number(product.regular_price);
  const currentNum = Number(product.price);
  const discountPercent =
    product.on_sale && regularNum > 0 && currentNum > 0 && regularNum > currentNum
      ? Math.round(((regularNum - currentNum) / regularNum) * 100)
      : null;

  return (
    <article
      onMouseEnter={handlePrefetch}
      onFocus={handlePrefetch}
      className="group flex flex-col min-w-0 h-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
    >
      <div className="relative aspect-[4/3] w-full bg-[#F4F7FC] dark:bg-[#131C2E] overflow-hidden rounded-lg">
        <a
          href={`/product/${product.slug}`}
          onClick={handleOpenProduct}
          className="block w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        >
          <SmartImage
            src={primaryImage?.src}
            alt={primaryImage?.alt || product.name}
            className="w-full h-full object-cover"
          />
        </a>

        {discountPercent !== null ? (
          <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 bg-[#EF4444] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs tracking-wider uppercase tabular-nums">
            {discountPercent}% OFF
          </div>
        ) : product.on_sale ? (
          <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 bg-[#EF4444] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs tracking-wider uppercase">
            SALE
          </div>
        ) : null}

        <div className={`absolute top-2 right-2 flex items-center gap-1 ${compact ? '' : 'sm:top-3 sm:right-3 sm:gap-1.5'}`}>
          <button
            type="button"
            onClick={() => toggleCompare(product.id)}
            aria-label={isCompared ? `Remove ${product.name} from comparison` : `Compare ${product.name}`}
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${compact ? '' : 'sm:w-9 sm:h-9'} ${
              isCompared
                ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                : 'bg-[#FFFFFF]/90 dark:bg-[#0B111D]/85 text-[#172337] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#172337]'
            }`}
          >
            <Scale className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${compact ? '' : 'sm:w-9 sm:h-9'} ${
              isWishlisted
                ? 'bg-[#2370F4] dark:bg-[#60A5FA] text-[#FFFFFF] dark:text-[#0B111D]'
                : 'bg-[#FFFFFF]/90 dark:bg-[#0B111D]/85 text-[#172337] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#172337]'
            }`}
          >
            <Heart
              className="w-3.5 h-3.5 sm:w-4 sm:h-4"
              strokeWidth={1.6}
              fill={isWishlisted ? 'currentColor' : 'none'}
            />
          </button>
        </div>
      </div>

      <div className={`${compact ? 'pt-2.5 gap-2' : 'pt-3 sm:pt-4 gap-2.5 sm:gap-3'} flex-1 flex flex-col justify-between`}>
        <div className="min-w-0">
          {/* Unboxed clean metadata with typographic separator */}
          <div className={`flex items-center gap-1.5 uppercase text-[#526075] dark:text-[#94A3B8] truncate tracking-wide ${compact ? 'text-[10px]' : 'sm:gap-2 text-[11px] sm:text-xs'}`}>
            <span className="truncate">{primaryCategory}</span>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span
              className={`shrink-0 ${
                isOutOfStock
                  ? 'text-[#991B1B] dark:text-[#FCA5A5]'
                  : product.on_sale
                    ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                    : 'text-[#16A34A] dark:text-[#4ADE80] font-medium'
              }`}
            >
              {isOutOfStock ? 'Sold Out' : product.on_sale ? 'Sale' : 'In Stock'}
            </span>
          </div>

          <h3 className={`mt-1 font-sans font-medium text-[#172337] dark:text-[#F8FAFC] leading-snug line-clamp-2 ${compact ? 'text-xs sm:text-sm' : 'sm:mt-1.5 text-sm sm:text-base'}`}>
            <a
              href={`/product/${product.slug}`}
              onClick={handleOpenProduct}
              className="hover:text-[#2370F4] dark:hover:text-[#60A5FA] transition-colors"
            >
              {product.name}
            </a>
          </h3>

          {!compact && (
            <p className="hidden sm:line-clamp-2 mt-1 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
              {product.short_description}
            </p>
          )}
        </div>

        <div
          className={`pt-2 border-t border-[#E2E8F0] dark:border-[#25344D] ${
            compact
              ? 'flex flex-col gap-2'
              : 'flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3'
          }`}
        >
          <div className="flex items-baseline gap-1.5 sm:gap-2 tabular-nums min-w-0">
            <span className={`${compact ? 'text-sm' : 'text-sm sm:text-[15px]'} font-semibold text-[#172337] dark:text-[#F8FAFC] truncate`}>
              {formatPrice(product.price)}
            </span>
            {product.on_sale && product.regular_price && (
              <span className="text-[11px] sm:text-xs text-[#526075] dark:text-[#94A3B8] line-through truncate">
                {formatPrice(product.regular_price)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleQuickAdd}
            className={`${compact ? 'w-full py-2 px-2.5 text-[11px]' : 'w-full sm:w-auto px-3.5 py-2 text-[11px] sm:text-xs'} font-semibold rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-xs ${
              isOutOfStock
                ? 'bg-[#F4F7FC] dark:bg-[#131C2E] text-[#526075] dark:text-[#94A3B8] cursor-not-allowed'
                : 'bg-[#2370F4] hover:bg-[#1B5CD1] text-white active:scale-[0.98]'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isOutOfStock
                ? 'Sold Out'
                : product.type === 'variable'
                  ? 'Select Option'
                  : 'Add to Bag'}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
