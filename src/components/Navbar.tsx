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
        <div className="bg-[#2370F4] text-white text-[11px] sm:text-xs py-1.5 px-4 flex items-center justify-between gap-4 font-medium">
          <div className="hidden lg:flex items-center gap-4 text-white/90">
            <span>Welcome to Our Store!</span>
            <span aria-hidden="true" className="opacity-60">|</span>
            <span>Tel: +234 703 653 5661</span>
          </div>
          <p className="text-center tracking-wide truncate mx-auto">
            Kira Secret Skincare · Quality Cosmetics · Lagos Dispatch, Nationwide &amp; Diaspora Delivery
          </p>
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

      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B111D]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#25344D]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Logo & Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden -ml-2 p-2.5 text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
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
                className="h-9 sm:h-10 w-auto object-contain transition-transform group-hover:scale-105"
              />
            </a>
          </div>

          {/* Zone 2: Concise single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 lg:gap-7 text-sm text-[#526075] dark:text-[#94A3B8]"
          >
            {navItems.map((item) => {
              const active = item.href === '/' ? currentPath === '/' : currentPath.startsWith(item.href);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleLink(e, item.href)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 ${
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
                className="h-9 bg-transparent border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-2 text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] focus:outline-none cursor-pointer tabular-nums"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code} className="bg-[#FFFFFF] dark:bg-[#131C2E]">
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
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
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
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </button>

            <a
              href={customer ? '/my-account' : '/login'}
              onClick={(e) => handleLink(e, customer ? '/my-account' : '/login')}
              aria-label={customer ? 'My Account' : 'Sign in'}
              className="hidden sm:flex min-w-[38px] min-h-[38px] items-center justify-center text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
            >
              <User className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </a>

            <a
              href="/wishlist"
              onClick={(e) => handleLink(e, '/wishlist')}
              aria-label={`Wishlist (${wishlistIds.length} items)`}
              className="hidden sm:flex min-w-[38px] min-h-[38px] items-center justify-center gap-1 px-2 text-[#172337] dark:text-[#F8FAFC] hover:bg-[#F4F7FC] dark:hover:bg-[#131C2E] rounded-md transition-colors"
            >
              <Heart className="w-[18px] h-[18px]" strokeWidth={1.6} />
              {wishlistIds.length > 0 && (
                <span className="text-xs tabular-nums text-[#526075] dark:text-[#94A3B8]">
                  {wishlistIds.length}
                </span>
              )}
            </a>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Shopping bag (${cart.item_count} items)`}
              className="min-w-[44px] min-h-[38px] px-3 flex items-center justify-center gap-2 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] hover:bg-[#22324F] dark:hover:bg-[#E2E8F0] rounded-md text-xs font-medium tracking-wide whitespace-nowrap shrink-0 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" strokeWidth={1.6} />
              <span className="tabular-nums">Bag ({cart.item_count})</span>
            </button>
          </div>
        </div>

        {/* Inline Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-[#E2E8F0] dark:border-[#25344D] bg-[#FFFFFF] dark:bg-[#0B111D] px-4 sm:px-6 lg:px-8 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-2xl mx-auto flex items-center gap-3">
              <Search className="w-4 h-4 text-[#526075] dark:text-[#94A3B8] shrink-0" />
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
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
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
