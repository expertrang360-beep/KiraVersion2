import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GalleryHorizontal,
  LayoutGrid,
} from 'lucide-react';
import type { Product } from '../types/commerce';
import { ScrollReveal } from './MotionPrimitives';
import { ProductCard } from './ProductCard';

interface ProductShelfSectionProps {
  id: string;
  eyebrow: string;
  title: string;
  products: Product[];
  loading: boolean;
  skeletonCount: number;
  gridClass: string;
  viewMoreHref: string;
  viewMoreLabel: string;
  onNavigate: (path: string) => void;
  defaultView?: 'grid' | 'carousel';
}

export function ProductShelfSection({
  id,
  eyebrow,
  title,
  products,
  loading,
  skeletonCount,
  gridClass,
  viewMoreHref,
  viewMoreLabel,
  onNavigate,
  defaultView = 'grid',
}: ProductShelfSectionProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'carousel'>(defaultView);
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);

  const updateScrollBounds = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollPrev(el.scrollLeft > 4);
    setCanScrollNext(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  useEffect(() => {
    if (viewMode !== 'carousel') return;
    updateScrollBounds();
    const el = trackRef.current;
    if (!el) return;
    const onResize = () => updateScrollBounds();
    el.addEventListener('scroll', updateScrollBounds, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      el.removeEventListener('scroll', updateScrollBounds);
      window.removeEventListener('resize', onResize);
    };
  }, [viewMode, products.length, updateScrollBounds]);

  const scrollTrack = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, el.clientWidth * 0.78);
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <section
      id={id}
      className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]"
    >
      <ScrollReveal>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
              {eyebrow}
            </p>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl text-[#172337] dark:text-[#F8FAFC]">
              {title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {products.length > 2 && (
              <div
                role="group"
                aria-label={`${title} layout`}
                className="inline-flex items-center gap-0.5 p-1 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-pressed={viewMode === 'grid'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('carousel')}
                  aria-pressed={viewMode === 'carousel'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'carousel'
                      ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                      : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <GalleryHorizontal className="w-3.5 h-3.5" />
                  <span>Slide</span>
                </button>
              </div>
            )}

            {viewMode === 'carousel' && products.length > 2 && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => scrollTrack(-1)}
                  disabled={!canScrollPrev}
                  aria-label={`Scroll ${title} left`}
                  className="w-9 h-9 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] disabled:opacity-35 flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTrack(1)}
                  disabled={!canScrollNext}
                  aria-label={`Scroll ${title} right`}
                  className="w-9 h-9 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] disabled:opacity-35 flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <a
              href={viewMoreHref}
              onClick={(e) => go(e, viewMoreHref)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#172337] dark:text-[#F8FAFC] border-b border-[#E2E8F0] dark:border-[#25344D] hover:border-[#2370F4] dark:hover:border-[#60A5FA] hover:text-[#2370F4] dark:hover:text-[#60A5FA] pb-0.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>View More</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </ScrollReveal>

      {loading ? (
        <div className={gridClass}>
          {Array.from({ length: skeletonCount }).map((_, idx) => (
            <div key={idx} className="space-y-3 animate-pulse">
              <div className="aspect-[4/3] bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg" />
              <div className="h-4 w-3/4 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
              <div className="h-4 w-1/2 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
            </div>
          ))}
        </div>
      ) : products.length > 0 ? (
        viewMode === 'carousel' ? (
          <div className="relative">
            <div
              ref={trackRef}
              className="flex gap-4 sm:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-2 -mx-1 px-1"
            >
              {products.map((product) => (
                <div
                  key={product.id}
                  className="w-[72vw] sm:w-[44vw] md:w-[30vw] lg:w-[23%] shrink-0 snap-start"
                >
                  <ProductCard product={product} compact />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <ScrollReveal delay={0.05}>
            <div className={gridClass}>
              {products.map((product) => (
                <ProductCard key={product.id} product={product} compact />
              ))}
            </div>
          </ScrollReveal>
        )
      ) : (
        <div className="py-12 text-center bg-[#F4F7FC]/40 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8">
          <p className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
            Formulations are currently syncing
          </p>
          <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8]">
            Browse the catalog to view the latest {title.toLowerCase()} products.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <a
              href={viewMoreHref}
              onClick={(e) => go(e, viewMoreHref)}
              className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
            >
              {viewMoreLabel}
            </a>
          </div>
        </div>
      )}

      <div className="mt-10 text-center">
        <a
          href={viewMoreHref}
          onClick={(e) => go(e, viewMoreHref)}
          className="inline-flex items-center gap-2 px-6 py-3 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-sm font-medium rounded-md hover:bg-[#172337] hover:text-[#FFFFFF] dark:hover:bg-[#F8FAFC] dark:hover:text-[#0B111D] transition-colors"
        >
          <span>{viewMoreLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </a>
      </div>
    </section>
  );
}
