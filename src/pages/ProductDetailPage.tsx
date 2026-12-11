import { useEffect, useMemo, useState } from 'react';
import { Check, Heart, Minus, Plus, Scale, Share2, ShoppingBag, Star } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import {
  fetchProductDetailCached,
  getCacheEntry,
  getCachedProductBySlug,
  type ProductDetailBundle,
} from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { applyPageSeo, buildProductJsonLd } from '../lib/seo';
import type { Product, ProductReview } from '../types/commerce';

export function ProductDetailPage({ slug }: { slug: string }) {
  const {
    customer,
    navigate,
    addToCart,
    buyNow,
    wishlistIds,
    toggleWishlist,
    compareIds,
    toggleCompare,
    showToast,
    formatPrice,
    recordProductView,
  } = useStore();

  const initialBundle = getCacheEntry<ProductDetailBundle>(`product-detail:${slug}`)?.data;
  const initialProduct = initialBundle?.product || getCachedProductBySlug(slug);

  const [product, setProduct] = useState<Product | null>(initialProduct);
  const [related, setRelated] = useState<Product[]>(initialBundle?.related || []);
  const [reviews, setReviews] = useState<ProductReview[]>(initialBundle?.reviews || []);
  const [loading, setLoading] = useState(!initialProduct);
  const [error, setError] = useState<string | null>(null);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  const [reviewerName, setReviewerName] = useState('');
  const [reviewerEmail, setReviewerEmail] = useState('');
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [starFilter, setStarFilter] = useState<number | null>(null);

  useEffect(() => {
    if (customer) {
      setReviewerName((v) => v || `${customer.first_name} ${customer.last_name}`.trim());
      setReviewerEmail((v) => v || customer.email || '');
    }
  }, [customer]);

  useEffect(() => {
    let cancelled = false;
    const cachedBundle = getCacheEntry<ProductDetailBundle>(`product-detail:${slug}`)?.data;
    const cachedSummary = cachedBundle?.product || getCachedProductBySlug(slug);

    setError(null);
    setActiveImageIdx(0);
    setQuantity(1);

    if (cachedSummary) {
      setProduct(cachedSummary);
      setRelated(cachedBundle?.related || []);
      setReviews(cachedBundle?.reviews || []);
      setLoading(false);
      recordProductView(cachedSummary.id);
      const initialOpts: Record<string, string> = {};
      if (cachedSummary.type === 'variable' && cachedSummary.variations.length > 0) {
        for (const attr of cachedSummary.variations[0].attributes) {
          initialOpts[attr.name] = attr.option;
        }
      }
      setSelectedOptions(initialOpts);
    } else {
      setProduct(null);
      setRelated([]);
      setReviews([]);
      setLoading(true);
    }

    const applyBundle = (res: ProductDetailBundle) => {
      if (cancelled) return;
      setProduct(res.product);
      setRelated(res.related || []);
      setReviews(res.reviews || []);
      recordProductView(res.product.id);

      setSelectedOptions((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const initialOpts: Record<string, string> = {};
        if (res.product.type === 'variable' && res.product.variations.length > 0) {
          for (const attr of res.product.variations[0].attributes) {
            initialOpts[attr.name] = attr.option;
          }
        }
        return initialOpts;
      });

      const siteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin;
      applyPageSeo({
        title: `${res.product.name} – Kira Secret Skincare`,
        description: res.product.short_description || res.product.name,
        canonicalPath: `/product/${res.product.slug}`,
        ogType: 'product',
        image: res.product.images[0]?.src,
        jsonLd: buildProductJsonLd(res.product, siteUrl, res.reviews || []),
      });
    };

    fetchProductDetailCached(slug, applyBundle)
      .then((res) => {
        applyBundle(res);
      })
      .catch((err) => {
        if (!cancelled && !cachedSummary) {
          setError(err instanceof Error ? err.message : 'Product unavailable');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, recordProductView]);

  const [copiedLink, setCopiedLink] = useState(false);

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

  const descriptionParagraphs = useMemo(() => {
    if (!product) return [];
    const raw = product.description || product.short_description || '';
    if (!raw.trim()) return [];
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    const blocks = (doc.body.textContent || '')
      .split(/\n{2,}|(?:\r?\n)/)
      .map((line) => line.trim())
      .filter(Boolean);
    return blocks.length ? blocks : [product.short_description].filter(Boolean);
  }, [product]);

  const ratingStats = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of reviews) {
      const clamped = Math.min(5, Math.max(1, Math.round(r.rating)));
      counts[clamped] += 1;
    }
    const totalReviews = reviews.length;
    const avg =
      totalReviews > 0
        ? (reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1)
        : product?.average_rating || '0.0';
    return { counts, totalReviews, avg };
  }, [reviews, product?.average_rating]);

  const filteredReviews = useMemo(() => {
    if (starFilter === null) return reviews;
    return reviews.filter((r) => Math.round(r.rating) === starFilter);
  }, [reviews, starFilter]);

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-12 animate-pulse">
        <div className="lg:col-span-7 aspect-[4/3] bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl" />
        <div className="lg:col-span-5 space-y-4">
          <div className="h-8 w-3/4 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
          <div className="h-6 w-1/3 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
          <div className="h-24 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">Product Unavailable</h1>
        <p className="mt-3 text-sm text-[#526075] dark:text-[#94A3B8]">
          {error || 'This formulation could not be found.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm rounded-md"
        >
          Return to Shop
        </button>
      </div>
    );
  }

  const displayPrice = activeVariation ? activeVariation.price : product.price;
  const displayRegular = activeVariation ? activeVariation.regular_price : product.regular_price;
  const displayOnSale = activeVariation ? activeVariation.on_sale : product.on_sale;
  const displaySku = activeVariation?.sku || product.sku;
  const displayStockStatus = activeVariation ? activeVariation.stock_status : product.stock_status;
  const displayStockQty = activeVariation ? activeVariation.stock_quantity : product.stock_quantity;
  const displayWeight = activeVariation?.weight
    ? `${activeVariation.weight} kg`
    : product.formatted_weight || (product.weight ? `${product.weight} kg` : '');
  const activeVarDims = activeVariation?.dimensions;
  const displayDimensions =
    activeVarDims && activeVarDims.length && activeVarDims.width && activeVarDims.height
      ? `${activeVarDims.length} × ${activeVarDims.width} × ${activeVarDims.height} cm`
      : product.formatted_dimensions ||
        (product.dimensions?.length && product.dimensions?.width && product.dimensions?.height
          ? `${product.dimensions.length} × ${product.dimensions.width} × ${product.dimensions.height} cm`
          : '');
  const isVirtualProduct = Boolean(
    activeVariation?.virtual ?? product.virtual ?? (product.shipping_required === false)
  );
  const isOutOfStock = displayStockStatus === 'outofstock';
  const isWishlisted = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);

  const handleAddToCart = async () => {
    if (isOutOfStock) return;
    setAdding(true);
    try {
      await addToCart(product.id, quantity, activeVariation?.id, { product });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add item to bag');
    } finally {
      setAdding(false);
    }
  };

  const handleOrderNow = async () => {
    if (isOutOfStock) return;
    try {
      await buyNow(product, quantity, activeVariation?.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start order');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    setReviewNotice(null);
    setReviewError(null);
    try {
      const res = await apiRequest<{ review: ProductReview; message: string }>('/api/reviews', {
        method: 'POST',
        body: {
          productId: product.id,
          reviewer: reviewerName,
          reviewerEmail,
          review: reviewText,
          rating,
        },
      });
      if (!customer) {
        setReviewerName('');
        setReviewerEmail('');
      }
      setReviewText('');
      setRating(5);
      setReviewNotice(res.message);
      showToast(res.message);
      if (res.review.status === 'approved') {
        setReviews((prev) => [res.review, ...prev]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit review';
      setReviewError(msg);
      showToast(msg);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="pb-20 sm:pb-12">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-[#526075] dark:text-[#94A3B8] flex items-center gap-2 mb-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="hover:text-[#172337] dark:hover:text-[#F8FAFC]"
          >
            Home
          </a>
          <span aria-hidden="true">/</span>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              navigate('/shop');
            }}
            className="hover:text-[#172337] dark:hover:text-[#F8FAFC]"
          >
            Shop
          </a>
          {product.categories[0] && (
            <>
              <span aria-hidden="true">/</span>
              <a
                href={`/product-category/${product.categories[0].slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/product-category/${product.categories[0].slug}`);
                }}
                className="hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                {product.categories[0].name}
              </a>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span className="text-[#172337] dark:text-[#F8FAFC] truncate">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left: Gallery */}
          <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-24">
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
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
                {galleryImages.map((img, idx) => (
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

          {/* Right: Contiguous Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
                <span>{product.categories[0]?.name || 'Skincare'}</span>
                {displaySku && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">SKU {displaySku}</span>
                  </>
                )}
              </div>

              <h1 className="mt-2 font-display text-3xl sm:text-4xl text-[#172337] dark:text-[#F8FAFC] leading-tight">
                {product.name}
              </h1>

              <div className="mt-3 flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-3 tabular-nums">
                  <span className="text-2xl font-semibold text-[#172337] dark:text-[#F8FAFC]">
                    {formatPrice(displayPrice)}
                  </span>
                  {displayOnSale && displayRegular && (
                    <span className="text-sm text-[#526075] dark:text-[#94A3B8] line-through">
                      {formatPrice(displayRegular)}
                    </span>
                  )}
                </div>

                {product.rating_count > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                    <Star className="w-4 h-4 text-[#2370F4] dark:text-[#60A5FA]" fill="currentColor" />
                    <span className="font-medium text-[#172337] dark:text-[#F8FAFC]">
                      {product.average_rating}
                    </span>
                    <span>({product.rating_count})</span>
                  </div>
                )}
              </div>

              <p className="mt-4 text-sm sm:text-base text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                {product.short_description}
              </p>
            </div>

            {/* Variation Selectors */}
            {product.type === 'variable' &&
              product.attributes
                .filter((a) => a.variation)
                .map((attr) => (
                  <div key={attr.name} className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#25344D]">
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
                            className={`px-4 py-2 text-xs font-medium rounded-md border transition-colors ${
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

            {/* Stock & Quantity + Buy Actions */}
            <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-4">
              <div className="text-xs font-medium">
                {isOutOfStock ? (
                  <span className="text-[#991B1B] dark:text-[#FCA5A5]">Currently out of stock</span>
                ) : (
                  <span className="text-[#526075] dark:text-[#94A3B8]">
                    In stock
                    {displayStockQty !== null ? ` · ${displayStockQty} available` : ''}
                  </span>
                )}
              </div>

              <div className="flex items-stretch gap-3">
                <div className="inline-flex items-center border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md">
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-10 h-12 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] disabled:opacity-40"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-medium tabular-nums text-[#172337] dark:text-[#F8FAFC]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    aria-label="Increase quantity"
                    className="w-10 h-12 flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isOutOfStock || adding}
                  onClick={handleAddToCart}
                  className="flex-1 h-12 px-5 bg-[#2370F4] hover:bg-[#1B5CD1] text-white text-sm font-semibold rounded-md shadow-xs disabled:bg-[#E2E8F0] dark:disabled:bg-[#25344D] disabled:text-[#526075] dark:disabled:text-[#94A3B8] transition-colors flex items-center justify-center gap-2 active:scale-[0.98]"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{isOutOfStock ? 'Out of Stock' : adding ? 'Adding...' : 'Add to Bag'}</span>
                </button>
              </div>

              {!isOutOfStock && (
                <button
                  type="button"
                  onClick={handleOrderNow}
                  className="w-full h-11 px-6 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] hover:bg-[#172337] hover:text-[#FFFFFF] dark:hover:bg-[#F8FAFC] dark:hover:text-[#0B111D] text-sm font-semibold rounded-md transition-colors"
                >
                  Order Now in Quick Checkout
                </button>
              )}

              {/* Nigerian Reassurance Highlights */}
              <div className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-3.5 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-[#172337] dark:text-[#F8FAFC] font-semibold">
                  <span className="text-base leading-none">🚚</span>
                  <span>Lagos Same/Next-Day &amp; Nationwide Waybill</span>
                </div>
                <p className="text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  Fast dispatch to Lagos, Abuja, Port Harcourt, and all 36 states. Diaspora delivery available at checkout.
                </p>
                <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between text-[11px] text-[#526075] dark:text-[#94A3B8]">
                  <span>💳 Nomba Card/Transfer &amp; Access/UBA</span>
                  <span>🌿 100% Original Products</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  <Heart
                    className="w-4 h-4"
                    fill={isWishlisted ? 'currentColor' : 'none'}
                  />
                  <span>{isWishlisted ? 'Saved to Wishlist' : 'Save to Wishlist'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleCompare(product.id)}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  <Scale className="w-4 h-4" />
                  <span>{isCompared ? 'In Comparison' : 'Compare Formula'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.href).catch(() => null);
                    setCopiedLink(true);
                    showToast('Product link copied');
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLink ? 'Copied' : 'Share'}</span>
                </button>
              </div>
            </div>

            {/* Product Details */}
            <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-5 text-sm">
              <div>
                <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
                  Description
                </h2>
                <div className="mt-2 space-y-2.5 text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  {descriptionParagraphs.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </div>

              {(product.attributes.filter((a) => a.visible && !a.variation && a.options.length > 0).length > 0 ||
                Boolean(displayWeight) ||
                Boolean(displayDimensions)) && (
                <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D]">
                  <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
                    Specifications
                  </h2>
                  <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                    {displayWeight && (
                      <div className="flex justify-between gap-2 py-1 border-b border-[#E2E8F0]/60 dark:border-[#25344D]">
                        <dt className="text-[#526075] dark:text-[#94A3B8]">Weight</dt>
                        <dd className="font-medium text-[#172337] dark:text-[#F8FAFC] text-right tabular-nums">
                          {displayWeight}
                        </dd>
                      </div>
                    )}
                    {displayDimensions && (
                      <div className="flex justify-between gap-2 py-1 border-b border-[#E2E8F0]/60 dark:border-[#25344D]">
                        <dt className="text-[#526075] dark:text-[#94A3B8]">Dimensions</dt>
                        <dd className="font-medium text-[#172337] dark:text-[#F8FAFC] text-right tabular-nums">
                          {displayDimensions}
                        </dd>
                      </div>
                    )}
                    {product.attributes
                      .filter((a) => a.visible && !a.variation && a.options.length > 0)
                      .map((attr) => (
                        <div
                          key={attr.name}
                          className="flex justify-between gap-2 py-1 border-b border-[#E2E8F0]/60 dark:border-[#25344D]"
                        >
                          <dt className="text-[#526075] dark:text-[#94A3B8]">{attr.name}</dt>
                          <dd className="font-medium text-[#172337] dark:text-[#F8FAFC] text-right">
                            {attr.options.join(', ')}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </div>
              )}

              {product.ingredients && (
                <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D]">
                  <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
                    Ingredients
                  </h2>
                  <p className="mt-2 text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                    {product.ingredients}
                  </p>
                </div>
              )}

              {product.usage_instructions && (
                <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D]">
                  <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
                    How to Use
                  </h2>
                  <p className="mt-2 text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                    {product.usage_instructions}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D]">
                <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#172337] dark:text-[#F8FAFC]">
                  Shipping &amp; Dispatch
                </h2>
                <p className="mt-2 text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  {isVirtualProduct
                    ? 'Digital product — no physical shipping is required.'
                    : product.shipping_info ||
                      'Live shipping options and delivery fees are calculated by WooCommerce at cart and checkout based on your delivery destination and total parcel weight.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
                  Customer Feedback
                </p>
                <h2 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
                  Reviews ({reviews.length})
                </h2>
              </div>
              {starFilter !== null && (
                <button
                  type="button"
                  onClick={() => setStarFilter(null)}
                  className="text-xs underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  Showing {starFilter}-star reviews · Show all
                </button>
              )}
            </div>

            {reviews.length > 0 && (
              <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                <div className="sm:col-span-4 text-center sm:text-left sm:border-r sm:border-[#E2E8F0] dark:sm:border-[#25344D] sm:pr-5">
                  <p className="font-display text-4xl text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                    {ratingStats.avg}
                  </p>
                  <div className="mt-1 flex items-center justify-center sm:justify-start gap-1 text-[#2370F4] dark:text-[#60A5FA]">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className="w-3.5 h-3.5"
                        fill={idx < Math.round(Number(ratingStats.avg)) ? 'currentColor' : 'none'}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                    Based on {ratingStats.totalReviews} {ratingStats.totalReviews === 1 ? 'review' : 'reviews'}
                  </p>
                </div>

                <div className="sm:col-span-8 space-y-1.5">
                  {[5, 4, 3, 2, 1].map((stars) => {
                    const count = ratingStats.counts[stars] || 0;
                    const pct =
                      ratingStats.totalReviews > 0
                        ? Math.round((count / ratingStats.totalReviews) * 100)
                        : 0;
                    const active = starFilter === stars;
                    return (
                      <button
                        key={stars}
                        type="button"
                        onClick={() => setStarFilter(active ? null : stars)}
                        className={`w-full flex items-center gap-3 text-xs rounded px-1.5 py-0.5 transition-colors ${
                          active
                            ? 'bg-[#F4F7FC] dark:bg-[#131C2E] text-[#172337] dark:text-[#F8FAFC] font-medium'
                            : 'text-[#526075] dark:text-[#94A3B8] hover:bg-[#F4F7FC]/60 dark:hover:bg-[#131C2E]/60'
                        }`}
                      >
                        <span className="w-10 text-left tabular-nums shrink-0">{stars} star</span>
                        <div className="flex-1 h-2 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#2370F4] dark:bg-[#60A5FA]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-8 text-right tabular-nums shrink-0">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {reviews.length === 0 ? (
              <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
                No published reviews for this formulation yet. Share your experience using the form.
              </p>
            ) : filteredReviews.length === 0 ? (
              <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
                No {starFilter}-star reviews yet.{' '}
                <button
                  type="button"
                  onClick={() => setStarFilter(null)}
                  className="underline text-[#2370F4] dark:text-[#60A5FA]"
                >
                  View all reviews
                </button>
              </p>
            ) : (
              <div className="space-y-4">
                {filteredReviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs text-[#526075] dark:text-[#94A3B8]">
                      <div
                        className="flex items-center gap-1 text-[#2370F4] dark:text-[#60A5FA]"
                        aria-label={`${rev.rating} out of 5 stars`}
                      >
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className="w-3.5 h-3.5"
                            fill={idx < rev.rating ? 'currentColor' : 'none'}
                          />
                        ))}
                      </div>
                      <span>{formatDateShort(rev.date_created)}</span>
                    </div>
                    <p className="text-sm text-[#172337] dark:text-[#F8FAFC] leading-relaxed">{rev.review}</p>
                    <p className="text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                      {rev.reviewer} {rev.verified ? '· Verified Purchase' : ''}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <form
              onSubmit={handleReviewSubmit}
              className="bg-[#F4F7FC]/70 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-6 space-y-4"
            >
              <h3 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">Write a Review</h3>
              {reviewNotice && (
                <div
                  role="status"
                  className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] text-[#172337] dark:text-[#F8FAFC] text-xs p-3 rounded-md"
                >
                  {reviewNotice}
                </div>
              )}
              {reviewError && (
                <div
                  role="alert"
                  className="bg-[#FEF2F2] dark:bg-[#451A1A] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] text-xs p-3 rounded-md"
                >
                  {reviewError}
                </div>
              )}
              <div className="space-y-1">
                <span id="review-rating-label" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                  Rating
                </span>
                <div
                  className="flex items-center gap-1"
                  role="radiogroup"
                  aria-labelledby="review-rating-label"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={rating === n}
                      onClick={() => setRating(n)}
                      aria-label={`Rate ${n} ${n === 1 ? 'star' : 'stars'}`}
                      className="p-1 text-[#2370F4] dark:text-[#60A5FA]"
                    >
                      <Star className="w-5 h-5" fill={n <= rating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="review-name" className="sr-only">
                    Your name
                  </label>
                  <input
                    id="review-name"
                    type="text"
                    required
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="Your name"
                    className="w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label htmlFor="review-email" className="sr-only">
                    Your email
                  </label>
                  <input
                    id="review-email"
                    type="email"
                    required
                    value={reviewerEmail}
                    onChange={(e) => setReviewerEmail(e.target.value)}
                    placeholder="Your email"
                    className="w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="review-text" className="sr-only">
                  Your review
                </label>
                <textarea
                  id="review-text"
                  required
                  rows={4}
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="Share your thoughts on texture, hydration, and results..."
                  className="w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors disabled:opacity-60"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E2E8F0] dark:border-[#25344D]">
          <h2 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] mb-8">Pairs Well With</h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-8">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Purchase Bar (<= 15% viewport height) */}
      <div className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-[#FFFFFF]/95 dark:bg-[#0B111D]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#25344D] px-4 py-2.5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#172337] dark:text-[#F8FAFC] truncate">{product.name}</p>
          <p className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums">
            {formatPrice(displayPrice)}
          </p>
        </div>
        <button
          type="button"
          disabled={isOutOfStock || adding}
          onClick={handleAddToCart}
          className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md whitespace-nowrap shrink-0"
        >
          {isOutOfStock ? 'Sold Out' : adding ? 'Adding...' : 'Add to Bag'}
        </button>
      </div>
    </div>
  );
}
