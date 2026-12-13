import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Shuffle,
  Star,
} from 'lucide-react';
import { formatDateShort } from '../lib/format';
import type { ProductReview } from '../types/commerce';
import { SmartImage } from './SmartImage';

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function CommunityReviewsSlider({
  reviews,
  loading,
  onNavigate,
}: {
  reviews: ProductReview[];
  loading: boolean;
  onNavigate: (path: string) => void;
}) {
  const verifiedSignature = useMemo(
    () => reviews.map((r) => r.id).sort((a, b) => a - b).join(','),
    [reviews]
  );

  const [orderedReviews, setOrderedReviews] = useState<ProductReview[]>(() =>
    shuffleArray(reviews)
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    setOrderedReviews(shuffleArray(reviews));
    setActiveIndex(0);
  }, [verifiedSignature]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const total = orderedReviews.length;
  const safeIndex = total > 0 ? ((activeIndex % total) + total) % total : 0;

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const handleShuffle = useCallback(() => {
    if (total <= 1) return;
    setOrderedReviews((prev) => {
      const currentId = prev[safeIndex]?.id;
      let next = shuffleArray(prev);
      if (next.length > 1 && next[0]?.id === currentId) {
        const first = next[0];
        next = [...next.slice(1), first];
      }
      return next;
    });
    setActiveIndex(0);
  }, [total, safeIndex]);

  useEffect(() => {
    if (total <= 1 || paused || hovered || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [total, paused, hovered, prefersReducedMotion]);

  if (loading && total === 0) {
    return (
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <div className="mb-8 space-y-2">
          <div className="h-3 w-40 bg-[#F4F7FC] dark:bg-[#131C2E] rounded animate-pulse" />
          <div className="h-8 w-80 max-w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded animate-pulse" />
        </div>
        <div className="h-56 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl animate-pulse" />
      </section>
    );
  }

  if (total === 0) {
    return (
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">
              Verified Customer Feedback
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold text-[#172337] dark:text-[#F8FAFC] text-balance">
              Reviews from Verified Buyers
            </h2>
          </div>
        </div>
        <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <p className="text-sm text-[#526075] dark:text-[#94A3B8] max-w-xl leading-relaxed">
            No verified buyer reviews have been published yet. Explore our skincare formulations and share feedback after your order arrives.
          </p>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/shop');
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-white dark:text-[#0B111D] text-xs font-medium rounded-md whitespace-nowrap shrink-0"
          >
            <span>Browse Formulations</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Verified customer community reviews"
      className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={() => setHovered(false)}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">
            Verified Customer Feedback
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold text-[#172337] dark:text-[#F8FAFC] text-balance">
            Reviews from Verified Buyers
          </h2>
          <p className="mt-1.5 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
            {total} {total === 1 ? 'verified purchase review' : 'verified purchase reviews'} · Random slide order
          </p>
        </div>

        {total > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-xs font-medium text-[#526075] dark:text-[#94A3B8] tabular-nums mr-1"
              aria-live="polite"
            >
              {String(safeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={handleShuffle}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4]"
              aria-label="Shuffle review slides randomly"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Shuffle</span>
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4]"
              aria-label={paused ? 'Resume auto-sliding reviews' : 'Pause auto-sliding reviews'}
              title={paused ? 'Resume auto-slide' : 'Pause auto-slide'}
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={goPrev}
              className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4]"
              aria-label="Previous verified review"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4]"
              aria-label="Next verified review"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Sliding Viewport */}
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
        <div
          className={`flex ${
            prefersReducedMotion
              ? ''
              : 'transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]'
          }`}
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {orderedReviews.map((rev, idx) => {
            const productPath = rev.product_slug
              ? `/product/${rev.product_slug}`
              : rev.product_name
                ? `/shop?search=${encodeURIComponent(rev.product_name)}`
                : '/shop';

            return (
              <article
                key={rev.id}
                aria-roledescription="slide"
                aria-label={`Review ${idx + 1} of ${total}`}
                aria-hidden={idx !== safeIndex}
                className="w-full shrink-0 p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center"
              >
                <div className="lg:col-span-8 space-y-5">
                  <div
                    className="flex items-center gap-1.5 text-[#2370F4] dark:text-[#60A5FA]"
                    aria-label={`${rev.rating} out of 5 stars`}
                  >
                    {Array.from({ length: 5 }).map((_, starIdx) => (
                      <Star
                        key={starIdx}
                        className="w-4 h-4"
                        fill={starIdx < rev.rating ? 'currentColor' : 'none'}
                      />
                    ))}
                    <span className="ml-2 text-xs font-medium text-[#526075] dark:text-[#94A3B8] tabular-nums">
                      {rev.rating.toFixed(1)} / 5.0
                    </span>
                  </div>

                  <blockquote className="font-display text-xl sm:text-2xl lg:text-[26px] leading-snug text-[#172337] dark:text-[#F8FAFC]">
                    “{rev.review}”
                  </blockquote>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#526075] dark:text-[#94A3B8]">
                    <span className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
                      {rev.reviewer}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Verified Buyer</span>
                    {rev.date_created && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateShort(rev.date_created)}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-4 pt-5 lg:pt-0 lg:pl-8 border-t lg:border-t-0 lg:border-l border-[#E2E8F0] dark:border-[#25344D] flex items-center gap-4">
                  {rev.product_image && (
                    <a
                      href={productPath}
                      tabIndex={idx === safeIndex ? 0 : -1}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(productPath);
                      }}
                      className="w-20 h-20 rounded-lg overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] shrink-0 block"
                    >
                      <SmartImage
                        src={rev.product_image}
                        alt={rev.product_name || 'Reviewed skincare product'}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  )}
                  <div className="min-w-0 space-y-2">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#526075] dark:text-[#94A3B8]">
                      Verified Purchase
                    </p>
                    <p className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC] line-clamp-2 leading-snug">
                      {rev.product_name || 'Kira Secret Skincare Formulation'}
                    </p>
                    <a
                      href={productPath}
                      tabIndex={idx === safeIndex ? 0 : -1}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(productPath);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2370F4] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                    >
                      <span>View Product</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {total > 1 && (
          <div className="px-6 sm:px-8 lg:px-10 py-3.5 border-t border-[#E2E8F0] dark:border-[#25344D] flex items-center justify-between gap-4 bg-[#F4F7FC]/50 dark:bg-[#131C2E]/60">
            <div className="flex items-center gap-2 overflow-x-auto py-1">
              {orderedReviews.map((rev, idx) => (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show verified review ${idx + 1} by ${rev.reviewer}`}
                  aria-current={idx === safeIndex ? 'true' : undefined}
                  className={`h-2.5 rounded-full transition-all shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4] ${
                    idx === safeIndex
                      ? 'w-7 bg-[#2370F4] dark:bg-[#60A5FA]'
                      : 'w-2.5 bg-[#CBD5E1] dark:bg-[#334155] hover:bg-[#94A3B8] dark:hover:bg-[#475569]'
                  }`}
                />
              ))}
            </div>
            <p className="text-[11px] text-[#526075] dark:text-[#94A3B8] hidden sm:block whitespace-nowrap">
              Showing all {total} approved reviews by verified customers
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
