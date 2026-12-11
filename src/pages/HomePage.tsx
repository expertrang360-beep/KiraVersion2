import { useEffect, useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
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

  useEffect(() => {
    const siteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin;
    applyPageSeo({
      title: 'Kira Secret Skincare – Botanical & Clinical Care',
      description:
        'Explore Kira Secret Skincare. Refined botanical serums, ceramide barrier creams, and gentle cleansers crafted for radiant, resilient skin.',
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
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center py-4 lg:py-8">
            <p className="text-xs uppercase tracking-[0.18em] text-[#7C5C3E] dark:text-[#C7A07A]">
              Kira Secret Skincare
            </p>
            <h1 className="mt-4 font-display text-4xl sm:text-5xl lg:text-[54px] font-normal leading-[1.08] text-[#1C1917] dark:text-[#F5F1EB]">
              Quiet botanical clarity for resilient skin
            </h1>
            <p className="mt-5 text-base text-[#57534E] dark:text-[#B5ABA0] leading-relaxed max-w-md">
              Concentrated serums, ceramide barrier creams, and gentle cleansers designed to restore hydration and daily luminosity without overwhelm.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <a
                href="/shop"
                onClick={(e) => go(e, '/shop')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors whitespace-nowrap"
              >
                <span>Shop Collection</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="/about"
                onClick={(e) => go(e, '/about')}
                className="text-sm font-medium text-[#1C1917] dark:text-[#F5F1EB] border-b border-[#1C1917]/40 dark:border-[#F5F1EB]/40 pb-0.5 hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] hover:text-[#7C5C3E] dark:hover:text-[#C7A07A] transition-colors whitespace-nowrap"
              >
                Our Formulation Philosophy
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="aspect-[16/9] lg:h-full w-full rounded-xl overflow-hidden bg-[#F3EFE9] dark:bg-[#1B1815]">
              <SmartImage
                src="/src/assets/images/hero_kira_editorial_1796899658661.jpg"
                alt="Kira Secret Skincare amber botanical serum dropper bottle and ceramic barrier cream on travertine"
                loading="eager"
                fetchPriority="high"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Live Store Categories */}
      {(categoriesLoading || categories.length > 0) && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E6DFD5] dark:border-[#322C26]">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-[#57534E] dark:text-[#B5ABA0]">
                Live Store Catalog
              </p>
              <h2 className="mt-1 font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">
                Shop by Category
              </h2>
            </div>
            <a
              href="/shop"
              onClick={(e) => go(e, '/shop')}
              className="text-sm text-[#1C1917] dark:text-[#F5F1EB] border-b border-[#E6DFD5] dark:border-[#322C26] hover:border-[#1C1917] dark:hover:border-[#F5F1EB] pb-0.5 whitespace-nowrap"
            >
              View All {categories.length > 0 ? `(${categories.length})` : ''}
            </a>
          </div>

          {categoriesLoading && categories.length === 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="space-y-2.5 animate-pulse">
                  <div className="aspect-[4/3] w-full rounded-lg bg-[#F3EFE9] dark:bg-[#1B1815]" />
                  <div className="h-4 w-2/3 bg-[#F3EFE9] dark:bg-[#1B1815] rounded" />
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
                    <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#F3EFE9] dark:bg-[#1B1815]">
                      <SmartImage
                        src={cat.image?.src}
                        alt={cat.image?.alt || cat.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <h3 className="font-sans text-xs sm:text-sm font-medium text-[#1C1917] dark:text-[#F5F1EB] group-hover:text-[#7C5C3E] dark:group-hover:text-[#C7A07A] transition-colors truncate">
                        {cat.name}
                      </h3>
                      <span className="text-xs text-[#57534E] dark:text-[#B5ABA0] tabular-nums shrink-0">
                        {cat.count}
                      </span>
                    </div>
                  </a>
                ))}
              </div>

              {categories.length > 8 && (
                <div className="mt-8 pt-6 border-t border-[#E6DFD5] dark:border-[#322C26]">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#57534E] dark:text-[#B5ABA0] mb-3">
                    More Departments
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-2.5">
                    {categories.slice(8).map((cat) => (
                      <a
                        key={cat.id}
                        href={`/product-category/${cat.slug}`}
                        onClick={(e) => go(e, `/product-category/${cat.slug}`)}
                        className="group flex items-baseline justify-between gap-2 py-1.5 border-b border-[#E6DFD5]/70 dark:border-[#322C26] text-xs sm:text-sm text-[#1C1917] dark:text-[#F5F1EB] hover:text-[#7C5C3E] dark:hover:text-[#C7A07A] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors"
                      >
                        <span className="truncate font-medium">{cat.name}</span>
                        <span className="text-xs text-[#57534E] dark:text-[#B5ABA0] tabular-nums shrink-0">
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
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E6DFD5] dark:border-[#322C26]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-10">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#57534E] dark:text-[#B5ABA0]">
              The Collection
            </p>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl text-[#1C1917] dark:text-[#F5F1EB]">
              Targeted Daily Formulations
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F3EFE9] dark:bg-[#1B1815] rounded-lg self-start sm:self-auto">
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
                    ? 'bg-white dark:bg-[#221E1A] text-[#1C1917] dark:text-[#F5F1EB] shadow-xs'
                    : 'text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]'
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
                <div className="aspect-[4/3] bg-[#F3EFE9] dark:bg-[#1B1815] rounded-lg" />
                <div className="h-4 w-2/3 bg-[#F3EFE9] dark:bg-[#1B1815] rounded" />
                <div className="h-4 w-1/3 bg-[#F3EFE9] dark:bg-[#1B1815] rounded" />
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
          <div className="py-12 text-center bg-[#F3EFE9]/40 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-8">
            <p className="font-display text-xl text-[#1C1917] dark:text-[#F5F1EB]">
              Formulations are currently syncing
            </p>
            <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0]">
              Browse the catalog or refresh to view latest formulations.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <a
                href="/shop"
                onClick={(e) => go(e, '/shop')}
                className="px-5 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md"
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
            className="inline-flex items-center gap-2 px-6 py-3 border border-[#1C1917] dark:border-[#F5F1EB] text-[#1C1917] dark:text-[#F5F1EB] text-sm font-medium rounded-md hover:bg-[#1C1917] hover:text-[#FAF8F5] dark:hover:bg-[#F5F1EB] dark:hover:text-[#12100E] transition-colors"
          >
            <span>Explore Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>

      {/* Brand Story & Skincare Education */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E6DFD5] dark:border-[#322C26]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#F3EFE9] dark:bg-[#1B1815]">
              <SmartImage
                src="/src/assets/images/editorial_ritual_story_1796899661249.jpg"
                alt="Kira Secret Skincare morning apothecary ritual"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-8">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-[#7C5C3E] dark:text-[#C7A07A]">
                Skincare Education &amp; Ritual
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl text-[#1C1917] dark:text-[#F5F1EB]">
                Formulated around skin barrier longevity
              </h2>
              <p className="mt-4 text-base text-[#57534E] dark:text-[#B5ABA0] leading-relaxed max-w-2xl">
                Healthy radiance begins with a calm, intact moisture barrier. Rather than layering harsh actives, our three-step approach pairs pH-balanced cleansing, humectant-rich serums, and lipid-replenishing moisturizers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-[#E6DFD5] dark:border-[#322C26]">
              <div>
                <p className="text-xs font-medium text-[#7C5C3E] dark:text-[#C7A07A]">01. Purify Gently</p>
                <p className="mt-1.5 text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
                  Use low-foam amino acid cleansers at lukewarm temperatures to remove SPF without stripping natural lipids.
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#7C5C3E] dark:text-[#C7A07A]">02. Treat on Damp Skin</p>
                <p className="mt-1.5 text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
                  Mist with hydrating essence and press in brightening serums while skin is slightly dewy for optimal absorption.
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#7C5C3E] dark:text-[#C7A07A]">03. Seal the Barrier</p>
                <p className="mt-1.5 text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
                  Lock in water-binding actives with ceramide-rich creams morning and night, finishing with SPF during daylight.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Reviews sourced from WooCommerce */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E6DFD5] dark:border-[#322C26]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#57534E] dark:text-[#B5ABA0]">
              Verified Store Reviews
            </p>
            <h2 className="mt-1 font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">
              Notes from our community
            </h2>
          </div>
        </div>

        {reviews.length === 0 ? (
          <div className="bg-[#F3EFE9]/60 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-8 text-center">
            <p className="text-sm text-[#57534E] dark:text-[#B5ABA0]">
              Approved customer reviews from your WooCommerce store appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <div
                    className="flex items-center gap-1 text-[#7C5C3E] dark:text-[#C7A07A]"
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
                  <p className="mt-3 text-sm text-[#1C1917] dark:text-[#F5F1EB] leading-relaxed">
                    “{rev.review}”
                  </p>
                  {rev.product_name && (
                    <p className="mt-2 text-xs text-[#7C5C3E] dark:text-[#C7A07A] line-clamp-1">
                      {rev.product_name}
                    </p>
                  )}
                </div>
                <div className="pt-3 border-t border-[#E6DFD5] dark:border-[#322C26] text-xs text-[#57534E] dark:text-[#B5ABA0] flex items-center justify-between gap-2">
                  <span className="font-medium text-[#1C1917] dark:text-[#F5F1EB]">
                    {rev.reviewer}
                    {rev.verified ? ' · Verified Buyer' : ''}
                  </span>
                  <span>{formatDateShort(rev.date_created)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
