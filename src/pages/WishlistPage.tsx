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
        <div className="border-b border-[#E6DFD5] dark:border-[#322C26] pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">Saved Wishlist</h1>
            <p className="mt-1 text-sm text-[#57534E] dark:text-[#B5ABA0]">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors disabled:opacity-60"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#E6DFD5] dark:border-[#322C26] text-[#57534E] dark:text-[#B5ABA0] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] text-xs font-medium rounded-md transition-colors"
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
                <div className="aspect-[4/3] bg-[#F3EFE9] dark:bg-[#1B1815] rounded-lg" />
                <div className="h-4 w-2/3 bg-[#F3EFE9] dark:bg-[#1B1815] rounded" />
                <div className="h-4 w-1/3 bg-[#F3EFE9] dark:bg-[#1B1815] rounded" />
              </div>
            ))}
          </div>
        ) : wishlistedProducts.length === 0 ? (
          <div className="mt-8 bg-[#F3EFE9]/60 dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-lg p-12 text-center">
            <p className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">No items saved yet</p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-5 px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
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
        <section className="pt-8 border-t border-[#E6DFD5] dark:border-[#322C26]">
          <h2 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB] mb-6">Formula Comparison</h2>
          <div className="overflow-x-auto bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6DFD5] dark:border-[#322C26]">
                <tr>
                  <th className="py-4 px-5 text-xs uppercase text-[#57534E] dark:text-[#B5ABA0] w-44">Attribute</th>
                  {comparedProducts.map((p) => (
                    <th key={p.id} className="py-4 px-5 font-medium text-[#1C1917] dark:text-[#F5F1EB] min-w-[200px]">
                      <div className="flex items-center justify-between gap-2">
                        <a
                          href={`/product/${p.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            openProductModal(p);
                          }}
                          className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A] line-clamp-2"
                        >
                          {p.name}
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id)}
                          className="text-xs underline text-[#57534E] dark:text-[#B5ABA0] font-normal shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DFD5] dark:divide-[#322C26] text-[#1C1917] dark:text-[#F5F1EB]">
                <tr>
                  <td className="py-3.5 px-5 text-[#57534E] dark:text-[#B5ABA0]">Price</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5 tabular-nums font-semibold">
                      {formatPrice(p.price)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#57534E] dark:text-[#B5ABA0]">Category</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5">
                      {p.categories.map((c) => c.name).join(', ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#57534E] dark:text-[#B5ABA0]">Availability</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5">
                      {p.stock_status === 'instock' ? 'In Stock' : 'Out of Stock'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#57534E] dark:text-[#B5ABA0]">Key Focus</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-3.5 px-5 text-[#57534E] dark:text-[#B5ABA0]">
                      {p.short_description}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 text-[#57534E] dark:text-[#B5ABA0]">Action</td>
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
                        className="px-4 py-2 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md disabled:bg-[#E6DFD5] dark:disabled:bg-[#322C26] disabled:text-[#57534E] dark:disabled:text-[#8E8479]"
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
