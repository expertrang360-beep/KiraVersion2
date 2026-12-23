import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Globe, Heart, Menu, Moon, Search, ShoppingBag, Sun, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import type { CurrencyCode, SearchSuggestionResponse } from '../types/commerce';
import { PWAInstallButton } from './PWAInstallButton';
import { SmartImage } from './SmartImage';

export function Navbar() {
  const {
    theme,
    toggleTheme,
    currencies,
    currency,
    setCurrencyCode,
    formatPrice,
    cart,
    setCartDrawerOpen,
    customer,
    wishlistIds,
    navigate,
    currentPath,
    categories,
  } = useStore();

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestionResponse | null>(null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(-1);
  const searchPanelRef = useRef<HTMLDivElement>(null);

  const announcements = [
    'Season’s Greetings · Shop Curated Christmas Skincare Sets & Gift Bundles',
    'Kira Secret Skincare · Lagos Dispatch, Nationwide & Diaspora Delivery',
    '100% Original Formulations · Whitening Big Sets, Glow Oils & Serums',
    'Flexible Checkout · Direct Bank Transfer & Nomba Instant Payment',
    'Need Gift Advice? WhatsApp Skincare Concierge: +234 703 653 5661',
  ];

  useEffect(() => {
    if (bannerDismissed || bannerPaused) return;
    const timer = window.setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % announcements.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [bannerDismissed, bannerPaused, announcements.length]);

  useEffect(() => {
    if (!mobileMenuOpen && !searchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (searchPanelRef.current && !searchPanelRef.current.contains(e.target as Node)) {
        // Only close suggestions when clicking outside the search dropdown/header
        const target = e.target as HTMLElement | null;
        if (!target?.closest('header')) {
          setSearchOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchTerm.trim();
    setActiveSuggestIdx(-1);

    let cancelled = false;
    setSuggestLoading(trimmed.length >= 2);

    const timer = window.setTimeout(() => {
      apiRequest<SearchSuggestionResponse>(
        `/api/search/suggest?q=${encodeURIComponent(trimmed)}&limit=6`
      )
        .then((res) => {
          if (!cancelled) setSuggestions(res);
        })
        .catch(() => {
          if (!cancelled) setSuggestions(null);
        })
        .finally(() => {
          if (!cancelled) setSuggestLoading(false);
        });
    }, trimmed.length >= 2 ? 190 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchOpen, searchTerm]);

  const handleLink = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    setSearchOpen(false);
    navigate(to);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const productsList = suggestions?.products || [];
    if (activeSuggestIdx >= 0 && activeSuggestIdx < productsList.length) {
      const picked = productsList[activeSuggestIdx];
      setSearchOpen(false);
      setMobileMenuOpen(false);
      navigate(`/product/${picked.slug}`);
      return;
    }
    const q = searchTerm.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/shop');
  };

  const dynamicCategoryNav = categories.slice(0, 2).map((cat) => ({
    label: cat.name.split('/')[0].trim(),
    href: `/product-category/${cat.slug}`,
  }));

  const navItems = [
    { label: 'Home', href: '/' },
    { label: 'Shop All', href: '/shop' },
    ...dynamicCategoryNav,
    { label: 'Track Order', href: '/track-order' },
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ];

  return (
    <>
      {!bannerDismissed && (
        <div
          onMouseEnter={() => setBannerPaused(true)}
          onMouseLeave={() => setBannerPaused(false)}
          className="bg-[#2370F4] text-white text-[11px] sm:text-xs py-1.5 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4 font-medium overflow-hidden min-h-[34px]"
        >
          <div className="hidden lg:flex items-center gap-4 text-white/90 shrink-0">
            <span>Welcome to Our Store!</span>
            <span aria-hidden="true" className="opacity-60">|</span>
            <span>Tel: +234 703 653 5661</span>
          </div>
          <div className="min-w-0 flex-1 h-5 relative overflow-hidden flex items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.p
                key={bannerIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="text-center tracking-wide truncate max-w-full"
              >
                {announcements[bannerIdx]}
              </motion.p>
            </AnimatePresence>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-white/90">Email: Kirasecretskincare@gmail.com</span>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss announcement"
              className="text-white/80 hover:text-white p-1 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-[#0B111D]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#25344D]">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
          {/* Zone 1: Brand Logo */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden -ml-1.5 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              aria-label="Kira Secret Skincare Home"
              className="flex items-center group whitespace-nowrap shrink-0"
            >
              <img
                src="/kira-logo.png"
                alt="Kira Secret Skincare"
                className="h-7 sm:h-9 lg:h-10 w-auto max-w-[112px] sm:max-w-[148px] object-contain transition-transform group-hover:scale-105"
              />
            </a>
          </div>

          {/* Zone 2: Concise single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-4 xl:gap-6 min-w-0 text-[13px] xl:text-sm text-[#526075] dark:text-[#94A3B8]"
          >
            {navItems.map((item) => {
              const active = item.href === '/' ? currentPath === '/' : currentPath.startsWith(item.href);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleLink(e, item.href)}
                  className={`whitespace-nowrap shrink-0 max-w-[120px] truncate py-1 border-b-2 transition-colors duration-150 ${
                    active
                      ? 'text-[#2370F4] dark:text-[#60A5FA] border-[#2370F4] dark:border-[#60A5FA] font-bold'
                      : 'border-transparent hover:text-[#2370F4] dark:hover:text-[#60A5FA] hover:border-[#2370F4]/50 dark:hover:border-[#60A5FA]/50 font-medium'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Currency Switcher (header on sm+, floating icon on mobile), Utility Icons & Icon-Only Cart */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <PWAInstallButton />
            <div className="hidden sm:flex items-center shrink-0">
              <label htmlFor="header-currency-select" className="sr-only">
                Select currency
              </label>
              <div className="relative flex items-center">
                <Globe
                  className="w-3.5 h-3.5 text-[#526075] dark:text-[#94A3B8] absolute left-2.5 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  id="header-currency-select"
                  aria-label="Display currency"
                  value={currency.code}
                  onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                  className="h-10 bg-transparent border border-[#E2E8F0] dark:border-[#25344D] rounded-md pl-7 pr-2 text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2370F4] cursor-pointer tabular-nums"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code} className="bg-[#FFFFFF] dark:bg-[#131C2E]">
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px]" strokeWidth={1.6} />
              ) : (
                <Moon className="w-[18px] h-[18px]" strokeWidth={1.6} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search products"
              aria-expanded={searchOpen}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </button>

            <a
              href={customer ? '/my-account' : '/login'}
              onClick={(e) => handleLink(e, customer ? '/my-account' : '/login')}
              aria-label={customer ? 'My Account' : 'Sign in'}
              className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
            >
              <User className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </a>

            <a
              href="/wishlist"
              onClick={(e) => handleLink(e, '/wishlist')}
              aria-label={`Wishlist (${wishlistIds.length} items)`}
              className="hidden sm:flex relative min-w-[40px] min-h-[40px] items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
            >
              <Heart className="w-[18px] h-[18px]" strokeWidth={1.6} />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                  {wishlistIds.length}
                </span>
              )}
            </a>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Shopping cart (${cart.item_count} ${cart.item_count === 1 ? 'item' : 'items'})`}
              title={`Cart (${cart.item_count})`}
              className="relative min-w-[40px] min-h-[40px] flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors shrink-0"
            >
              <ShoppingBag className="w-[19px] h-[19px]" strokeWidth={1.7} />
              {cart.item_count > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2370F4] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                  {cart.item_count}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Inline Expandable Instant Search Engine */}
        {searchOpen && (
          <div
            ref={searchPanelRef}
            className="border-t border-[#E2E8F0] dark:border-[#25344D] bg-[#FFFFFF] dark:bg-[#0B111D] px-4 sm:px-6 lg:px-8 py-3 shadow-lg"
          >
            <div className="max-w-3xl mx-auto">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
                <Search className="w-4 h-4 text-[#526075] dark:text-[#94A3B8] shrink-0" />
                <label htmlFor="header-product-search" className="sr-only">
                  Search products
                </label>
                <input
                  id="header-product-search"
                  type="search"
                  role="combobox"
                  aria-expanded={searchOpen}
                  aria-controls="instant-search-results"
                  aria-autocomplete="list"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    const maxIdx = (suggestions?.products.length || 0) - 1;
                    if (e.key === 'ArrowDown' && maxIdx >= 0) {
                      e.preventDefault();
                      setActiveSuggestIdx((i) => (i < maxIdx ? i + 1 : 0));
                    } else if (e.key === 'ArrowUp' && maxIdx >= 0) {
                      e.preventDefault();
                      setActiveSuggestIdx((i) => (i > 0 ? i - 1 : maxIdx));
                    }
                  }}
                  placeholder="Search serums, halfcast lotions, glow oils, soaps, SKU..."
                  autoFocus
                  className="w-full bg-transparent text-sm text-[#172337] dark:text-[#F8FAFC] placeholder:text-[#526075]/70 dark:placeholder:text-[#94A3B8]/70 py-2 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md whitespace-nowrap shrink-0 hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] transition-colors"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="p-2 text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>

              {/* Live Search Results & Popular Queries */}
              <div
                id="instant-search-results"
                className="mt-2 pt-3 border-t border-[#E2E8F0]/70 dark:border-[#25344D]/70 max-h-[65vh] overflow-y-auto"
              >
                {searchTerm.trim().length < 2 ? (
                  <div className="space-y-2.5 pb-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
                      Popular Searches
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(suggestions?.popularQueries || ['halfcast', 'glow oil', 'face cream', 'shower gel', 'serum']).map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => setSearchTerm(term)}
                          className="px-3 py-1.5 text-xs font-medium bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors capitalize"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : suggestLoading && !suggestions?.products.length ? (
                  <div className="py-4 space-y-2 animate-pulse">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-12 bg-[#F4F7FC] dark:bg-[#131C2E] rounded-md" />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {suggestions && suggestions.categories.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#94A3B8]">
                          Categories:
                        </span>
                        {suggestions.categories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={(e) => handleLink(e, `/product-category/${cat.slug}`)}
                            className="px-2.5 py-1 text-xs font-medium bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] transition-colors"
                          >
                            {cat.name}
                          </button>
                        ))}
                      </div>
                    )}

                    {suggestions && suggestions.products.length > 0 ? (
                      <div className="divide-y divide-[#E2E8F0]/60 dark:divide-[#25344D]/60">
                        {suggestions.products.map((item, idx) => (
                          <a
                            key={item.id}
                            href={`/product/${item.slug}`}
                            onClick={(e) => handleLink(e, `/product/${item.slug}`)}
                            className={`flex items-center justify-between gap-3 py-2.5 px-2 rounded-md transition-colors ${
                              idx === activeSuggestIdx
                                ? 'bg-[#F4F7FC] dark:bg-[#131C2E]'
                                : 'hover:bg-[#F4F7FC]/70 dark:hover:bg-[#131C2E]/70'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-md overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] shrink-0">
                                {item.image && (
                                  <SmartImage
                                    src={item.image}
                                    alt={item.name}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[#172337] dark:text-[#F8FAFC] truncate">
                                  {item.name}
                                </p>
                                <p className="text-xs text-[#526075] dark:text-[#94A3B8] truncate">
                                  {item.category}
                                  {item.sku ? ` · SKU ${item.sku}` : ''}
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-semibold text-[#172337] dark:text-[#F8FAFC] tabular-nums">
                                {formatPrice(item.price)}
                              </p>
                              <p className="text-[11px] text-[#526075] dark:text-[#94A3B8]">
                                {item.stock_status === 'instock' ? 'In stock' : 'Out of stock'}
                              </p>
                            </div>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="py-3 text-xs text-[#526075] dark:text-[#94A3B8]">
                        No instant matches for &ldquo;{searchTerm.trim()}&rdquo;. Press Search to check the full catalog.
                      </p>
                    )}

                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const q = searchTerm.trim();
                          setSearchOpen(false);
                          navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/shop');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2370F4] dark:text-[#60A5FA] hover:underline"
                      >
                        <span>
                          {suggestions && suggestions.totalMatched > 0
                            ? `View all ${suggestions.totalMatched} matching results`
                            : 'Search full catalog'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-[#172337]/50 dark:bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="relative w-[86vw] max-w-[340px] bg-[#FFFFFF] dark:bg-[#0B111D] h-full flex flex-col justify-between p-6 overflow-y-auto shadow-xl border-r border-[#E2E8F0] dark:border-[#25344D]"
          >
            <div>
              <div className="flex items-center justify-between pb-5 border-b border-[#E2E8F0] dark:border-[#25344D]">
                <a
                  href="/"
                  onClick={(e) => handleLink(e, '/')}
                  aria-label="Kira Secret Skincare Home"
                  className="flex items-center"
                >
                  <img
                    src="/kira-logo.png"
                    alt="Kira Secret Skincare"
                    className="h-8 w-auto object-contain"
                  />
                </a>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 text-[#172337] dark:text-[#F8FAFC]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={handleSearchSubmit}
                className="mt-5 flex items-center border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] rounded-md px-3"
              >
                <Search className="w-4 h-4 text-[#526075] dark:text-[#94A3B8] shrink-0" />
                <label htmlFor="mobile-product-search" className="sr-only">
                  Search skincare
                </label>
                <input
                  id="mobile-product-search"
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search skincare..."
                  className="w-full py-2.5 px-2 text-sm bg-transparent text-[#172337] dark:text-[#F8FAFC] focus:outline-none"
                />
              </form>

              <nav className="mt-6 space-y-1">
                <a
                  href="/shop"
                  onClick={(e) => handleLink(e, '/shop')}
                  className="block py-3 text-base font-medium text-[#172337] dark:text-[#F8FAFC] border-b border-[#E2E8F0]/70 dark:border-[#25344D]"
                >
                  Shop All Formulations
                </a>
                {categories.map((cat) => (
                  <a
                    key={cat.id}
                    href={`/product-category/${cat.slug}`}
                    onClick={(e) => handleLink(e, `/product-category/${cat.slug}`)}
                    className="block py-2.5 text-sm text-[#526075] dark:text-[#94A3B8] hover:text-[#172337] dark:hover:text-[#F8FAFC]"
                  >
                    {cat.name}
                  </a>
                ))}
                <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-1">
                  <a
                    href="/about"
                    onClick={(e) => handleLink(e, '/about')}
                    className="block py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC]"
                  >
                    About the Brand
                  </a>
                  <a
                    href="/shipping-delivery"
                    onClick={(e) => handleLink(e, '/shipping-delivery')}
                    className="block py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC]"
                  >
                    Shipping &amp; Delivery
                  </a>
                  <a
                    href="/faq"
                    onClick={(e) => handleLink(e, '/faq')}
                    className="block py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC]"
                  >
                    FAQ
                  </a>
                  <a
                    href="/track-order"
                    onClick={(e) => handleLink(e, '/track-order')}
                    className="block py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC]"
                  >
                    Track Your Order
                  </a>
                  <a
                    href="/contact"
                    onClick={(e) => handleLink(e, '/contact')}
                    className="block py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC]"
                  >
                    Contact &amp; Concierge
                  </a>
                </div>
              </nav>
            </div>

            <div className="pt-6 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-3">
              <div className="grid grid-cols-2 gap-2 pb-2">
                <div className="flex items-center gap-1.5 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] rounded-md px-2.5 py-2">
                  <Globe className="w-3.5 h-3.5 text-[#526075] dark:text-[#94A3B8] shrink-0" />
                  <select
                    aria-label="Mobile currency selector"
                    value={currency.code}
                    onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                    className="w-full bg-transparent text-xs font-medium text-[#172337] dark:text-[#F8FAFC] focus:outline-none tabular-nums"
                  >
                    {currencies.map((c) => (
                      <option key={c.code} value={c.code} className="bg-[#FFFFFF] dark:bg-[#131C2E]">
                        {c.code} {c.symbol}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex items-center justify-center gap-2 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#131C2E] rounded-md px-2.5 py-2 text-xs font-medium text-[#172337] dark:text-[#F8FAFC]"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
              </div>

              <PWAInstallButton variant="footer" />

              <a
                href={customer ? '/my-account' : '/login'}
                onClick={(e) => handleLink(e, customer ? '/my-account' : '/login')}
                className="flex items-center gap-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
              >
                <User className="w-4 h-4" />
                <span>{customer ? `Account (${customer.first_name})` : 'Sign In / Register'}</span>
              </a>
              <a
                href="/wishlist"
                onClick={(e) => handleLink(e, '/wishlist')}
                className="flex items-center gap-3 py-2 text-sm text-[#172337] dark:text-[#F8FAFC]"
              >
                <Heart className="w-4 h-4" />
                <span>Wishlist ({wishlistIds.length})</span>
              </a>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
