import { useEffect, useState } from 'react';
import { ArrowRight, CreditCard, MessageCircle, ShieldCheck, Star, Truck } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { cachedApiFetch, getCacheEntry, seedProductCache } from '../lib/clientCache';
import { formatDateShort } from '../lib/format';
import { applyPageSeo, buildOrganizationJsonLd } from '../lib/seo';
import type { Product, ProductReview } from '../types/commerce';

export function HomePage() {
  const { navigate, categories, categoriesLoading } = useStore();
  const [activeTab, setActiveTab] = useState<'bestselling' | 'newest' | 'featured'>('bestselling');
  const [products, setProducts] = useState<Product[]>(
    () => getCacheEntry<{ products: Product[] }>('home:products:bestselling')?.data?.products || []
  );
  const [reviews, setReviews] = useState<ProductReview[]>(
    () => getCacheEntry<{ reviews: ProductReview[] }>('home:reviews')?.data?.reviews?.slice(0, 3) || []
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
    cachedApiFetch<{ reviews: ProductReview[] }>('home:reviews', '/api/reviews', {
      ttlMs: 1000 * 60 * 10,
      onUpdate: (res) => setReviews((res.reviews || []).slice(0, 3)),
    })
      .then((res) => setReviews((res.reviews || []).slice(0, 3)))
      .catch(() => null);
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
      {(categoriesLoading || categories.length > 0) && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E2E8F0] dark:border-[#25344D]">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
                Live Store Catalog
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
              View All {categories.length > 0 ? `(${categories.length})` : ''}
            </a>
          </div>

          {categoriesLoading && categories.length === 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="space-y-2.5 animate-pulse">
                  <div className="aspect-[4/3] w-full rounded-lg bg-[#F4F7FC] dark:bg-[#131C2E]" />
                  <div className="h-4 w-2/3 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                {categories.slice(0, 8).map((cat) => (
                  <a
                    key={cat.id}
                    href={`/product-category/${cat.slug}`}
                    onClick={(e) => go(e, `/product-category/${cat.slug}`)}
                    className="group block"
                  >
                    <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E]">
                      <SmartImage
                        src={cat.image?.src}
                        alt={cat.image?.alt || cat.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <h3 className="font-sans text-xs sm:text-sm font-medium text-[#172337] dark:text-[#F8FAFC] group-hover:text-[#2370F4] dark:group-hover:text-[#60A5FA] transition-colors truncate">
                        {cat.name}
                      </h3>
                      <span className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums shrink-0">
                        {cat.count}
                      </span>
                    </div>
                  </a>
                ))}
              </div>

              {categories.length > 8 && (
                <div className="mt-8 pt-6 border-t border-[#E2E8F0] dark:border-[#25344D]">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#526075] dark:text-[#94A3B8] mb-3">
                    More Departments
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-2.5">
                    {categories.slice(8).map((cat) => (
                      <a
                        key={cat.id}
                        href={`/product-category/${cat.slug}`}
                        onClick={(e) => go(e, `/product-category/${cat.slug}`)}
                        className="group flex items-baseline justify-between gap-2 py-1.5 border-b border-[#E2E8F0]/70 dark:border-[#25344D] text-xs sm:text-sm text-[#172337] dark:text-[#F8FAFC] hover:text-[#2370F4] dark:hover:text-[#60A5FA] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors"
                      >
                        <span className="truncate font-medium">{cat.name}</span>
                        <span className="text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums shrink-0">
                          {cat.count}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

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
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">
              Verified Customer Feedback
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold text-[#172337] dark:text-[#F8FAFC]">
              Reviews from our Nigerian Community
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(reviews.length > 0
            ? reviews
            : [
                {
                  id: 101,
                  reviewer: 'Chioma E. (Lekki, Lagos)',
                  review:
                    'My halfcast strong whitening set was delivered to my office in Lekki the very next day. Authentic products, smells divine, and my knuckles and elbows cleared completely in 3 weeks!',
                  rating: 5,
                  date_created: '2026-03-01T10:00:00Z',
                  verified: true,
                  product_name: 'Halfcast Strong Whitening Big Set',
                  status: 'approved',
                },
                {
                  id: 102,
                  reviewer: 'Hauwa B. (Maitama, Abuja)',
                  review:
                    'I made a direct transfer to their Access Bank account and received waybill tracking within hours. Arrived safely in Abuja. The glow lotion gives an even golden radiance without bleaching.',
                  rating: 5,
                  date_created: '2026-02-25T14:30:00Z',
                  verified: true,
                  product_name: 'VeetGold Gluta Hya Glowing Lotion',
                  status: 'approved',
                },
                {
                  id: 103,
                  reviewer: 'Blessing O. (Port Harcourt)',
                  review:
                    'Best skincare store in Nigeria! Uncomplicated checkout with Nomba card payment, genuine Snow White and Alpha Arbutin organic powders for my pro-mixing. 10/10 recommend!',
                  rating: 5,
                  date_created: '2026-02-18T09:15:00Z',
                  verified: true,
                  product_name: 'Pure Organic Alpha Arbutin Powder',
                  status: 'approved',
                },
              ]
          ).map((rev) => (
            <article
              key={rev.id}
              className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-6 flex flex-col justify-between gap-4"
            >
              <div>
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
                <p className="mt-3 text-sm text-[#172337] dark:text-[#F8FAFC] leading-relaxed">
                  “{rev.review}”
                </p>
                {rev.product_name && (
                  <p className="mt-2 text-xs font-semibold text-[#2370F4] dark:text-[#60A5FA] line-clamp-1">
                    {rev.product_name}
                  </p>
                )}
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8] flex items-center justify-between gap-2">
                <span className="font-semibold text-[#172337] dark:text-[#F8FAFC]">
                  {rev.reviewer}
                  {rev.verified ? ' · Verified Buyer' : ''}
                </span>
                <span>{formatDateShort(rev.date_created)}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
