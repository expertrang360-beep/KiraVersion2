import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, getInMemorySessionToken, setInMemoryCartToken, setInMemorySessionToken } from '../lib/apiClient';
import { initAnalyticsConfig, trackAnalyticsEvent } from '../lib/analytics';
import { cachedApiFetch, getCacheEntry, getCachedProductById, setCacheEntry } from '../lib/clientCache';
import { DEFAULT_NGN_CURRENCY, formatConvertedMoney } from '../lib/format';
import type {
  CartItem,
  CartState,
  CurrencyCode,
  CurrencyFeed,
  CurrencyOption,
  CustomerAddress,
  CustomerProfile,
  IntegrationHealthStatus,
  Product,
  ProductCategory,
  ShippingConfiguration,
  ShippingDestination,
  ShippingRatesResponse,
} from '../types/commerce';

const GUEST_WISHLIST_KEY = 'kira_guest_wishlist_ids';
const THEME_STORAGE_KEY = 'kira_theme';
const CURRENCY_STORAGE_KEY = 'kira_currency';
const RECENTLY_VIEWED_KEY = 'kira_recently_viewed_ids';
const CART_SNAPSHOT_KEY = 'kira_cart_snapshot_v1';

export type ThemeMode = 'light' | 'dark';

const FALLBACK_CURRENCIES: CurrencyOption[] = [
  DEFAULT_NGN_CURRENCY,
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US', rateFromNgn: 0.00063, minorUnit: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB', rateFromNgn: 0.0005, minorUnit: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE', rateFromNgn: 0.00059, minorUnit: 2 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', locale: 'en-CA', rateFromNgn: 0.00088, minorUnit: 2 },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi', locale: 'en-GH', rateFromNgn: 0.0095, minorUnit: 2 },
  { code: 'XAF', symbol: 'FCFA', name: 'Central African CFA', locale: 'fr-CM', rateFromNgn: 0.39, minorUnit: 0 },
];

const EMPTY_CART: CartState = {
  items: [],
  item_count: 0,
  coupons: [],
  shipping_rates: [],
  shipping_packages: [],
  selected_shipping_rate: null,
  needs_shipping: false,
  has_calculated_shipping: false,
  currency: { code: 'NGN', symbol: '₦', minor_unit: 0 },
  totals: {
    subtotal: '0',
    discount_total: '0',
    shipping_total: '0',
    tax_total: '0',
    total: '0',
  },
  source: 'woocommerce-store-api',
};

function deriveUnavailableReason(nextCart: CartState): string | null {
  if (!nextCart.items.length || nextCart.needs_shipping === false) return null;
  if (nextCart.shipping_rates.length > 0) return null;
  const destCountry =
    nextCart.shipping_packages?.[0]?.destination?.country || nextCart.shipping_address?.country;
  if (!destCountry) return null;
  return 'No shipping methods are currently available for this delivery destination. Please verify your country and state or contact support.';
}

function readSavedCart(): CartState {
  try {
    const raw = localStorage.getItem(CART_SNAPSHOT_KEY);
    if (!raw) return EMPTY_CART;
    const parsed = JSON.parse(raw) as CartState;
    if (parsed && Array.isArray(parsed.items) && parsed.totals) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return EMPTY_CART;
}

function saveCartSnapshot(nextCart: CartState): void {
  try {
    localStorage.setItem(CART_SNAPSHOT_KEY, JSON.stringify(nextCart));
  } catch {
    // ignore storage quota errors
  }
}

function recomputeOptimisticTotals(baseCart: CartState, items: CartItem[]): CartState {
  const subtotalNum = items.reduce((sum, item) => sum + Number(item.line_total || 0), 0);
  const discountNum = Number(baseCart.totals.discount_total || 0);
  const shippingNum = items.length > 0 ? Number(baseCart.totals.shipping_total || 0) : 0;
  const taxNum = items.length > 0 ? Number(baseCart.totals.tax_total || 0) : 0;
  const totalNum = Math.max(0, subtotalNum - discountNum + shippingNum + taxNum);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    ...baseCart,
    items,
    item_count: itemCount,
    totals: {
      ...baseCart.totals,
      subtotal: subtotalNum.toFixed(baseCart.currency.minor_unit || 2),
      shipping_total: shippingNum.toFixed(baseCart.currency.minor_unit || 2),
      total: totalNum.toFixed(baseCart.currency.minor_unit || 2),
    },
  };
}

