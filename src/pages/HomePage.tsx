import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bath,
  Beaker,
  CreditCard,
  Droplets,
  FlaskConical,
  Leaf,
  MessageCircle,
  Package,
  Pill,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { CommunityReviewsSlider } from '../components/CommunityReviewsSlider';
import { ProductCard } from '../components/ProductCard';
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

export function HomePage() {
  const { navigate, categories, categoriesLoading } = useStore();
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [activeTab, setActiveTab] = useState<'bestselling' | 'newest' | 'featured'>('bestselling');
  const [products, setProducts] = useState<Product[]>(
    () => getCacheEntry<{ products: Product[] }>('home:products:bestselling')?.data?.products || []
  );
  const [reviews, setReviews] = useState<ProductReview[]>(
    () =>
      (getCacheEntry<{ reviews: ProductReview[] }>('home:verified-reviews:v2')?.data?.reviews || [])
        .filter((r) => r.verified)
  );
  const [reviewsLoading, setReviewsLoading] = useState(
    () => !getCacheEntry<{ reviews: ProductReview[] }>('home:verified-reviews:v2')?.data?.reviews
  );
  const [loading, setLoading] = useState(
    () => !getCacheEntry<{ products: Product[] }>('home:products:bestselling')?.data?.products?.length
  );

  const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '+2347036535661';
  const cleanWa = whatsappNumber.replace(/[^0-9]/g, '');

  useEffect(() => {
    const siteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin;
    applyPageSeo({
      title: 'Kira Secret Skincare – Quality Cosmetics & Glow Skincare Nigeria',
      description:
        'Shop original Kira Secret Skincare Nigeria. Authentic whitening & glow body sets, face creams, serums, organic powders, and shower gels with Lagos dispatch & nationwide waybill.',
      canonicalPath: '/',
      image: '/src/assets/images/hero_kira_editorial_1796899658661.jpg',
      jsonLd: buildOrganizationJsonLd(siteUrl),
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `home:products:${activeTab}`;
    const existing = getCacheEntry<{ products: Product[] }>(cacheKey);
    if (existing?.data?.products?.length) {
      setProducts(existing.data.products);
      seedProductCache(existing.data.products);
      setLoading(false);
    } else {
      setLoading(true);
    }

    const query =
      activeTab === 'featured'
        ? '/api/products?featured=true&perPage=12'
        : `/api/products?sort=${activeTab}&perPage=12`;

    cachedApiFetch<{ products: Product[] }>(cacheKey, query, {
      ttlMs: 1000 * 60 * 10,
      onUpdate: (fresh) => {
        if (cancelled) return;
        const list = fresh.products || [];
        if (list.length > 0) {
          seedProductCache(list);
          setProducts(list);
        }
      },
    })
      .then(async (res) => {
        if (cancelled) return;
        let list = res.products || [];
        if (list.length === 0) {
          const fallback = await apiRequest<{ products: Product[] }>('/api/products?perPage=12').catch(() => null);
          if (fallback?.products?.length) {
            list = fallback.products;
          }
        }
        if (list.length > 0) {
          seedProductCache(list);
          setProducts(list);
        }
      })
      .catch(async () => {
        if (!cancelled && !existing?.data?.products?.length) {
          const fallback = await apiRequest<{ products: Product[] }>('/api/products?perPage=12').catch(() => null);
          if (!cancelled && fallback?.products?.length) {
            setProducts(fallback.products);
            seedProductCache(fallback.products);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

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

  return (
    <div>
      {/* Editorial Hero */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center py-4 lg:py-6">
            <p className="text-xs uppercase tracking-[0.2em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">
              KIRA SECRET GLOBAL · Skin Shopping Made Easy
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-[52px] font-bold leading-[1.08] text-[#172337] dark:text-[#F8FAFC]">
              Quality Cosmetics &amp; Radiant Glow Skincare
            </h1>
            <p className="mt-4 text-base text-[#526075] dark:text-[#94A3B8] leading-relaxed max-w-md">
              Original halfcast strong whitening big sets, glowing body lotions, face creams, shower gels, pure organic powders, and stretch mark treatments. Lagos dispatch, nationwide waybill across Nigeria &amp; diaspora shipping.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="/shop"
                onClick={(e) => go(e, '/shop')}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 max-w-full bg-[#2370F4] hover:bg-[#1B5CD1] text-white text-sm font-semibold rounded-md shadow-xs transition-colors sm:whitespace-nowrap active:scale-[0.98]"
              >
                <span>Shop Collection</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </a>
              {cleanWa && (
                <a
                  href={`https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello Kira Secret Skincare, I need routine guidance for my skin shade.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 max-w-full border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-sm font-medium rounded-md hover:bg-[#172337] hover:text-white dark:hover:bg-[#F8FAFC] dark:hover:text-[#0B111D] transition-colors sm:whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0 text-[#2370F4] dark:text-[#60A5FA]" />
                  <span>WhatsApp Skincare Concierge</span>
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="aspect-[16/9] lg:h-full w-full rounded-xl overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E]">
              <SmartImage
                src="/src/assets/images/hero_kira_editorial_1796899658661.jpg"
                alt="Kira Secret Skincare cosmetics, glowing body lotions and botanical treatments"
                loading="eager"
                fetchPriority="high"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* 4-Pillar Nigerian Trust Strip */}
        <div className="mt-12 pt-8 border-t border-[#E2E8F0] dark:border-[#25344D] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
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
                Nomba instant card/transfer/USSD + Direct company transfer to Access Bank &amp; UBA.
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
      </section>

      {/* Live Store Categories */}
      {(categoriesLoading || categories.length > 0) && (() => {
        const visibleCategories = showAllCategories
          ? categories
          : categories.slice(0, INITIAL_HOME_CATEGORIES);
        const hiddenCount = Math.max(0, categories.length - visibleCategories.length);

        return (
          <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E2E8F0] dark:border-[#25344D]">
            <div className="flex items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
                  Live Store Catalog{categories.length > 0 ? ` · ${categories.length} Categories` : ''}
                </p>
                <h2 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
                  Shop by Category
                </h2>
              </div>
              <a
                href="/shop"
                onClick={(e) => go(e, '/shop')}
                className="text-sm text-[#172337] dark:text-[#F8FAFC] border-b border-[#E2E8F0] dark:border-[#25344D] hover:border-[#172337] dark:hover:border-[#F8FAFC] pb-0.5 whitespace-nowrap"
              >
                Explore All
              </a>
            </div>

            {categoriesLoading && categories.length === 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div key={idx} className="space-y-2.5 animate-pulse">
                    <div className="aspect-[4/3] w-full rounded-lg bg-[#F4F7FC] dark:bg-[#131C2E]" />
                    <div className="h-4 w-3/4 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
                  {visibleCategories.map((cat) => {
                    const Icon = getCategoryIcon(cat.slug, cat.name);
                    return (
                      <a
                        key={cat.id}
                        href={`/product-category/${cat.slug}`}
                        onClick={(e) => go(e, `/product-category/${cat.slug}`)}
                        className="group block"
                      >
                        <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0]/70 dark:border-[#25344D] group-hover:border-[#2370F4]/50 dark:group-hover:border-[#60A5FA]/50 transition-colors">
                          {cat.image?.src ? (
                            <SmartImage
                              src={cat.image.src}
                              alt={cat.image.alt || cat.name}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#F4F7FC] via-[#EBF1FA] to-[#DFE9F8] dark:from-[#131C2E] dark:via-[#172337] dark:to-[#1E2E49] flex flex-col items-center justify-center gap-1.5 text-[#2370F4] dark:text-[#60A5FA] transition-transform duration-300 group-hover:scale-[1.04]">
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
                  })}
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
              </>
            )}
          </section>
        );
      })()}

      {/* Two-Column Product Display */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-10">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
              The Collection
            </p>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl text-[#172337] dark:text-[#F8FAFC]">
              Targeted Daily Formulations
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg self-start sm:self-auto">
            {(
              [
                { id: 'bestselling', label: 'Bestsellers' },
                { id: 'newest', label: 'New Arrivals' },
                { id: 'featured', label: 'Featured' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                    : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:gap-8">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg" />
                <div className="h-4 w-2/3 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                <div className="h-4 w-1/3 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
              </div>
            ))}
          </div>
        ) : products.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:gap-8">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="py-12 text-center bg-[#F4F7FC]/40 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8">
            <p className="font-display text-xl text-[#172337] dark:text-[#F8FAFC]">
              Formulations are currently syncing
            </p>
            <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8]">
              Browse the catalog or refresh to view latest formulations.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <a
                href="/shop"
                onClick={(e) => go(e, '/shop')}
                className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
              >
                Browse All Formulations
              </a>
            </div>
          </div>
        )}

        <div className="mt-12 text-center">
          <a
            href="/shop"
            onClick={(e) => go(e, '/shop')}
            className="inline-flex items-center gap-2 px-6 py-3 border border-[#172337] dark:border-[#F8FAFC] text-[#172337] dark:text-[#F8FAFC] text-sm font-medium rounded-md hover:bg-[#172337] hover:text-[#FFFFFF] dark:hover:bg-[#F8FAFC] dark:hover:text-[#0B111D] transition-colors"
          >
            <span>Explore Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>

      {/* Brand Story & Skincare Routine for West African Climate */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E]">
              <SmartImage
                src="/src/assets/images/editorial_ritual_story_1796899661249.jpg"
                alt="Kira Secret Skincare routine ritual with glowing body lotions and face creams"
                className="w-full h-full object-cover"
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
      </section>

      {/* Verified Customer Feedback */}
      <CommunityReviewsSlider
        reviews={reviews}
        loading={reviewsLoading}
        onNavigate={navigate}
      />
    </div>
  );
}
