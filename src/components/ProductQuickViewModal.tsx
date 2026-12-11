import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Heart,
  Minus,
  Plus,
  Scale,
  ShoppingBag,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  fetchProductDetailCached,
  getCacheEntry,
  getCachedProductBySlug,
  prefetchProductBySlug,
  type ProductDetailBundle,
} from '../lib/clientCache';
import type { Product, ProductReview } from '../types/commerce';
import { SmartImage } from './SmartImage';

export function ProductQuickViewModal() {
  const {
    quickViewSlug,
    quickViewPreview,
    openProductModal,
    closeProductModal,
    addToCart,
    buyNow,
    wishlistIds,
    toggleWishlist,
    compareIds,
    toggleCompare,
    navigate,
    showToast,
    formatPrice,
    recordProductView,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loadingFull, setLoadingFull] = useState(false);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    if (!quickViewSlug) {
      setProduct(null);
      setRelated([]);
      setReviews([]);
      return;
    }

    let cancelled = false;
    setActiveImageIdx(0);
    setQuantity(1);

    // 1. Instant synchronous read from memory / browser localStorage cache
    const cachedBundle = getCacheEntry<ProductDetailBundle>(`product-detail:${quickViewSlug}`);
    const instantProduct =
      quickViewPreview ||
      cachedBundle?.data?.product ||
      getCachedProductBySlug(quickViewSlug) ||
      null;

    if (instantProduct) {
      setProduct(instantProduct);
      setRelated(cachedBundle?.data?.related || []);
      setReviews(cachedBundle?.data?.reviews || []);
      recordProductView(instantProduct.id);

      const initialOpts: Record<string, string> = {};
      if (instantProduct.type === 'variable' && instantProduct.variations.length > 0) {
        for (const attr of instantProduct.variations[0].attributes) {
          initialOpts[attr.name] = attr.option;
        }
      }
      setSelectedOptions(initialOpts);
    } else {
      setProduct(null);
    }

    // 2. Hydrate full detail bundle (uses SWR cache if fresh, otherwise background fetch)
    setLoadingFull(!cachedBundle?.isFresh);
    fetchProductDetailCached(quickViewSlug, (fresh) => {
      if (cancelled || !fresh?.product) return;
      setProduct(fresh.product);
      setRelated(fresh.related || []);
      setReviews(fresh.reviews || []);
    })
      .then((bundle) => {
        if (cancelled || !bundle?.product) return;
        setProduct(bundle.product);
        setRelated(bundle.related || []);
        setReviews(bundle.reviews || []);
        recordProductView(bundle.product.id);

        setSelectedOptions((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const initialOpts: Record<string, string> = {};
          if (bundle.product.type === 'variable' && bundle.product.variations.length > 0) {
            for (const attr of bundle.product.variations[0].attributes) {
              initialOpts[attr.name] = attr.option;
            }
          }
          return initialOpts;
        });
      })
      .catch(() => null)
      .finally(() => {
        if (!cancelled) setLoadingFull(false);
      });

    return () => {
      cancelled = true;
    };
  }, [quickViewSlug, quickViewPreview, recordProductView]);

  useEffect(() => {
    if (!quickViewSlug) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeProductModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickViewSlug, closeProductModal]);

  const activeVariation = useMemo(() => {
    if (!product || product.type !== 'variable' || !product.variations.length) return null;
    return (
      product.variations.find((v) =>
        v.attributes.every((a) => {
          const matchKey = Object.keys(selectedOptions).find(
            (k) => k.toLowerCase() === a.name.toLowerCase()
          );
          if (!matchKey || !a.option) return true;
          return selectedOptions[matchKey]?.toLowerCase() === a.option.toLowerCase();
        })
      ) || product.variations[0]
    );
  }, [product, selectedOptions]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const base = [...product.images];
    if (
      activeVariation?.image?.src &&
      !base.some((img) => img.src === activeVariation.image?.src)
    ) {
      base.unshift(activeVariation.image);
    }
    return base;
  }, [product, activeVariation]);

  useEffect(() => {
    if (!activeVariation?.image?.src) return;
    const idx = galleryImages.findIndex((img) => img.src === activeVariation.image?.src);
    if (idx >= 0) setActiveImageIdx(idx);
  }, [activeVariation, galleryImages]);

  if (!quickViewSlug) return null;

  const displayPrice = activeVariation ? activeVariation.price : product?.price || '0';
  const displayRegular = activeVariation ? activeVariation.regular_price : product?.regular_price || '';
  const displayOnSale = activeVariation ? activeVariation.on_sale : Boolean(product?.on_sale);
  const displaySku = activeVariation?.sku || product?.sku || '';
  const displayStockStatus = activeVariation
    ? activeVariation.stock_status
    : product?.stock_status || 'instock';
  const isOutOfStock = displayStockStatus === 'outofstock';
  const isWishlisted = product ? wishlistIds.includes(product.id) : false;
  const isCompared = product ? compareIds.includes(product.id) : false;

  const handleAdd = async () => {
    if (!product || isOutOfStock) return;
    setAdding(true);
    try {
      await addToCart(product.id, quantity, activeVariation?.id, {
        openDrawer: true,
        product,
      });
      closeProductModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add item');
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = async () => {
    if (!product || isOutOfStock) return;
    setBuying(true);
    try {
      await buyNow(product, quantity, activeVariation?.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start order');
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6">
      <div
        aria-hidden="true"
        onClick={closeProductModal}
        className="fixed inset-0 bg-[#172337]/55 dark:bg-black/75 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={product ? product.name : 'Product details'}
        className="relative w-full max-w-4xl max-h-[92vh] bg-[#FFFFFF] dark:bg-[#0B111D] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Modal Header Bar */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between gap-4 bg-white/70 dark:bg-[#131C2E]/90">
          <div className="min-w-0 flex items-center gap-2 text-xs text-[#526075] dark:text-[#94A3B8] truncate">
            <span className="uppercase tracking-wider truncate">
              {product?.categories[0]?.name || 'Skincare Formulation'}
            </span>
            {displaySku && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">SKU {displaySku}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {product && (
              <button
                type="button"
                onClick={() => navigate(`/product/${product.slug}`)}
                className="hidden sm:inline-flex items-center gap-1 text-xs text-[#2370F4] dark:text-[#60A5FA] hover:underline px-2 py-1"
              >
                <span>Full Page</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={closeProductModal}
              aria-label="Close product modal"
              className="p-1.5 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC] rounded-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-8">
          {!product ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 animate-pulse">
              <div className="md:col-span-6 aspect-[4/3] bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl" />
              <div className="md:col-span-6 space-y-4">
                <div className="h-7 w-3/4 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                <div className="h-6 w-1/3 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                <div className="h-20 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-7 items-start">
                {/* Gallery */}
                <div className="md:col-span-6 space-y-3">
                  <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E]">
                    <SmartImage
                      src={galleryImages[activeImageIdx]?.src}
                      alt={galleryImages[activeImageIdx]?.alt || product.name}
                      loading="eager"
                      fetchPriority="high"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {galleryImages.length > 1 && (
                    <div className="grid grid-cols-4 gap-2.5">
                      {galleryImages.slice(0, 4).map((img, idx) => (
                        <button
                          key={`${img.id}-${idx}`}
                          type="button"
                          onClick={() => setActiveImageIdx(idx)}
                          className={`aspect-[4/3] rounded-md overflow-hidden border transition-colors ${
                            activeImageIdx === idx
                              ? 'border-[#172337] dark:border-[#F8FAFC]'
                              : 'border-[#E2E8F0] dark:border-[#25344D] opacity-75 hover:opacity-100'
                          }`}
                        >
                          <SmartImage src={img.src} alt={img.alt || product.name} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Purchase Details */}
                <div className="md:col-span-6 space-y-5">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl text-[#172337] dark:text-[#F8FAFC] leading-tight">
                      {product.name}
                    </h2>

                    <div className="mt-2.5 flex items-center justify-between gap-4">
                      <div className="flex items-baseline gap-2.5 tabular-nums">
                        <span className="text-xl font-semibold text-[#172337] dark:text-[#F8FAFC]">
                          {formatPrice(displayPrice)}
                        </span>
                        {displayOnSale && displayRegular && (
                          <span className="text-sm text-[#526075] dark:text-[#94A3B8] line-through">
                            {formatPrice(displayRegular)}
                          </span>
                        )}
                      </div>

                      {(reviews.length > 0 || product.rating_count > 0) && (
                        <div className="flex items-center gap-1 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                          <Star className="w-3.5 h-3.5 text-[#2370F4] dark:text-[#60A5FA]" fill="currentColor" />
                          <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                            {product.average_rating}
                          </span>
                          <span>({reviews.length || product.rating_count})</span>
                        </div>
                      )}
                    </div>

                    {product.short_description && (
                      <p className="mt-3 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                        {product.short_description}
                      </p>
                    )}
                  </div>

                  {/* Variable Attributes */}
                  {product.type === 'variable' &&
                    product.attributes
                      .filter((a) => a.variation)
                      .map((attr) => (
                        <div
                          key={attr.name}
                          className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-[#25344D]"
                        >
                          <span className="block text-xs font-medium uppercase tracking-wide text-[#526075] dark:text-[#94A3B8]">
                            {attr.name}:{' '}
                            <span className="text-[#172337] dark:text-[#F8FAFC]">
                              {selectedOptions[attr.name]}
                            </span>
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {attr.options.map((opt) => {
                              const selected = selectedOptions[attr.name] === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setSelectedOptions((prev) => ({ ...prev, [attr.name]: opt }))
                                  }
                                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                                    selected
                                      ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] border-[#172337] dark:border-[#F8FAFC]'
                                      : 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#25344D] hover:border-[#172337] dark:hover:border-[#F8FAFC]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                  {/* Quantity & Dual Actions (Add to Bag + Instant Order Modal) */}
                  <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-3">
                    <div className="flex items-stretch gap-2.5">
                      <div className="inline-flex items-center border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md">
                        <button
                          type="button"
                          disabled={isOutOfStock || quantity <= 1}
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          aria-label="Decrease quantity"
                          className="w-9 h-11 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] disabled:opacity-40"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-medium tabular-nums text-[#172337] dark:text-[#F8FAFC]">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                          aria-label="Increase quantity"
                          className="w-9 h-11 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isOutOfStock || adding || buying}
                        onClick={handleAdd}
                        className="flex-1 h-11 px-4 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-xs sm:text-sm font-medium rounded-md hover:bg-white dark:hover:bg-[#172337] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>{isOutOfStock ? 'Sold Out' : adding ? 'Adding...' : 'Add to Bag'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isOutOfStock || buying}
                      onClick={handleBuyNow}
                      className="w-full h-11 px-5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs sm:text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                    >
                      <Zap className="w-4 h-4" />
                      <span>{buying ? 'Preparing Order...' : 'Order Now in Modal'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                      <button
                        type="button"
                        onClick={() => toggleWishlist(product.id)}
                        className="inline-flex items-center gap-1.5 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                      >
                        <Heart className="w-3.5 h-3.5" fill={isWishlisted ? 'currentColor' : 'none'} />
                        <span>{isWishlisted ? 'Saved to Wishlist' : 'Save to Wishlist'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompare(product.id)}
                        className="inline-flex items-center gap-1.5 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        <span>{isCompared ? 'In Comparison' : 'Compare'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${product.slug}`)}
                        className="sm:hidden inline-flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA]"
                      >
                        <span>Full Details</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Shipping Weight & Formula Info */}
                  <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8] space-y-2">
                    <p>
                      {product.virtual ? (
                        <strong className="text-[#172337] dark:text-[#F8FAFC]">
                          Digital item — no physical shipping required.
                        </strong>
                      ) : (
                        <>
                          Shipping rates are calculated live at checkout via WooCommerce
                          {product.formatted_weight ? ` · Package weight: ${product.formatted_weight}` : ''}.
                        </>
                      )}
                    </p>
                    {product.ingredients && (
                      <p>
                        <strong className="text-[#172337] dark:text-[#F8FAFC]">Ingredients:</strong>{' '}
                        {product.ingredients}
                      </p>
                    )}
                    {product.usage_instructions && (
                      <p>
                        <strong className="text-[#172337] dark:text-[#F8FAFC]">How to use:</strong>{' '}
                        {product.usage_instructions}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Hydrated Customer Reviews Snapshot */}
              {reviews.length > 0 && (
                <div className="pt-5 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
                      Customer Reviews ({reviews.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${product.slug}`)}
                      className="text-xs underline text-[#2370F4] dark:text-[#60A5FA]"
                    >
                      Read all &amp; write review
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {reviews.slice(0, 2).map((rev) => (
                      <div
                        key={rev.id}
                        className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA]">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className="w-3 h-3"
                              fill={i < rev.rating ? 'currentColor' : 'none'}
                            />
                          ))}
                        </div>
                        <p className="text-[#172337] dark:text-[#F8FAFC] line-clamp-2">{rev.review}</p>
                        <p className="text-[#526075] dark:text-[#94A3B8]">{rev.reviewer}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* In-Modal Pairs Well With Navigation */}
              {related.length > 0 && (
                <div className="pt-5 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
                    Pairs Well With
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {related.slice(0, 3).map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onMouseEnter={() => prefetchProductBySlug(rel.slug)}
                        onClick={() => openProductModal(rel)}
                        className="flex items-center gap-3 p-2.5 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg text-left hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors"
                      >
                        <div className="w-14 h-14 rounded-md overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] shrink-0">
                          <SmartImage src={rel.images[0]?.src} alt={rel.name} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#172337] dark:text-[#F8FAFC] line-clamp-2">
                            {rel.name}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-[#2370F4] dark:text-[#60A5FA] tabular-nums">
                            {formatPrice(rel.price)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {loadingFull && !reviews.length && !related.length && (
                <p className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
                  Syncing reviews &amp; pairings...
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
