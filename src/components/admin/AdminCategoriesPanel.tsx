import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/apiClient';
import { clearClientCache } from '../../lib/clientCache';
import type { ProductCategory } from '../../types/commerce';

export interface AdminManagedCategory extends ProductCategory {
  visible: boolean;
}

interface AdminCategoriesResponse {
  categories: AdminManagedCategory[];
  totalCount: number;
  visibleCount: number;
  hiddenCount: number;
  reasonNote: string;
  updatedAt: string;
}

export function AdminCategoriesPanel({
  adminToken,
  onStatusMessage,
}: {
  adminToken: string;
  onStatusMessage: (msg: string) => void;
}) {
  const { refreshCategories } = useStore();
  const [items, setItems] = useState<AdminManagedCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'visible' | 'hidden'>('all');
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmPauseAll, setConfirmPauseAll] = useState(false);
  const [reasonNote, setReasonNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  const authHeaders = useMemo(
    () => (adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined),
    [adminToken]
  );

  const syncStorefrontCaches = useCallback(async () => {
    clearClientCache();
    await refreshCategories().catch(() => null);
  }, [refreshCategories]);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<AdminCategoriesResponse>('/api/admin/categories', {
        headers: authHeaders,
      });
      setItems(data.categories || []);
      setReasonNote(data.reasonNote || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load categories.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const handleToggle = async (cat: AdminManagedCategory) => {
    const nextVisible = !cat.visible;
    setTogglingSlug(cat.slug);
    setError(null);
    try {
      const res = await apiRequest<AdminCategoriesResponse>('/api/admin/categories/visibility', {
        method: 'PATCH',
        headers: authHeaders,
        body: {
          slug: cat.slug,
          id: cat.id,
          visible: nextVisible,
        },
      });
      setItems(res.categories || []);
      await syncStorefrontCaches();
      onStatusMessage(
        nextVisible
          ? `"${cat.name}" is now visible on the store.`
          : `"${cat.name}" is now switched off and hidden from customers.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update category visibility.');
    } finally {
      setTogglingSlug(null);
    }
  };

  const handleBulk = async (visible: boolean) => {
    setBulkBusy(true);
    setError(null);
    setConfirmPauseAll(false);
    try {
      const res = await apiRequest<AdminCategoriesResponse>(
        '/api/admin/categories/bulk-visibility',
        {
          method: 'PATCH',
          headers: authHeaders,
          body: {
            categories: items.map((c) => ({ slug: c.slug, id: c.id })),
            visible,
          },
        }
      );
      setItems(res.categories || []);
      await syncStorefrontCaches();
      onStatusMessage(
        visible
          ? 'All categories are now switched ON and visible.'
          : 'All categories are now switched OFF for the holiday break.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update categories.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNote(true);
    setNoteSaved(false);
    setError(null);
    try {
      const res = await apiRequest<{ reasonNote: string }>('/api/admin/categories/note', {
        method: 'PATCH',
        headers: authHeaders,
        body: { reasonNote },
      });
      setReasonNote(res.reasonNote);
      setNoteSaved(true);
      onStatusMessage('Paused category notice updated.');
      window.setTimeout(() => setNoteSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save notice.');
    } finally {
      setSavingNote(false);
    }
  };

  const visibleCount = items.filter((c) => c.visible).length;
  const hiddenCount = items.length - visibleCount;

  const filtered = items.filter((cat) => {
    if (filterMode === 'visible' && !cat.visible) return false;
    if (filterMode === 'hidden' && cat.visible) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      cat.name.toLowerCase().includes(q) ||
      cat.slug.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Info Banner & Quick Summary */}
      <div className="bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC]">
            Festive &amp; Seasonal Category Availability
          </h3>
          <p className="text-xs text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            Switch off any category whose products are temporarily unavailable during market closure. Hidden categories and all products inside them are removed from the homepage, shop, search, and blocked from cart/checkout immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0 tabular-nums">
          <div className="text-xs text-[#526075] dark:text-[#94A3B8]">
            <span className="font-semibold text-[#16A34A] dark:text-[#4ADE80]">{visibleCount} ON</span>
            <span className="mx-2 opacity-50">·</span>
            <span className="font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">{hiddenCount} OFF</span>
          </div>

          <button
            type="button"
            disabled={bulkBusy || hiddenCount === 0}
            onClick={() => handleBulk(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-40 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Turn All On</span>
          </button>

          {confirmPauseAll ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulk(false)}
                className="px-3 py-2 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold rounded-md whitespace-nowrap"
              >
                Confirm Pause All
              </button>
              <button
                type="button"
                onClick={() => setConfirmPauseAll(false)}
                className="px-2.5 py-2 border border-[#E2E8F0] dark:border-[#25344D] text-xs font-medium rounded-md text-[#172337] dark:text-[#F8FAFC]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={bulkBusy || visibleCount === 0}
              onClick={() => setConfirmPauseAll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E2E8F0] dark:border-[#25344D] hover:border-[#B91C1C] text-[#B91C1C] dark:text-[#FCA5A5] disabled:opacity-40 text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Pause All</span>
            </button>
          )}
        </div>
      </div>

      {/* Customer-Facing Notice for Blocked Paused Cart/Checkout Attempts */}
      <form
        onSubmit={handleSaveNote}
        className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-4 sm:p-5 space-y-2.5"
      >
        <label
          htmlFor="category-pause-note"
          className="block text-xs font-semibold text-[#172337] dark:text-[#F8FAFC]"
        >
          Message shown if a customer tries to buy an item from a switched-off category
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="category-pause-note"
            type="text"
            maxLength={280}
            value={reasonNote}
            onChange={(e) => setReasonNote(e.target.value)}
            placeholder="Temporarily paused during the festive market break..."
            className="flex-1 bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4]"
          />
          <button
            type="submit"
            disabled={savingNote}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-white dark:text-[#0B111D] text-xs font-semibold rounded-md whitespace-nowrap disabled:opacity-60"
          >
            {savingNote ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : noteSaved ? (
              <Check className="w-3.5 h-3.5" />
            ) : null}
            <span>{noteSaved ? 'Saved' : 'Save Message'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#451A1A] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5] text-xs rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#526075] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-md pl-9 pr-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4]"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-lg">
            {(
              [
                { id: 'all', label: `All (${items.length})` },
                { id: 'visible', label: `ON (${visibleCount})` },
                { id: 'hidden', label: `OFF (${hiddenCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  filterMode === opt.id
                    ? 'bg-white dark:bg-[#172337] text-[#172337] dark:text-[#F8FAFC] shadow-xs'
                    : 'text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadCategories()}
            aria-label="Refresh categories"
            className="w-9 h-9 rounded-md border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Category Toggle Table */}
      <div className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
            Loading categories...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
            No categories match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-[#25344D] text-xs text-[#526075] dark:text-[#94A3B8] bg-[#F4F7FC]/60 dark:bg-[#131C2E]">
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Products</th>
                  <th className="py-3 px-4 font-medium">Storefront Status</th>
                  <th className="py-3 px-4 font-medium text-right">Show on Site</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
                {filtered.map((cat) => {
                  const busy = togglingSlug === cat.slug || bulkBusy;
                  return (
                    <tr
                      key={cat.id}
                      className={`transition-colors ${
                        cat.visible
                          ? 'hover:bg-[#F4F7FC]/50 dark:hover:bg-[#131C2E]/60'
                          : 'bg-[#FEF2F2]/40 dark:bg-[#2A1414]/30'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-md overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] shrink-0 flex items-center justify-center">
                            {cat.image?.src ? (
                              <img
                                src={cat.image.src}
                                alt={cat.name}
                                className={`w-full h-full object-cover ${cat.visible ? '' : 'opacity-45 grayscale'}`}
                              />
                            ) : (
                              <span className="text-[11px] font-semibold text-[#526075] dark:text-[#94A3B8]">
                                {cat.name.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p
                              className={`font-medium truncate max-w-xs ${
                                cat.visible
                                  ? 'text-[#172337] dark:text-[#F8FAFC]'
                                  : 'text-[#526075] dark:text-[#94A3B8] line-through'
                              }`}
                            >
                              {cat.name}
                            </p>
                            <p className="text-[11px] text-[#526075] dark:text-[#94A3B8] truncate">
                              /{cat.slug}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#526075] dark:text-[#94A3B8] tabular-nums">
                        {cat.count} {cat.count === 1 ? 'product' : 'products'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            cat.visible
                              ? 'text-[#16A34A] dark:text-[#4ADE80]'
                              : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {cat.visible ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Visible (Open for Orders)</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Switched Off (Hidden)</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cat.visible}
                          aria-label={`${cat.visible ? 'Switch off' : 'Switch on'} ${cat.name}`}
                          disabled={busy}
                          onClick={() => void handleToggle(cat)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4] disabled:opacity-50 ${
                            cat.visible
                              ? 'bg-[#16A34A]'
                              : 'bg-[#CBD5E1] dark:bg-[#334155]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              cat.visible ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