interface AddToCartOptions {
  openDrawer?: boolean;
  product?: Product;
}

export interface AdminAuthStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  authenticated: boolean;
}

interface StoreContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  currencies: CurrencyOption[];
  currency: CurrencyOption;
  currencyFeedSource: 'live-fx' | 'baseline';
  currencyUpdatedAt: string | null;
  setCurrencyCode: (code: CurrencyCode) => void;
  formatPrice: (value: string | number | undefined | null, sourceCurrencyCode?: string) => string;
  shippingConfig: ShippingConfiguration | null;
  refreshShippingConfig: () => Promise<void>;
  recentlyViewedIds: number[];
  recordProductView: (productId: number) => void;
  cart: CartState;
  cartLoading: boolean;
  cartSyncing: boolean;
  shippingLoading: boolean;
  shippingError: string | null;
  shippingUnavailableReason: string | null;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  quickViewSlug: string | null;
  quickViewPreview: Product | null;
  openProductModal: (target: string | Product) => void;
  closeProductModal: () => void;
  orderModalOpen: boolean;
  openOrderModal: () => void;
  closeOrderModal: () => void;
  customer: CustomerProfile | null;
  authLoading: boolean;
  categories: ProductCategory[];
  categoriesLoading: boolean;
  wishlistIds: number[];
  compareIds: number[];
  health: IntegrationHealthStatus | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  navigate: (to: string) => void;
  currentPath: string;
  refreshCart: () => Promise<void>;
  addToCart: (
    productId: number,
    quantity?: number,
    variationId?: number,
    options?: AddToCartOptions
  ) => Promise<void>;
  buyNow: (product: Product, quantity?: number, variationId?: number) => Promise<void>;
  updateCartQuantity: (key: string, quantity: number) => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: (code: string) => Promise<void>;
  calculateShippingRates: (destination?: Partial<ShippingDestination>) => Promise<ShippingRatesResponse | null>;
  updateShippingAddress: (
    address:
      | Partial<CustomerAddress>
      | { billing?: Partial<CustomerAddress>; shipping?: Partial<CustomerAddress> }
  ) => Promise<ShippingRatesResponse>;
  selectShippingMethod: (rateId: string, packageId?: number) => Promise<ShippingRatesResponse>;
  selectShippingRate: (rateId: string, packageId?: number) => Promise<void>;
  updateCartShippingAddress: (address: Partial<CustomerAddress>) => Promise<void>;
  toggleWishlist: (productId: number) => Promise<void>;
  clearWishlist: () => Promise<void>;
  toggleCompare: (productId: number) => void;
  loginCustomer: (email: string, password: string) => Promise<void>;
  registerCustomerAccount: (input: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => Promise<void>;
  logoutCustomer: () => Promise<void>;
  refreshSession: () => Promise<void>;
  adminToken: string | null;
  adminStatus: AdminAuthStatus | null;
  adminStatusLoading: boolean;
  refreshAdminStatus: (tokenOverride?: string | null) => Promise<void>;
  claimAdminPasscode: (passcode: string) => Promise<void>;
  unlockAdminPasscode: (passcode: string) => Promise<void>;
  lockAdminSession: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function readIdList(key: string): number[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter((n) => n > 0) : [];
  } catch {
    return [];
  }
}

function readSavedTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function readSavedCurrency(): CurrencyCode {
  try {
    const raw = (localStorage.getItem(CURRENCY_STORAGE_KEY) || 'NGN').toUpperCase();
    const valid = FALLBACK_CURRENCIES.some((c) => c.code === raw);
    return valid ? (raw as CurrencyCode) : 'NGN';
  } catch {
    return 'NGN';
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [currentPath, setCurrentPath] = useState<string>(
    () => window.location.pathname + window.location.search
  );
  const [theme, setThemeState] = useState<ThemeMode>(() => readSavedTheme());
  const [currencies, setCurrencies] = useState<CurrencyOption[]>(FALLBACK_CURRENCIES);
  const [currencyCode, setCurrencyCodeState] = useState<CurrencyCode>(() => readSavedCurrency());
  const [currencyFeedSource, setCurrencyFeedSource] = useState<'live-fx' | 'baseline'>('baseline');
  const [currencyUpdatedAt, setCurrencyUpdatedAt] = useState<string | null>(null);
  const [shippingConfig, setShippingConfig] = useState<ShippingConfiguration | null>(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<number[]>(() =>
    readIdList(RECENTLY_VIEWED_KEY)
  );

  const [cart, setCartState] = useState<CartState>(() => readSavedCart());
  const cartRef = useRef<CartState>(cart);
  const [cartLoading, setCartLoading] = useState<boolean>(() => readSavedCart().items.length === 0);
  const [pendingCartOps, setPendingCartOps] = useState(0);
  const [shippingLoading, setShippingLoading] = useState<boolean>(false);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [shippingUnavailableReason, setShippingUnavailableReason] = useState<string | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState<boolean>(false);

  // Modal system state (avoids jarring page redirects during shopping & ordering)
  const [quickViewSlug, setQuickViewSlug] = useState<string | null>(null);
  const [quickViewPreview, setQuickViewPreview] = useState<Product | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState<boolean>(false);

  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const [categories, setCategories] = useState<ProductCategory[]>(() => {
    const cached = getCacheEntry<{ categories: ProductCategory[] }>('catalog:categories')?.data?.categories;
    return Array.isArray(cached) && cached.length > 0 ? cached : [];
  });
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(() => {
    const cached = getCacheEntry<{ categories: ProductCategory[] }>('catalog:categories')?.data?.categories;
    return !(Array.isArray(cached) && cached.length > 0);
  });
  const [wishlistIds, setWishlistIds] = useState<number[]>(() => readIdList(GUEST_WISHLIST_KEY));
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [health, setHealth] = useState<IntegrationHealthStatus | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Admin auth token stays strictly in JS memory (never written to localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus | null>(null);
  const [adminStatusLoading, setAdminStatusLoading] = useState<boolean>(true);

  const setCart = useCallback((nextOrUpdater: CartState | ((prev: CartState) => CartState)) => {
    setCartState((prev) => {
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
      cartRef.current = next;
      saveCartSnapshot(next);
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setCurrencyCode = useCallback(
    (code: CurrencyCode) => {
      setCurrencyCodeState(code);
      try {
        localStorage.setItem(CURRENCY_STORAGE_KEY, code);
      } catch {
        // ignore storage quota errors
      }
      const match = currencies.find((c) => c.code === code);
      if (match) {
        showToast(`Display currency switched to ${match.code} (${match.symbol})`);
      }
    },
    [currencies, showToast]
  );

  const currency = useMemo(
    () => currencies.find((c) => c.code === currencyCode) || currencies[0] || DEFAULT_NGN_CURRENCY,
    [currencies, currencyCode]
  );

  const formatPrice = useCallback(
    (value: string | number | undefined | null, sourceCurrencyCode = 'NGN') =>
      formatConvertedMoney(value, currency, sourceCurrencyCode, currencies),
    [currency, currencies]
  );

  const recordProductView = useCallback((productId: number) => {
    if (!productId || productId <= 0) return;
    const cached = getCachedProductById(productId);
    trackAnalyticsEvent({
      type: 'product_view',
      productId,
      productName: cached?.name,
      productSlug: cached?.slug,
      valueNgn: cached ? Number(cached.price || 0) : undefined,
    });
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 6);
      try {
        localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const openProductModal = useCallback((target: string | Product) => {
    setCartDrawerOpen(false);
    setOrderModalOpen(false);
    if (typeof target === 'string') {
      setQuickViewPreview(null);
      setQuickViewSlug(target);
    } else {
      setCacheEntry(`product:id:${target.id}`, target, 1000 * 60 * 20);
      setCacheEntry(`product:slug:${target.slug}`, target, 1000 * 60 * 20);
      setQuickViewPreview(target);
      setQuickViewSlug(target.slug);
    }
  }, []);

  const closeProductModal = useCallback(() => {
    setQuickViewSlug(null);
    setQuickViewPreview(null);
  }, []);

  const openOrderModal = useCallback(() => {
    setCartDrawerOpen(false);
    setQuickViewSlug(null);
    setQuickViewPreview(null);
    setOrderModalOpen(true);
  }, []);

  const closeOrderModal = useCallback(() => {
    setOrderModalOpen(false);
  }, []);

  const navigate = useCallback((to: string) => {
    setQuickViewSlug(null);
    setQuickViewPreview(null);
    setOrderModalOpen(false);
    if (to === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', to);
    setCurrentPath(window.location.pathname + window.location.search);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshCart = useCallback(async () => {
    setCartLoading((prev) => prev && cartRef.current.items.length === 0);
    try {
      const res = await apiRequest<{ cart: CartState; cartToken?: string }>('/api/cart');
      if (res.cartToken) setInMemoryCartToken(res.cartToken);
      setCart(res.cart);
      setShippingUnavailableReason(deriveUnavailableReason(res.cart));
    } catch {
      // Keep current cart snapshot on transient failure
    } finally {
      setCartLoading(false);
    }
  }, [setCart]);

  const refreshShippingConfig = useCallback(async () => {
    try {
      const cfg = await cachedApiFetch<ShippingConfiguration>(
        'shipping:config',
        '/api/shipping/config',
        {
          ttlMs: 1000 * 60 * 5,
          forceRefresh: true,
          onUpdate: (fresh) => setShippingConfig(fresh),
        }
      );
      setShippingConfig(cfg);
    } catch {
      // ignore transient fetch failure
    }
  }, []);

  const syncAccountWishlist = useCallback(async () => {
    const guestList = readIdList(GUEST_WISHLIST_KEY);
    const wl = await apiRequest<{ productIds: number[] }>('/api/account/wishlist').catch(() => ({
      productIds: [] as number[],
    }));
    const remoteList = wl.productIds || [];
    const merged = Array.from(new Set([...guestList, ...remoteList]));
    setWishlistIds(merged);
    if (merged.length > remoteList.length) {
      await apiRequest('/api/account/wishlist', {
        method: 'PUT',
        body: { productIds: merged },
      }).catch(() => null);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const savedToken = typeof window !== 'undefined' ? localStorage.getItem('kira_session_token') : null;
      if (savedToken && !getInMemorySessionToken()) {
        setInMemorySessionToken(savedToken);
      }
      const res = await apiRequest<{ authenticated: boolean; customer: CustomerProfile | null }>(
        '/api/auth/session'
      );
      setCustomer(res.authenticated ? res.customer : null);
      if (res.authenticated) {
        await syncAccountWishlist();
      } else if (savedToken) {
        localStorage.removeItem('kira_session_token');
        setInMemorySessionToken(null);
      }
    } catch {
      setCustomer(null);
    } finally {
      setAuthLoading(false);
    }
  }, [syncAccountWishlist]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('kira_session_token');
      if (saved) {
        setInMemorySessionToken(saved);
      }
    } catch {}
    refreshCart();
    refreshSession();

    cachedApiFetch<ShippingConfiguration>('shipping:config', '/api/shipping/config', {
      ttlMs: 1000 * 60 * 5,
      onUpdate: (cfg) => setShippingConfig(cfg),
    })
      .then((cfg) => setShippingConfig(cfg))
      .catch(() => null);

    cachedApiFetch<{ categories: ProductCategory[] }>('catalog:categories', '/api/categories', {
      ttlMs: 1000 * 60 * 15,
      onUpdate: (res) => {
        if (Array.isArray(res.categories) && res.categories.length > 0) {
          setCategories(res.categories);
        }
      },
    })
      .then((res) => {
        if (Array.isArray(res.categories) && res.categories.length > 0) {
          setCategories(res.categories);
        }
      })
      .catch(() => null)
      .finally(() => setCategoriesLoading(false));

    cachedApiFetch<IntegrationHealthStatus>('store:health', '/api/health', {
      ttlMs: 1000 * 60 * 5,
      onUpdate: (res) => setHealth(res),
    })
      .then((res) => setHealth(res))
      .catch(() => null);

    cachedApiFetch<CurrencyFeed>('store:currencies', '/api/currencies', {
      ttlMs: 1000 * 60 * 15,
      onUpdate: (feed) => {
        if (feed?.currencies?.length) {
          setCurrencies(feed.currencies);
          setCurrencyFeedSource(feed.source);
          setCurrencyUpdatedAt(feed.updatedAt);
        }
      },
    })
      .then((feed) => {
        if (feed?.currencies?.length) {
          setCurrencies(feed.currencies);
          setCurrencyFeedSource(feed.source);
          setCurrencyUpdatedAt(feed.updatedAt);
        }
      })
      .catch(() => null);

    void initAnalyticsConfig();
  }, [refreshCart, refreshSession]);

  const refreshAdminStatus = useCallback(
    async (tokenOverride?: string | null) => {
      const tokenToUse = tokenOverride !== undefined ? tokenOverride : adminToken;
      setAdminStatusLoading(true);
      try {
        const status = await apiRequest<AdminAuthStatus>('/api/admin/status', {
          headers: tokenToUse ? { Authorization: `Bearer ${tokenToUse}` } : undefined,
        });
        setAdminStatus(status);
        if (!status.authenticated && tokenToUse) {
          setAdminToken(null);
        }
      } catch {
        setAdminStatus(null);
      } finally {
        setAdminStatusLoading(false);
      }
    },
    [adminToken]
  );

  const claimAdminPasscode = useCallback(
    async (passcode: string) => {
      const res = await apiRequest<{ adminToken: string; status: AdminAuthStatus }>('/api/admin/claim', {
        method: 'POST',
        body: { passcode },
      });
      setAdminToken(res.adminToken);
      setAdminStatus({ ...res.status, authenticated: true });
      showToast('Store admin passcode claimed and unlocked');
    },
    [showToast]
  );

  const unlockAdminPasscode = useCallback(
    async (passcode: string) => {
      const res = await apiRequest<{ adminToken: string; status: AdminAuthStatus }>('/api/admin/unlock', {
        method: 'POST',
        body: { passcode },
      });
      setAdminToken(res.adminToken);
      setAdminStatus({ ...res.status, authenticated: true });
      showToast('Admin panel unlocked');
    },
    [showToast]
  );

  const lockAdminSession = useCallback(() => {
    setAdminToken(null);
    setAdminStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
    showToast('Admin panel locked');
  }, [showToast]);

  const addToCart = useCallback(
    async (productId: number, quantity = 1, variationId?: number, options?: AddToCartOptions) => {
      const cleanQty = Math.max(1, quantity);
      const shouldOpenDrawer = options?.openDrawer !== false;
      const productSource = options?.product || getCachedProductById(productId);
      const prevSnapshot = cartRef.current;

      // Instant optimistic update using browser-cached product data
      if (productSource) {
        const matchedVar =
          variationId && productSource.variations.length
            ? productSource.variations.find((v) => v.id === variationId)
            : undefined;
        const unitPriceNum = Number(matchedVar?.price || productSource.price || 0);
        const optimisticKey = `opt-${productId}-${variationId || 0}`;

        setCart((curr) => {
          const idx = curr.items.findIndex(
            (i) =>
              (i.id === productId && (i.variation_id || 0) === (variationId || 0)) ||
              i.key === optimisticKey
          );
          let nextItems: CartItem[];
          if (idx >= 0) {
            nextItems = curr.items.map((item, iIdx) => {
              if (iIdx !== idx) return item;
              const nextQty = item.quantity + cleanQty;
              const line = (Number(item.price || unitPriceNum) * nextQty).toFixed(
                curr.currency.minor_unit || 2
              );
              return {
                ...item,
                quantity: nextQty,
                line_subtotal: line,
                line_total: line,
              };
            });
          } else {
            const line = (unitPriceNum * cleanQty).toFixed(curr.currency.minor_unit || 2);
            const newItem: CartItem = {
              key: optimisticKey,
              id: productId,
              variation_id: variationId,
              name: productSource.name,
              slug: productSource.slug,
              sku: matchedVar?.sku || productSource.sku,
              quantity: cleanQty,
              variation: matchedVar
                ? matchedVar.attributes.map((a) => ({ attribute: a.name, value: a.option }))
                : [],
              image: matchedVar?.image?.src || productSource.images[0]?.src || '',
              price: String(unitPriceNum),
              line_subtotal: line,
              line_total: line,
              stock_status: matchedVar?.stock_status || productSource.stock_status,
            };
            nextItems = [...curr.items, newItem];
          }
          return recomputeOptimisticTotals(curr, nextItems);
        });

        if (shouldOpenDrawer) {
          setCartDrawerOpen(true);
        }
        showToast('Added to your shopping bag');
      }

      setPendingCartOps((c) => c + 1);
      try {
        const res = await apiRequest<{ cart: CartState; cartToken?: string }>('/api/cart/add', {
          method: 'POST',
          body: { productId, quantity: cleanQty, variationId },
        });
        if (res.cartToken) setInMemoryCartToken(res.cartToken);
        setCart(res.cart);
        setShippingUnavailableReason(deriveUnavailableReason(res.cart));
        trackAnalyticsEvent({
          type: 'add_to_cart',
          productId,
          productName: productSource?.name,
          productSlug: productSource?.slug,
          quantity: cleanQty,
          valueNgn: productSource ? Number(productSource.price || 0) * cleanQty : undefined,
        });
        if (!productSource) {
          if (shouldOpenDrawer) setCartDrawerOpen(true);
          showToast('Added to your shopping bag');
        }
      } catch (err) {
        if (productSource) {
          setCart(prevSnapshot);
        }
        throw err;
      } finally {
        setPendingCartOps((c) => Math.max(0, c - 1));
      }
    },
    [setCart, showToast]
  );

  const buyNow = useCallback(
    async (product: Product, quantity = 1, variationId?: number) => {
      // Open order modal instantaneously while optimistic bag updates & syncs
      const syncPromise = addToCart(product.id, quantity, variationId, {
        openDrawer: false,
        product,
      });
      openOrderModal();
      await syncPromise;
    },
    [addToCart, openOrderModal]
  );

  const updateCartQuantity = useCallback(
    async (key: string, quantity: number) => {
      const prevSnapshot = cartRef.current;

      setCart((curr) => {
        const nextItems =
          quantity <= 0
            ? curr.items.filter((i) => i.key !== key)
            : curr.items.map((item) => {
                if (item.key !== key) return item;
                const line = (Number(item.price || 0) * quantity).toFixed(
                  curr.currency.minor_unit || 2
                );
                return {
                  ...item,
                  quantity,
                  line_subtotal: line,
                  line_total: line,
                };
              });
        return recomputeOptimisticTotals(curr, nextItems);
      });

      setPendingCartOps((c) => c + 1);
      setShippingError(null);
      try {
        const res = await apiRequest<{ cart: CartState; cartToken?: string }>('/api/cart/update', {
          method: 'POST',
          body: { key, quantity },
        });
        if (res.cartToken) setInMemoryCartToken(res.cartToken);
        setCart(res.cart);
        setShippingUnavailableReason(deriveUnavailableReason(res.cart));
      } catch (err) {
        setCart(prevSnapshot);
        throw err;
      } finally {
        setPendingCartOps((c) => Math.max(0, c - 1));
      }
    },
    [setCart]
  );

  const applyCoupon = useCallback(
    async (code: string) => {
      const res = await apiRequest<{ cart: CartState; cartToken?: string }>('/api/cart/apply-coupon', {
        method: 'POST',
        body: { code },
      });
      if (res.cartToken) setInMemoryCartToken(res.cartToken);
      setCart(res.cart);
      setShippingUnavailableReason(deriveUnavailableReason(res.cart));
      showToast(`Coupon ${code.toUpperCase()} applied`);
    },
    [setCart, showToast]
  );

  const removeCoupon = useCallback(
    async (code: string) => {
      const res = await apiRequest<{ cart: CartState; cartToken?: string }>('/api/cart/remove-coupon', {
        method: 'POST',
        body: { code },
      });
      if (res.cartToken) setInMemoryCartToken(res.cartToken);
      setCart(res.cart);
      setShippingUnavailableReason(deriveUnavailableReason(res.cart));
      showToast(`Coupon ${code} removed`);
    },
    [setCart, showToast]
  );

  const applyShippingResponse = useCallback(
    (res: ShippingRatesResponse) => {
      if (res.cartToken) setInMemoryCartToken(res.cartToken);
      setCart(res.cart);
      setShippingUnavailableReason(res.unavailableReason || deriveUnavailableReason(res.cart));
    },
    [setCart]
  );

  const calculateShippingRates = useCallback(
    async (destination?: Partial<ShippingDestination>): Promise<ShippingRatesResponse | null> => {
      setShippingLoading(true);
      setShippingError(null);
      try {
        const res = destination
          ? await apiRequest<ShippingRatesResponse>('/api/shipping/rates', {
              method: 'POST',
              body: destination,
            })
          : await apiRequest<ShippingRatesResponse>('/api/shipping/rates');
        applyShippingResponse(res);
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to calculate shipping rates.';
        setShippingError(msg);
        return null;
      } finally {
        setShippingLoading(false);
      }
    },
    [applyShippingResponse]
  );

  const updateShippingAddress = useCallback(
    async (
      address:
        | Partial<CustomerAddress>
        | { billing?: Partial<CustomerAddress>; shipping?: Partial<CustomerAddress> }
    ): Promise<ShippingRatesResponse> => {
      setShippingLoading(true);
      setShippingError(null);
      try {
        const res = await apiRequest<ShippingRatesResponse>('/api/shipping/update-address', {
          method: 'POST',
          body: address,
        });
        applyShippingResponse(res);
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update shipping address.';
        setShippingError(msg);
        throw err;
      } finally {
        setShippingLoading(false);
      }
    },
    [applyShippingResponse]
  );

  const selectShippingMethod = useCallback(
    async (rateId: string, packageId?: number): Promise<ShippingRatesResponse> => {
      setShippingLoading(true);
      setShippingError(null);
      try {
        const res = await apiRequest<ShippingRatesResponse>('/api/shipping/select-method', {
          method: 'POST',
          body: { rateId, packageId },
        });
        applyShippingResponse(res);
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to select shipping method.';
        setShippingError(msg);
        throw err;
      } finally {
        setShippingLoading(false);
      }
    },
    [applyShippingResponse]
  );

  const selectShippingRate = useCallback(
    async (rateId: string, packageId?: number) => {
      await selectShippingMethod(rateId, packageId);
    },
    [selectShippingMethod]
  );

  const updateCartShippingAddress = useCallback(
    async (address: Partial<CustomerAddress>) => {
      await updateShippingAddress(address);
    },
    [updateShippingAddress]
  );

  const toggleWishlist = useCallback(
    async (productId: number) => {
      const exists = wishlistIds.includes(productId);
      const next = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId];
      setWishlistIds(next);
      try {
        localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (customer) {
        await apiRequest('/api/account/wishlist', {
          method: 'PUT',
          body: { productIds: next },
        }).catch(() => null);
      }
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');
    },
    [wishlistIds, customer, showToast]
  );

  const clearWishlist = useCallback(async () => {
    setWishlistIds([]);
    try {
      localStorage.setItem(GUEST_WISHLIST_KEY, '[]');
    } catch {
      // ignore storage quota errors
    }
    if (customer) {
      await apiRequest('/api/account/wishlist', {
        method: 'PUT',
        body: { productIds: [] },
      }).catch(() => null);
    }
    showToast('Wishlist cleared');
  }, [customer, showToast]);

  const toggleCompare = useCallback(
    (productId: number) => {
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          return prev.filter((id) => id !== productId);
        }
        if (prev.length >= 3) {
          showToast('You can compare up to 3 formulations at a time');
          return prev;
        }
        showToast('Added to formula comparison');
        return [...prev, productId];
      });
    },
    [showToast]
  );

  const loginCustomer = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ customer: CustomerProfile; sessionToken: string }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: { email, password },
        }
      );
      setInMemorySessionToken(res.sessionToken);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('kira_session_token', res.sessionToken);
        } catch {}
      }
      setCustomer(res.customer);
      await syncAccountWishlist();
      showToast(`Welcome back, ${res.customer.first_name || res.customer.username}`);
    },
    [showToast, syncAccountWishlist]
  );

  const registerCustomerAccount = useCallback(
    async (input: { email: string; password: string; firstName: string; lastName: string }) => {
      const res = await apiRequest<{ customer: CustomerProfile; sessionToken: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: input,
        }
      );
      setInMemorySessionToken(res.sessionToken);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('kira_session_token', res.sessionToken);
        } catch {}
      }
      setCustomer(res.customer);
      await syncAccountWishlist();
      showToast(`Account created for ${res.customer.first_name}`);
    },
    [showToast, syncAccountWishlist]
  );

  const logoutCustomer = useCallback(async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => null);
    setInMemorySessionToken(null);
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('kira_session_token');
      } catch {}
    }
    setCustomer(null);
    showToast('You have been signed out');
  }, [showToast]);

  return (
    <StoreContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        currencies,
        currency,
        currencyFeedSource,
        currencyUpdatedAt,
        setCurrencyCode,
        formatPrice,
        shippingConfig,
        refreshShippingConfig,
        recentlyViewedIds,
        recordProductView,
        cart,
        cartLoading,
        cartSyncing: pendingCartOps > 0,
        shippingLoading,
        shippingError,
        shippingUnavailableReason,
        cartDrawerOpen,
        setCartDrawerOpen,
        quickViewSlug,
        quickViewPreview,
        openProductModal,
        closeProductModal,
        orderModalOpen,
        openOrderModal,
        closeOrderModal,
        customer,
        authLoading,
        categories,
        categoriesLoading,
        wishlistIds,
        compareIds,
        health,
        toastMessage,
        showToast,
        navigate,
        currentPath,
        refreshCart,
        addToCart,
        buyNow,
        updateCartQuantity,
        applyCoupon,
        removeCoupon,
        calculateShippingRates,
        updateShippingAddress,
        selectShippingMethod,
        selectShippingRate,
        updateCartShippingAddress,
        toggleWishlist,
        clearWishlist,
        toggleCompare,
        loginCustomer,
        registerCustomerAccount,
        logoutCustomer,
        refreshSession,
        adminToken,
        adminStatus,
        adminStatusLoading,
        refreshAdminStatus,
        claimAdminPasscode,
        unlockAdminPasscode,
        lockAdminSession,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return {
    ...ctx,
    cart: ctx.cart || EMPTY_CART,
  };
}
