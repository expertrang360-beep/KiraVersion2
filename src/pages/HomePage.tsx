import { useEffect, useRef, useState } from 'react';
import {
  Bath,
  Beaker,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Droplets,
  FlaskConical,
  GalleryHorizontal,
  LayoutGrid,
  Leaf,
  MessageCircle,
  Package,
  Pill,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import {
  ChristmasCampaignBanner,
  FestiveAmbientParticles,
} from '../components/ChristmasFestiveAccent';
import { CommunityReviewsSlider } from '../components/CommunityReviewsSlider';
import { HeroSlideshow } from '../components/HeroSlideshow';
import { KineticMarquee, ScrollReveal } from '../components/MotionPrimitives';
import { ProductShelfSection } from '../components/ProductShelfSection';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { cachedApiFetch, getCacheEntry, seedProductCache } from '../lib/clientCache';
import { applyPageSeo, buildOrganizationJsonLd } from '../lib/seo';
import type { Product, ProductReview } from '../types/commerce';

const INITIAL_HOME_CATEGORIES = 18;

function getCategoryIcon(slug: string, name: string) {
  const key = `${slug} ${name}`.toLowerCase();
  if (/oil|serum|concentrate|extract|milk/.test(key)) return Droplets;
  if (/powder|butter|organic/.test(key)) return Leaf;
  if (/supplement|capsule|vitamin/.test(key)) return Pill;
  if (/acid|peel|cleanser|toner/.test(key)) return FlaskConical;
  if (/shower|bath|soap|wash|scrub/.test(key)) return Bath;
  if (/container|accessor|bottle|jar/.test(key)) return Package;
  if (/tube|cream|lotion|face/.test(key)) return Beaker;
  return Sparkles;
}

const TRENDING_CACHE_KEY = 'home:products:trending:v2';
const NEW_ARRIVALS_CACHE_KEY = 'home:products:newest:v2';
const FEATURED_CACHE_KEY = 'home:products:featured-highvalue:v2';

function sortByPriceDesc(items: Product[]): Product[] {
  return [...items].sort((a, b) => {
    const priceB = Number(b.price || b.regular_price || 0);
    const priceA = Number(a.price || a.regular_price || 0);
    const numB = Number.isFinite(priceB) ? priceB : 0;
    const numA = Number.isFinite(priceA) ? priceA : 0;
    return numB - numA || b.id - a.id;
  });
}

export function HomePage() {
  const { navigate, categories, categoriesLoading } = useStore();
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [categoryViewMode, setCategoryViewMode] = useState<'grid' | 'carousel'>('grid');
  const [showFestiveSparkles, setShowFestiveSparkles] = useState(true);
  const categoryTrackRef = useRef<HTMLDivElement>(null);

  const [trendingProducts, setTrendingProducts] = useState<Product[]>(
    () => getCacheEntry<{ products: Product[] }>(TRENDING_CACHE_KEY)?.data?.products?.slice(0, 12) || []
  );
  const [newArrivalProducts, setNewArrivalProducts] = useState<Product[]>(
    () => getCacheEntry<{ products: Product[] }>(NEW_ARRIVALS_CACHE_KEY)?.data?.products?.slice(0, 10) || []
  );
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>(() => {
    const cached = getCacheEntry<{ products: Product[] }>(FEATURED_CACHE_KEY)?.data?.products || [];
    return sortByPriceDesc(cached).slice(0, 12);
  });

  const [trendingLoading, setTrendingLoading] = useState(
    () => !getCacheEntry<{ products: Product[] }>(TRENDING_CACHE_KEY)?.data?.products?.length
  );
  const [newArrivalsLoading, setNewArrivalsLoading] = useState(
    () => !getCacheEntry<{ products: Product[] }>(NEW_ARRIVALS_CACHE_KEY)?.data?.products?.length
  );
  const [featuredLoading, setFeaturedLoading] = useState(
    () => !getCacheEntry<{ products: Product[] }>(FEATURED_CACHE_KEY)?.data?.products?.length
  );

  const [reviews, setReviews] = useState<ProductReview[]>(
    () =>
      (getCacheEntry<{ reviews: ProductReview[] }>('home:verified-reviews:v2')?.data?.reviews || [])
        .filter((r) => r.verified)
  );
  const [reviewsLoading, setReviewsLoading] = useState(
    () => !getCacheEntry<{ reviews: ProductReview[] }>('home:verified-reviews:v2')?.data?.reviews
  );

  const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '+2347036535661';

  useEffect(() => {
    const siteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin;
    applyPageSeo({
      title: 'Kira Secret Skincare – Quality Cosmetics & Glow Skincare Nigeria',
      description:
        'Shop original Kira Secret Skincare Nigeria. Authentic whitening & glow body sets, face creams, serums, organic powders, and shower gels with Lagos dispatch & nationwide waybill.',
      canonicalPath: '/',
      image: '/src/assets/images/hero_slide_glow_collection_1797993490682.jpg',
      jsonLd: buildOrganizationJsonLd(siteUrl),
    });
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadShelf = async (options: {
      cacheKey: string;
      url: string;
      limit: number;
      transform?: (items: Product[]) => Product[];
      setItems: (items: Product[]) => void;
      setBusy: (busy: boolean) => void;
    }) => {
      const { cacheKey, url, limit, transform, setItems, setBusy } = options;
      const normalize = (raw: Product[]) => {
        const next = transform ? transform(raw) : raw;
        return next.slice(0, limit);
      };

      const existing = getCacheEntry<{ products: Product[] }>(cacheKey);
      if (existing?.data?.products?.length) {
        const list = normalize(existing.data.products);
        setItems(list);
        seedProductCache(list);
        setBusy(false);
      } else {
        setBusy(true);
      }

      try {
        const res = await cachedApiFetch<{ products: Product[] }>(cacheKey, url, {
          ttlMs: 1000 * 60 * 10,
          onUpdate: (fresh) => {
            if (cancelled) return;
            const list = normalize(fresh.products || []);
            if (list.length > 0) {
              seedProductCache(list);
              setItems(list);
            }
          },
        });
        if (cancelled) return;
        let list = normalize(res.products || []);
        if (list.length === 0) {
          const fallback = await apiRequest<{ products: Product[] }>(
            `/api/products?perPage=${limit}`
          ).catch(() => null);
          if (fallback?.products?.length) {
            list = normalize(fallback.products);
          }
        }
        if (!cancelled && list.length > 0) {
          seedProductCache(list);
          setItems(list);
        }
      } catch {
        if (!cancelled && !existing?.data?.products?.length) {
          const fallback = await apiRequest<{ products: Product[] }>(
            `/api/products?perPage=${limit}`
          ).catch(() => null);
          if (!cancelled && fallback?.products?.length) {
            const list = normalize(fallback.products);
            seedProductCache(list);
            setItems(list);
          }
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    };

    void Promise.all([
      loadShelf({
        cacheKey: TRENDING_CACHE_KEY,
        url: '/api/products?sort=bestselling&perPage=12',
        limit: 12,
        setItems: setTrendingProducts,
        setBusy: setTrendingLoading,
      }),
      loadShelf({
        cacheKey: NEW_ARRIVALS_CACHE_KEY,
        url: '/api/products?sort=newest&perPage=10',
        limit: 10,
        setItems: setNewArrivalProducts,
        setBusy: setNewArrivalsLoading,
      }),
      loadShelf({
        cacheKey: FEATURED_CACHE_KEY,
        url: '/api/products?sort=price-desc&perPage=12',
        limit: 12,
        transform: sortByPriceDesc,
        setItems: setFeaturedProducts,
        setBusy: setFeaturedLoading,
      }),
    ]);

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    cachedApiFetch<{ reviews: ProductReview[] }>(
      'home:verified-reviews:v2',
      '/api/reviews?verified=true',
      {
        ttlMs: 1000 * 60 * 10,
        onUpdate: (res) => {
          if (!cancelled) {
            setReviews((res.reviews || []).filter((r) => r.verified));
          }
        },
      }
    )
      .then((res) => {
        if (!cancelled) {
          setReviews((res.reviews || []).filter((r) => r.verified));
        }
      })
      .catch(() => null)
      .finally(() => {
        if (!cancelled) setReviewsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    navigate(path);
  };

  const scrollCategories = (dir: -1 | 1) => {
    const el = categoryTrackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.75), behavior: 'smooth' });
  };

  return (
    <div>
      <FestiveAmbientParticles active={showFestiveSparkles} />

      {/* Animated Editorial Hero Slideshow */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-10">
        <HeroSlideshow onNavigate={navigate} whatsappNumber={whatsappNumber} />

        {/* 4-Pillar Nigerian Trust Strip */}
        <ScrollReveal delay={0.08}>
          <div className="mt-10 pt-8 border-t border-[#E2E8F0] dark:border-[#25344D] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#2370F4]/10 dark:bg-[#2370F4]/20 flex items-center justify-center shrink-0 text-[#2370F4] dark:text-[#60A5FA]">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC]">Nationwide Waybill Delivery</h4>
                <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  Same-day &amp; next-day Lagos dispatch. Waybill to Abuja, Port Harcourt, Kano &amp; all 36 states.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#2370F4]/10 dark:bg-[#2370F4]/20 flex items-center justify-center shrink-0 text-[#2370F4] dark:text-[#60A5FA]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC]">100% Original Products</h4>
                <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  Authentic whitening big sets, glowing lotions, soaps &amp; pure pro-mixing organic powders.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#2370F4]/10 dark:bg-[#2370F4]/20 flex items-center justify-center shrink-0 text-[#2370F4] dark:text-[#60A5FA]">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC]">Secure Nigerian Payments</h4>
                <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  Direct company bank transfer + Nomba instant card/transfer/USSD checkout.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#2370F4]/10 dark:bg-[#2370F4]/20 flex items-center justify-center shrink-0 text-[#2370F4] dark:text-[#60A5FA]">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC]">Skin Consultation Concierge</h4>
                <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                  Direct guidance for your skin shade &amp; routine via WhatsApp: +234 703 653 5661.
                </p>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Kinetic Brand Promise Strip */}
      <KineticMarquee
        items={[
          'Christmas Glow Advantage',
          'Lagos Same-Day Dispatch',
          'Nationwide Waybill · All 36 States',
          '100% Original Skincare Formulations',
          'Direct Bank Transfer & Nomba Checkout',
          'Holiday Gift Concierge · +234 703 653 5661',
        ]}
      />

      {/* Animated Christmas Flowers, Ribbon & Bells Campaign Showcase */}
      <ChristmasCampaignBanner
        onNavigate={navigate}
        whatsappNumber={whatsappNumber}
        showParticles={showFestiveSparkles}
        onToggleParticles={() => setShowFestiveSparkles((v) => !v)}
      />

      {/* Live Store Categories */}
      {(categoriesLoading || categories.length > 0) && (() => {
        const visibleCategories =
          categoryViewMode === 'carousel' || showAllCategories
            ? categories
            : categories.slice(0, INITIAL_HOME_CATEGORIES);
        const hiddenCount = Math.max(0, categories.length - visibleCategories.length);

        const renderCategoryTile = (cat: (typeof categories)[number]) => {
          const Icon = getCategoryIcon(cat.slug, cat.name);
          return (
            <a
              key={cat.id}
              href={`/product-category/${cat.slug}`}
              onClick={(e) => go(e, `/product-category/${cat.slug}`)}
              className={`group block transition-transform duration-200 hover:-translate-y-0.5 ${
                categoryViewMode === 'carousel'
                  ? 'w-[44vw] sm:w-[28vw] md:w-[22vw] lg:w-[15.6%] shrink-0 snap-start'
                  : ''
              }`}
            >
              <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0]/70 dark:border-[#25344D] group-hover:border-[#2370F4]/50 dark:group-hover:border-[#60A5FA]/50 transition-colors">
                {cat.image?.src ? (
                  <SmartImage
                    src={cat.image.src}
                    alt={cat.image.alt || cat.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#F4F7FC] via-[#EBF1FA] to-[#DFE9F8] dark:from-[#131C2E] dark:via-[#172337] dark:to-[#1E2E49] flex flex-col items-center justify-center gap-1.5 text-[#2370F4] dark:text-[#60A5FA] transition-transform duration-300 group-hover:scale-[1.05]">
                    <Icon className="w-6 h-6 opacity-80" strokeWidth={1.6} aria-hidden="true" />
                    <span className="text-[11px] font-medium tabular-nums text-[#526075] dark:text-[#94A3B8]">
                      {cat.count} {cat.count === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                )}
              </div>
              <div className="mt-2.5 flex items-start justify-between gap-2">
                <h3 className="font-sans text-xs sm:text-[13px] font-medium leading-snug text-[#172337] dark:text-[#F8FAFC] group-hover:text-[#2370F4] dark:group-hover:text-[#60A5FA] transition-colors line-clamp-2">
                  {cat.name}
                </h3>
                <span className="text-[11px] text-[#526075] dark:text-[#94A3B8] tabular-nums shrink-0 pt-0.5">
                  {cat.count}
                </span>
              </div>
            </a>
          );
        };

        return (
          <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <ScrollReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
                    Live Store Catalog{categories.length > 0 ? ` · ${categories.length} Categories` : ''}
                  </p>
                  <h2 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
                    Shop by Category
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {categories.length > 4 && (
                    <div
                      role="group"
                      aria-label="Category layout"
                      className="inline-flex items-center gap-0.5 p-1 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg"
                    >
                      <button
                        type="button"
                        onClick={() => setCategoryViewMode('grid')}
                        aria-pressed={categoryViewMode === 'grid'}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          categoryViewMode === 'grid'
                            ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                            : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Grid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoryViewMode('carousel')}
                        aria-pressed={categoryViewMode === 'carousel'}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          categoryViewMode === 'carousel'
                            ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                            : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                        }`}
                      >
                        <GalleryHorizontal className="w-3.5 h-3.5" />
                        <span>Slide</span>
                      </button>
                    </div>
                  )}

                  {categoryViewMode === 'carousel' && categories.length > 4 && (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => scrollCategories(-1)}
                        aria-label="Scroll categories left"
                        className="w-9 h-9 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] flex items-center justify-center transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollCategories(1)}
                        aria-label="Scroll categories right"
                        className="w-9 h-9 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] flex items-center justify-center transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <a
                    href="/shop"
                    onClick={(e) => go(e, '/shop')}
                    className="text-sm text-[#172337] dark:text-[#F8FAFC] border-b border-[#E2E8F0] dark:border-[#25344D] hover:border-[#172337] dark:hover:border-[#F8FAFC] pb-0.5 whitespace-nowrap"
                  >
                    Explore All
                  </a>
                </div>
              </div>
            </ScrollReveal>

            {categoriesLoading && categories.length === 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div key={idx} className="space-y-2.5 animate-pulse">
                    <div className="aspect-[4/3] w-full rounded-lg bg-[#F4F7FC] dark:bg-[#131C2E]" />
                    <div className="h-4 w-3/4 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                  </div>
                ))}
              </div>
            ) : categoryViewMode === 'carousel' ? (
              <div
                ref={categoryTrackRef}
                className="flex gap-4 sm:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-2 -mx-1 px-1"
              >
                {visibleCategories.map(renderCategoryTile)}
              </div>
            ) : (
              <ScrollReveal delay={0.05}>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {visibleCategories.map(renderCategoryTile)}
                </div>

                {(hiddenCount > 0 || (showAllCategories && categories.length > INITIAL_HOME_CATEGORIES)) && (
                  <div className="mt-8 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllCategories((prev) => !prev)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] hover:border-[#2370F4] dark:hover:border-[#60A5FA] text-xs font-semibold text-[#172337] dark:text-[#F8FAFC] rounded-md transition-colors"
                    >
                      {showAllCategories
                        ? 'Show Fewer Categories'
                        : `Show ${hiddenCount} More ${hiddenCount === 1 ? 'Category' : 'Categories'}`}
                    </button>
                  </div>
                )}
              </ScrollReveal>
            )}
          </section>
        );
      })()}

      {/* Ordered Product Shelves: Trending → New Arrivals → Featured */}
      <ProductShelfSection
        id="trending"
        eyebrow="Most Popular"
        title="Trending"
        products={trendingProducts}
        loading={trendingLoading}
        skeletonCount={12}
        gridClass="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6"
        viewMoreHref="/shop?sort=bestselling"
        viewMoreLabel="View More Trending"
        onNavigate={navigate}
      />

      <ProductShelfSection
        id="new-arrivals"
        eyebrow="Just Published"
        title="New Arrivals"
        products={newArrivalProducts}
        loading={newArrivalsLoading}
        skeletonCount={10}
        gridClass="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5"
        viewMoreHref="/shop?sort=newest"
        viewMoreLabel="View More New Arrivals"
        onNavigate={navigate}
      />

      <ProductShelfSection
        id="featured"
        eyebrow="Highest-Valued Formulations"
        title="Featured"
        products={featuredProducts}
        loading={featuredLoading}
        skeletonCount={12}
        gridClass="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6"
        viewMoreHref="/shop?sort=price-desc"
        viewMoreLabel="View More Featured"
        onNavigate={navigate}
      />

      {/* Brand Story & Skincare Routine for West African Climate */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5">
              <div className="aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E]">
                <SmartImage
                  src="/src/assets/images/editorial_ritual_story_1796899661249.jpg"
                  alt="Kira Secret Skincare routine ritual with glowing body lotions and face creams"
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-8">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">
                  The Kira Secret Glow Routine · Tropical Climate Formulations
                </p>
                <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-[#172337] dark:text-[#F8FAFC]">
                  4-Step System for Flawless, Even Glow
                </h2>
                <p className="mt-4 text-base text-[#526075] dark:text-[#94A3B8] leading-relaxed max-w-2xl">
                  Achieve uniform radiant skin safely without harsh discoloration or redness. Our 4-step routine is specially designed to combat sweat, sun exposure, hyperpigmentation, and stubborn dark knuckles.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#E2E8F0] dark:border-[#25344D]">
                <div>
                  <p className="text-xs font-bold text-[#2370F4] dark:text-[#60A5FA]">01. Cleanse &amp; Exfoliate</p>
                  <p className="mt-1.5 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                    Bathe with Kojic, Gluta, or papaya bar soap/shower gel to lift impurities, excess sebum, and dead skin cells.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-[#2370F4] dark:text-[#60A5FA]">02. Target &amp; Clear Tone</p>
                  <p className="mt-1.5 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                    Press concentrated Vitamin C, Arbutin, or Glutathione serum onto damp face &amp; neck to clear dark spots and knuckles.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-[#2370F4] dark:text-[#60A5FA]">03. Nourish with Glow Lotion</p>
                  <p className="mt-1.5 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                    Massage halfcast whitening milk or moisturizing body lotion all over body for deep hydration and golden luminosity.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-[#2370F4] dark:text-[#60A5FA]">04. Sun Shield Protection</p>
                  <p className="mt-1.5 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
                    Always seal daytime routines with broad-spectrum SPF 50+ to protect your glowing skin against harsh UV radiation.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Verified Customer Feedback */}
      <ScrollReveal>
        <CommunityReviewsSlider
          reviews={reviews}
          loading={reviewsLoading}
          onNavigate={navigate}
        />
      </ScrollReveal>
    </div>
  );
}
