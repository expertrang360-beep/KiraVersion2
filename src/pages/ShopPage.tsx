import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { trackAnalyticsEvent } from '../lib/analytics';
import { cachedApiFetch, getCacheEntry, seedProductCache } from '../lib/clientCache';
import { applyPageSeo, buildCollectionJsonLd } from '../lib/seo';
import type { Product, ProductCategory } from '../types/commerce';

type ShopSort = 'featured' | 'newest' | 'bestselling' | 'price-asc' | 'price-desc' | 'rating';

const VALID_SORTS: readonly ShopSort[] = [
  'featured',
  'newest',
  'bestselling',
  'price-asc',
  'price-desc',
  'rating',
];

function parseSortParam(pathOrSearch: string): ShopSort {
  try {
    const queryIndex = pathOrSearch.indexOf('?');
    const searchStr = queryIndex >= 0 ? pathOrSearch.slice(queryIndex) : pathOrSearch;
    const raw = new URLSearchParams(searchStr).get('sort');
    if (raw && (VALID_SORTS as readonly string[]).includes(raw)) {
      return raw as ShopSort;
    }
  } catch {
    // ignore malformed URL
  }
  return 'featured';
}

interface ShopPageProps {
  categorySlug?: string;
  initialSearch?: string;
}

export function ShopPage({ categorySlug, initialSearch }: ShopPageProps) {
  const { categories, currentPath, navigate, compareIds, currency, recentlyViewedIds } = useStore();

  const [search, setSearch] = useState(initialSearch || '');
  const [selectedCategory, setSelectedCategory] = useState(categorySlug || '');
  const [sort, setSort] = useState<ShopSort>(() =>
    parseSortParam(currentPath || (typeof window !== 'undefined' ? window.location.search : ''))
  );
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [page, setPage] = useState(1);
  const [columns, setColumns] = useState<2 | 3>(2);

  const [products, setProducts] = useState<Product[]>([]);
  const [recentProducts, setRecentProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<ProductCategory | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setSelectedCategory(categorySlug || '');
    setPage(1);
  }, [categorySlug]);

  useEffect(() => {
    setSearch(initialSearch || '');
    setPage(1);
  }, [initialSearch]);

  useEffect(() => {
    const nextSort = parseSortParam(currentPath);
    setSort((prev) => (prev === nextSort ? prev : nextSort));
    setPage(1);
  }, [currentPath]);

  useEffect(() => {
    const siteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin;
    if (selectedCategory) {
      const found = categories.find((c) => c.slug === selectedCategory) || null;
      setActiveCategory(found);
      const title = `${found?.name || selectedCategory} – Kira Secret Skincare`;
      const description =
        found?.description || 'Explore curated skincare formulations by Kira Secret Skincare.';
      const canonicalPath = `/product-category/${selectedCategory}`;
      applyPageSeo({
        title,
        description,
        canonicalPath,
        jsonLd: buildCollectionJsonLd(found?.name || selectedCategory, description, canonicalPath, siteUrl, products),
      });
    } else if (search) {
      setActiveCategory(null);
      const title = `Search: ${search} – Kira Secret Skincare`;
      const description = `Browse skincare formulations matching "${search}" at Kira Secret Skincare.`;
      const canonicalPath = `/search?q=${encodeURIComponent(search)}`;
      applyPageSeo({
        title,
        description,
        canonicalPath,
        noIndex: true,
        jsonLd: buildCollectionJsonLd(title, description, canonicalPath, siteUrl, products),
      });
    } else {
      setActiveCategory(null);
      const title = 'Shop All Skincare – Kira Secret Skincare';
      const description =
        'Browse all serums, barrier creams, gentle cleansers, and botanical essences from Kira Secret Skincare.';
      const canonicalPath = '/shop';
      applyPageSeo({
        title,
        description,
        canonicalPath,
        jsonLd: buildCollectionJsonLd('Shop All Skincare', description, canonicalPath, siteUrl, products),
      });
    }
  }, [selectedCategory, search, categories, products]);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    const rate = currency.rateFromNgn > 0 ? currency.rateFromNgn : 1;
    const minPriceNgn = minPrice.trim() ? Math.floor(Number(minPrice) / rate) : undefined;
    const maxPriceNgn = maxPrice.trim() ? Math.ceil(Number(maxPrice) / rate) : undefined;

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('perPage', '16');
    params.set('sort', sort);
    if (selectedCategory) params.set('category', selectedCategory);
    if (search.trim()) params.set('search', search.trim());
    if (inStockOnly) params.set('inStock', 'true');
    if (minPriceNgn !== undefined && Number.isFinite(minPriceNgn)) {
      params.set('minPrice', String(minPriceNgn));
    }
    if (maxPriceNgn !== undefined && Number.isFinite(maxPriceNgn)) {
      params.set('maxPrice', String(maxPriceNgn));
    }

    const queryStr = params.toString();
    const cacheKey = `shop:list:${queryStr}`;
    const existing = reloadTick === 0 ? getCacheEntry<{ products: Product[]; total: number; totalPages: number }>(cacheKey) : null;

    if (existing?.data?.products && existing.data.products.length > 0) {
      setProducts(existing.data.products);
      setTotal(existing.data.total || 0);
      setTotalPages(existing.data.totalPages || 1);
      seedProductCache(existing.data.products);
      setLoading(false);
    } else {
      setLoading(true);
    }

    cachedApiFetch<{
      products: Product[];
      total: number;
      totalPages: number;
    }>(cacheKey, `/api/products?${queryStr}`, {
      ttlMs: 1000 * 60 * 10,
      forceRefresh: reloadTick > 0,
      onUpdate: (fresh) => {
        if (cancelled) return;
        const list = fresh.products || [];
        if (list.length > 0) {
          seedProductCache(list);
          setProducts(list);
          setTotal(fresh.total || list.length);
          setTotalPages(fresh.totalPages || 1);
        }
      },
    })
      .then((res) => {
        if (cancelled) return;
        const list = res.products || [];
        seedProductCache(list);
        setProducts(list);
        setTotal(res.total || list.length);
        setTotalPages(res.totalPages || 1);
        if (search.trim()) {
          trackAnalyticsEvent({
            type: 'search',
            searchQuery: search.trim(),
            resultsCount: res.total || list.length,
          });
        }
      })
      .catch((err) => {
        if (cancelled || (existing?.data?.products && existing.data.products.length > 0)) return;
        setError(err instanceof Error ? err.message : 'Unable to load catalog');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, sort, selectedCategory, search, inStockOnly, minPrice, maxPrice, currency.rateFromNgn, reloadTick]);

  useEffect(() => {
    if (!recentlyViewedIds.length) {
      setRecentProducts([]);
      return;
    }
    let cancelled = false;
    const idsStr = recentlyViewedIds.slice(0, 4).join(',');
    cachedApiFetch<{ products: Product[] }>(
      `products:by-ids:${idsStr}`,
      `/api/products/by-ids?ids=${idsStr}`,
      { ttlMs: 1000 * 60 * 10 }
    )
      .then((res) => {
        if (cancelled) return;
        const list = res.products || [];
        seedProductCache(list);
        setRecentProducts(list);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [recentlyViewedIds]);

  const handleCategorySwitch = (slug: string) => {
    setPage(1);
    setSelectedCategory(slug);
    if (slug) {
      navigate(`/product-category/${slug}`);
    } else {
      navigate('/shop');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="border-b border-[#E2E8F0] dark:border-[#25344D] pb-8">
        <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
          {activeCategory ? 'Collection' : initialSearch ? 'Search Results' : 'All Formulations'}
        </p>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl text-[#172337] dark:text-[#F8FAFC]">
          {activeCategory
            ? activeCategory.name
            : initialSearch
              ? `Results for “${initialSearch}”`
              : 'Shop Skincare'}
        </h1>
        {activeCategory?.description && (
          <p className="mt-3 text-base text-[#526075] dark:text-[#94A3B8] max-w-2xl">
            {activeCategory.description}
          </p>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="py-6 border-b border-[#E2E8F0] dark:border-[#25344D] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-nowrap overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap items-center gap-2 -mx-1 px-1">
            <button
              type="button"
              onClick={() => handleCategorySwitch('')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === ''
                  ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                  : 'bg-[#F4F7FC] dark:bg-[#131C2E] text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategorySwitch(cat.slug)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat.slug
                    ? 'bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D]'
                    : 'bg-[#F4F7FC] dark:bg-[#131C2E] text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {cat.name}{' '}
                <span className={selectedCategory === cat.slug ? 'opacity-75' : 'opacity-70'}>
                  ({cat.count})
                </span>
              </button>
            ))}
          </div>

          {/* Search & Sort */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-[#526075] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <label htmlFor="shop-keyword-filter" className="sr-only">
                Filter products by keyword
              </label>
              <input
                id="shop-keyword-filter"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter by keyword..."
                className="w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md pl-9 pr-3 py-2 text-xs text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
              />
            </div>

            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as typeof sort);
                setPage(1);
              }}
              className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3 py-2 text-xs text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="bestselling">Sort: Bestselling</option>
              <option value="newest">Sort: Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
            </select>
          </div>
        </div>

        {/* Secondary Price & Stock Row */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#526075] dark:text-[#94A3B8]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#172337] dark:text-[#F8FAFC]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Refine:
            </span>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-[#172337] dark:accent-[#60A5FA]"
              />
              <span>In stock only</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                aria-label="Minimum price"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                placeholder={`Min (${currency.symbol})`}
                className="w-24 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-2.5 py-1.5 text-xs text-[#172337] dark:text-[#F8FAFC] tabular-nums"
              />
              <span>—</span>
              <input
                type="number"
                min={0}
                aria-label="Maximum price"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                placeholder={`Max (${currency.symbol})`}
                className="w-24 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-2.5 py-1.5 text-xs text-[#172337] dark:text-[#F8FAFC] tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-4 tabular-nums">
            {(selectedCategory || search || inStockOnly || minPrice || maxPrice) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('');
                  setMinPrice('');
                  setMaxPrice('');
                  setInStockOnly(false);
                  setPage(1);
                  navigate('/shop');
                }}
                className="underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                Clear filters
              </button>
            )}
            <div className="hidden md:inline-flex items-center gap-1 p-0.5 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-md">
              <button
                type="button"
                onClick={() => setColumns(2)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                  columns === 2
                    ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                    : 'text-[#526075] dark:text-[#94A3B8]'
                }`}
              >
                2 Columns
              </button>
              <button
                type="button"
                onClick={() => setColumns(3)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                  columns === 3
                    ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                    : 'text-[#526075] dark:text-[#94A3B8]'
                }`}
              >
                3 Columns
              </button>
            </div>
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => navigate('/wishlist')}
                className="underline text-[#2370F4] dark:text-[#60A5FA] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
              >
                Compare Selected ({compareIds.length})
              </button>
            )}
            <span>
              {total} {total === 1 ? 'formulation' : 'formulations'}
            </span>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      <div className="pt-8">
        {error ? (
          <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-8 text-center">
            <p className="text-sm text-[#991B1B] dark:text-[#FCA5A5]">{error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="mt-4 px-5 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs rounded-md"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div
            className={`grid grid-cols-2 gap-4 sm:gap-6 lg:gap-8 ${
              columns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
            }`}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg" />
                <div className="h-4 w-3/4 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                <div className="h-4 w-1/2 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="bg-[#F4F7FC]/60 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-8 sm:p-12 text-center space-y-5">
            <div>
              <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                No formulations match these filters
              </p>
              <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8]">
                Try clearing your search keyword or exploring a popular skincare concern below.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {['Halfcast', 'Glow Oil', 'Face Cream', 'Shower Gel', 'Serum', 'Organic Powder'].map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setSelectedCategory('');
                    setMinPrice('');
                    setMaxPrice('');
                    setInStockOnly(false);
                    setPage(1);
                    setSearch(term);
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors"
                >
                  {term}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCategory('');
                setMinPrice('');
                setMaxPrice('');
                setInStockOnly(false);
                navigate('/shop');
              }}
              className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            <div
              className={`grid grid-cols-2 gap-4 sm:gap-6 lg:gap-8 ${
                columns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
              }`}
            >
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-12 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] rounded-md text-xs font-medium disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="px-4 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] rounded-md text-xs font-medium disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Recently Viewed Formulations */}
      {recentProducts.length > 0 && (
        <section className="mt-16 pt-12 border-t border-[#E2E8F0] dark:border-[#25344D]">
          <div className="mb-6">
            <p className="text-xs uppercase tracking-[0.16em] text-[#526075] dark:text-[#94A3B8]">
              Your Session History
            </p>
            <h2 className="mt-1 font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">
              Recently Viewed
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {recentProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
