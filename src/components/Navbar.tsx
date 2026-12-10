import { useEffect, useState } from 'react';
import { Globe, Heart, Menu, Moon, Search, ShoppingBag, Sun, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { CurrencyCode } from '../types/commerce';
import { PWAInstallButton } from './PWAInstallButton';

export function Navbar() {
  const {
    theme,
    toggleTheme,
    currencies,
    currency,
    setCurrencyCode,
    shippingConfig,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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

  const handleLink = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    setSearchOpen(false);
    navigate(to);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    { label: 'Shop', href: '/shop' },
    ...dynamicCategoryNav,
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ];

  const freeThreshold = shippingConfig?.rules.freeShippingEnabled
    ? formatPrice(shippingConfig.rules.freeShippingThresholdNgn, 'NGN')
    : null;

  return (
    <>
      {!bannerDismissed && (
        <div className="bg-[#1C1917] dark:bg-[#1B1815] text-[#FAF8F5] dark:text-[#F5F1EB] border-b border-transparent dark:border-[#322C26] text-xs py-2 px-4 flex items-center justify-between gap-4">
          <div className="w-6 hidden sm:block" />
          <p className="text-center tracking-wide truncate">
            {freeThreshold
              ? `Complimentary domestic standard delivery on orders over ${freeThreshold} · Dispatch within ${
                  shippingConfig?.rules.estimatedDispatchWindow || '24–48 business hours'
                }`
              : 'Botanical & clinical skincare formulated for resilient, radiant skin · Nationwide & international delivery'}
          </p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="text-[#FAF8F5]/75 hover:text-[#FAF8F5] p-1 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 dark:bg-[#12100E]/95 backdrop-blur-md border-b border-[#E6DFD5] dark:border-[#322C26]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden -ml-2 p-2.5 text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#1B1815] rounded-md transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="font-display text-2xl sm:text-[26px] font-medium tracking-tight text-[#1C1917] dark:text-[#F5F1EB] whitespace-nowrap shrink-0"
            >
              Kira Secret
            </a>
          </div>

          {/* Zone 2: Concise single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 lg:gap-7 text-sm text-[#57534E] dark:text-[#B5ABA0]"
          >
            {navItems.map((item) => {
              const active = currentPath.startsWith(item.href);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleLink(e, item.href)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors duration-150 ${
                    active
                      ? 'text-[#1C1917] dark:text-[#F5F1EB] border-[#1C1917] dark:border-[#F5F1EB] font-medium'
                      : 'border-transparent hover:text-[#1C1917] dark:hover:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Essential Storefront Controls & Shopping Bag */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <PWAInstallButton />
            <div className="hidden sm:flex items-center">
              <label htmlFor="header-currency-select" className="sr-only">
                Select currency
              </label>
              <select
                id="header-currency-select"
                aria-label="Display currency"
                value={currency.code}
                onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                className="h-9 bg-transparent border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-2 text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] focus:outline-none cursor-pointer tabular-nums"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code} className="bg-[#FAF8F5] dark:bg-[#1B1815]">
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#1B1815] rounded-md transition-colors"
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
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#1B1815] rounded-md transition-colors"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </button>

            <a
              href={customer ? '/my-account' : '/login'}
              onClick={(e) => handleLink(e, customer ? '/my-account' : '/login')}
              aria-label={customer ? 'My Account' : 'Sign in'}
              className="hidden sm:flex min-w-[38px] min-h-[38px] items-center justify-center text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#1B1815] rounded-md transition-colors"
            >
              <User className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </a>

            <a
              href="/wishlist"
              onClick={(e) => handleLink(e, '/wishlist')}
              aria-label={`Wishlist (${wishlistIds.length} items)`}
              className="hidden sm:flex min-w-[38px] min-h-[38px] items-center justify-center gap-1 px-2 text-[#1C1917] dark:text-[#F5F1EB] hover:bg-[#F3EFE9] dark:hover:bg-[#1B1815] rounded-md transition-colors"
            >
              <Heart className="w-[18px] h-[18px]" strokeWidth={1.6} />
              {wishlistIds.length > 0 && (
                <span className="text-xs tabular-nums text-[#57534E] dark:text-[#B5ABA0]">
                  {wishlistIds.length}
                </span>
              )}
            </a>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Shopping bag (${cart.item_count} items)`}
              className="min-w-[44px] min-h-[38px] px-3 flex items-center justify-center gap-2 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] rounded-md text-xs font-medium tracking-wide whitespace-nowrap shrink-0 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" strokeWidth={1.6} />
              <span className="tabular-nums">Bag ({cart.item_count})</span>
            </button>
          </div>
        </div>

        {/* Inline Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-[#E6DFD5] dark:border-[#322C26] bg-[#FAF8F5] dark:bg-[#12100E] px-4 sm:px-6 lg:px-8 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-2xl mx-auto flex items-center gap-3">
              <Search className="w-4 h-4 text-[#57534E] dark:text-[#B5ABA0] shrink-0" />
              <label htmlFor="header-product-search" className="sr-only">
                Search products
              </label>
              <input
                id="header-product-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search serums, ceramide creams, cleansers, SKU..."
                autoFocus
                className="w-full bg-transparent text-sm text-[#1C1917] dark:text-[#F5F1EB] placeholder:text-[#57534E]/70 dark:placeholder:text-[#B5ABA0]/70 py-2 focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md whitespace-nowrap shrink-0 hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-2 text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-[#1C1917]/50 dark:bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="relative w-[86vw] max-w-[340px] bg-[#FAF8F5] dark:bg-[#12100E] h-full flex flex-col justify-between p-6 overflow-y-auto shadow-xl border-r border-[#E6DFD5] dark:border-[#322C26]"
          >
            <div>
              <div className="flex items-center justify-between pb-5 border-b border-[#E6DFD5] dark:border-[#322C26]">
                <span className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Kira Secret</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 text-[#1C1917] dark:text-[#F5F1EB]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={handleSearchSubmit}
                className="mt-5 flex items-center border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#1E1A16] rounded-md px-3"
              >
                <Search className="w-4 h-4 text-[#57534E] dark:text-[#B5ABA0] shrink-0" />
                <label htmlFor="mobile-product-search" className="sr-only">
                  Search skincare
                </label>
                <input
                  id="mobile-product-search"
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search skincare..."
                  className="w-full py-2.5 px-2 text-sm bg-transparent text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none"
                />
              </form>

              <nav className="mt-6 space-y-1">
                <a
                  href="/shop"
                  onClick={(e) => handleLink(e, '/shop')}
                  className="block py-3 text-base font-medium text-[#1C1917] dark:text-[#F5F1EB] border-b border-[#E6DFD5]/70 dark:border-[#322C26]"
                >
                  Shop All Formulations
                </a>
                {categories.map((cat) => (
                  <a
                    key={cat.id}
                    href={`/product-category/${cat.slug}`}
                    onClick={(e) => handleLink(e, `/product-category/${cat.slug}`)}
                    className="block py-2.5 text-sm text-[#57534E] dark:text-[#B5ABA0] hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
                  >
                    {cat.name}
                  </a>
                ))}
                <div className="pt-4 border-t border-[#E6DFD5] dark:border-[#322C26] space-y-1">
                  <a
                    href="/about"
                    onClick={(e) => handleLink(e, '/about')}
                    className="block py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB]"
                  >
                    About the Brand
                  </a>
                  <a
                    href="/shipping-delivery"
                    onClick={(e) => handleLink(e, '/shipping-delivery')}
                    className="block py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB]"
                  >
                    Shipping &amp; Delivery
                  </a>
                  <a
                    href="/faq"
                    onClick={(e) => handleLink(e, '/faq')}
                    className="block py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB]"
                  >
                    FAQ
                  </a>
                  <a
                    href="/track-order"
                    onClick={(e) => handleLink(e, '/track-order')}
                    className="block py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB]"
                  >
                    Track Your Order
                  </a>
                  <a
                    href="/contact"
                    onClick={(e) => handleLink(e, '/contact')}
                    className="block py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB]"
                  >
                    Contact &amp; Concierge
                  </a>
                </div>
              </nav>
            </div>

            <div className="pt-6 border-t border-[#E6DFD5] dark:border-[#322C26] space-y-3">
              <div className="grid grid-cols-2 gap-2 pb-2">
                <div className="flex items-center gap-1.5 border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#1E1A16] rounded-md px-2.5 py-2">
                  <Globe className="w-3.5 h-3.5 text-[#57534E] dark:text-[#B5ABA0] shrink-0" />
                  <select
                    aria-label="Mobile currency selector"
                    value={currency.code}
                    onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                    className="w-full bg-transparent text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none tabular-nums"
                  >
                    {currencies.map((c) => (
                      <option key={c.code} value={c.code} className="bg-[#FAF8F5] dark:bg-[#1B1815]">
                        {c.code} {c.symbol}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex items-center justify-center gap-2 border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#1E1A16] rounded-md px-2.5 py-2 text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB]"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
              </div>

              <PWAInstallButton variant="footer" />

              <a
                href={customer ? '/my-account' : '/login'}
                onClick={(e) => handleLink(e, customer ? '/my-account' : '/login')}
                className="flex items-center gap-3 py-2 text-sm text-[#1C1917] dark:text-[#F5F1EB]"
              >
                <User className="w-4 h-4" />
                <span>{customer ? `Account (${customer.first_name})` : 'Sign In / Register'}</span>
              </a>
              <a
                href="/wishlist"
                onClick={(e) => handleLink(e, '/wishlist')}
                className="flex items-center gap-3 py-2 text-sm text-[#1C1917] dark:text-[#F5F1EB]"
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
