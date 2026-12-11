import { useEffect, useState } from 'react';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { cachedApiFetch, getCacheEntry, seedProductCache } from '../lib/clientCache';
import { applyPageSeo } from '../lib/seo';
import type { Product } from '../types/commerce';

export function WishlistPage() {
  const {
    wishlistIds,
    clearWishlist,
    compareIds,
    toggleCompare,
    addToCart,
    setCartDrawerOpen,
    openProductModal,
    navigate,
    showToast,
    formatPrice,
  } = useStore();
  const [resolvedProducts, setResolvedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchAdding, setBatchAdding] = useState(false);

  useEffect(() => {
    applyPageSeo({
      title: 'Wishlist & Formula Comparison – Kira Secret Skincare',
      description: 'Review your saved Kira Secret Skincare wishlist and compare formulations side by side.',
      canonicalPath: '/wishlist',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    const combinedIds = Array.from(new Set([...wishlistIds, ...compareIds])).sort((a, b) => a - b);
    if (!combinedIds.length) {
      setResolvedProducts([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    const cacheKey = `products:ids:${combinedIds.join(',')}`;
    const cached = getCacheEntry<{ products: Product[] }>(cacheKey);
    if (cached?.data?.products) {
      setResolvedProducts(cached.data.products);
      seedProductCache(cached.data.products);
      setLoading(false);
    } else {
      setLoading(true);
    }

    cachedApiFetch<{ products: Product[] }>(
      cacheKey,
      `/api/products/by-ids?ids=${combinedIds.join(',')}`,
      {
        ttlMs: 1000 * 60 * 10,
        onUpdate: (fresh) => {
          if (cancelled) return;
          const items = fresh.products || [];
          setResolvedProducts(items);
          seedProductCache(items);
        },
      }
    )
      .then((res) => {
        if (cancelled) return;
        const items = res.products || [];
        setResolvedProducts(items);
        seedProductCache(items);
      })
      .catch(() => {
        if (!cancelled && !cached?.data) setResolvedProducts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wishlistIds, compareIds]);

  const wishlistedProducts = resolvedProducts.filter((p) => wishlistIds.includes(p.id));
  const comparedProducts = resolvedProducts.filter((p) => compareIds.includes(p.id));
  const simpleInStockWishlist = wishlistedProducts.filter(
    (p) => p.stock_status === 'instock' && p.type !== 'variable'
  );

  const handleMoveAllToBag = async () => {
    if (!simpleInStockWishlist.length) return;
    setBatchAdding(true);
    try {
      for (const prod of simpleInStockWishlist) {
        await addToCart(prod.id, 1, undefined, { product: prod, openDrawer: false });
      }
      setCartDrawerOpen(true);
      showToast(`Added ${simpleInStockWishlist.length} formulation(s) to bag`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add some items');
    } finally {
      setBatchAdding(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
      <section>
        <div className="border-b border-[#E2E8F0] dark:border-[#25344D] pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl text-[#172337] dark:text-[#F8FAFC]">Saved Wishlist</h1>
            <p className="mt-1 text-sm text-[#526075] dark:text-[#94A3B8]">
              Saved items stay in your browser and synchronize to your customer account when signed in.
            </p>
          </div>

          {wishlistedProducts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              {simpleInStockWishlist.length > 0 && (
                <button
                  type="button"
                  disabled={batchAdding}
                  onClick={handleMoveAllToBag}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors disabled:opacity-60"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>
                    {batchAdding
                      ? 'Adding...'
                      : `Add In-Stock (${simpleInStockWishlist.length}) to Bag`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void clearWishlist()}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] text-[#526075] dark:text-[#94A3B8] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] text-xs font-medium rounded-md transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Wishlist</span>
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-8">
            {[1, 2].map((n) => (
              <div key={n} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg" />
                <div className="h-4 w-2/3 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
                <div className="h-4 w-1/3 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
              </div>
            ))}
          </div>
        ) : wishlistedProducts.length === 0 ? (
          <div className="mt-8 bg-[#F4F7FC]/60 dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-lg p-12 text-center">
            <p className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">No items saved yet</p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-5 px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors"
            >
              Browse Formulations
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-8">
            {wishlistedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* Formula Comparison Section */}
      {comparedProducts.length > 0 && (
        <section className="pt-8 border-t border-[#E2E8F0] dark:border-[#25344D]">
          <h2 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC] mb-6">Formula Comparison</h2>
          <div className="overflow-x-auto bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] dark:border-[#25344D]">
                <tr>
                  <th className="py-4 px-5 text-xs uppercase text-[#526075] dark:text-[#94A3B8] w-44">Attribute</th>
                  {comparedProducts.map((p) => (
                    <th key={p.id} className="py-4 px-5 font-medium text-[#172337] dark:text-[#F8FAFC] min-w-[200px]">
                      <div className="flex items-center justify-between gap-2">
                        <a
                          href={`/product/${p.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            openProductModal(p);
                          }}
                          className="hover:text-[#2370F4] dark:hover:text-[#60A5FA] line-clamp-2"
                        >
                          {p.name}
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id)}
                          className="text-xs underline text-[#526075] dark:text-[#94A3B8] font-normal shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D] text-[#172337] dark:text-[#F8FAFC]">
                <tr>
                  <td className="py-3.5 px-5 text-[#526075] dark:text-[#94A3B8]">Price</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5 tabular-nums font-semibold">
                      {formatPrice(p.price)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#526075] dark:text-[#94A3B8]">Category</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5">
                      {p.categories.map((c) => c.name).join(', ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#526075] dark:text-[#94A3B8]">Availability</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5">
                      {p.stock_status === 'instock' ? 'In Stock' : 'Out of Stock'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#526075] dark:text-[#94A3B8]">Key Focus</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5 text-[#526075] dark:text-[#94A3B8]">
                      {p.short_description}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#526075] dark:text-[#94A3B8]">Action</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5">
                      <button
                        type="button"
                        disabled={p.stock_status === 'outofstock'}
                        onClick={async () => {
                          if (p.type === 'variable') {
                            openProductModal(p);
                            return;
                          }
                          try {
                            await addToCart(p.id, 1, undefined, { product: p });
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Unable to add item');
                          }
                        }}
                        className="px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md disabled:bg-[#E2E8F0] dark:disabled:bg-[#25344D] disabled:text-[#526075] dark:disabled:text-[#8E8479]"
                      >
                        {p.stock_status === 'outofstock'
                          ? 'Sold Out'
                          : p.type === 'variable'
                            ? 'Select Option'
                            : 'Add to Bag'}
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
