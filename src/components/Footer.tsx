import { useState } from 'react';
import { MessageCircle, Moon, Sun } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import type { CurrencyCode } from '../types/commerce';
import { PWAInstallButton } from './PWAInstallButton';

export function Footer() {
  const {
    theme,
    toggleTheme,
    currencies,
    currency,
    setCurrencyCode,
    currencyFeedSource,
    navigate,
    categories,
    showToast,
  } = useStore();
  const [email, setEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '';
  const cleanWa = whatsappNumber.replace(/[^0-9]/g, '');

  const handleLink = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    navigate(to);
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribing(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: { email },
      });
      setEmail('');
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to subscribe');
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <footer className="bg-[#F3EFE9] dark:bg-[#1B1815] border-t border-[#E6DFD5] dark:border-[#322C26] text-[#1C1917] dark:text-[#F5F1EB] mt-20">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand & Newsletter */}
          <div className="lg:col-span-4 space-y-4">
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB] inline-block"
            >
              Kira Secret Skincare
            </a>
            <p className="text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed max-w-sm">
              Thoughtfully formulated skincare rooted in botanical clarity and barrier-first hydration.
            </p>

            <form onSubmit={handleSubscribe} className="pt-2 space-y-2 max-w-sm">
              <label
                htmlFor="footer-newsletter"
                className="block text-xs font-medium uppercase tracking-wide text-[#57534E] dark:text-[#B5ABA0]"
              >
                Journal &amp; Restock Notes
              </label>
              <div className="flex gap-2">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="flex-1 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] placeholder:text-[#57534E]/60 dark:placeholder:text-[#B5ABA0]/60 focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
                />
                <button
                  type="submit"
                  disabled={subscribing}
                  className="px-4 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors whitespace-nowrap"
                >
                  {subscribing ? 'Joining...' : 'Subscribe'}
                </button>
              </div>
            </form>
          </div>

          {/* Shop */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0] font-sans">
              Shop
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="/shop"
                  onClick={(e) => handleLink(e, '/shop')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  All Products
                </a>
              </li>
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/product-category/${cat.slug}`}
                    onClick={(e) => handleLink(e, `/product-category/${cat.slug}`)}
                    className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Account & Care */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0] font-sans">
              Customer Care
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="/my-account"
                  onClick={(e) => handleLink(e, '/my-account')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  My Account
                </a>
              </li>
              <li>
                <a
                  href="/track-order"
                  onClick={(e) => handleLink(e, '/track-order')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Track Your Order
                </a>
              </li>
              <li>
                <a
                  href="/my-account/orders"
                  onClick={(e) => handleLink(e, '/my-account/orders')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Order History
                </a>
              </li>
              <li>
                <a
                  href="/wishlist"
                  onClick={(e) => handleLink(e, '/wishlist')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Saved Wishlist
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => handleLink(e, '/faq')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Frequently Asked Questions
                </a>
              </li>
              <li>
                <a
                  href="/shipping-delivery"
                  onClick={(e) => handleLink(e, '/shipping-delivery')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Shipping &amp; Delivery
                </a>
              </li>
              <li>
                <a
                  href="/returns-refunds"
                  onClick={(e) => handleLink(e, '/returns-refunds')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Returns &amp; Refunds
                </a>
              </li>
            </ul>
          </div>

          {/* Company & Concierge */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#B5ABA0] font-sans">
              Brand &amp; Legal
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleLink(e, '/about')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  About Kira Secret
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => handleLink(e, '/contact')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="/privacy-policy"
                  onClick={(e) => handleLink(e, '/privacy-policy')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms-and-conditions"
                  onClick={(e) => handleLink(e, '/terms-and-conditions')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a
                  href="/admin"
                  onClick={(e) => handleLink(e, '/admin')}
                  className="hover:text-[#7C5C3E] dark:hover:text-[#C7A07A]"
                >
                  Admin Portal
                </a>
              </li>
            </ul>

            <div className="pt-3">
              {cleanWa ? (
                <a
                  href={`https://wa.me/${cleanWa}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#7C5C3E] dark:text-[#C7A07A]" />
                  <span>WhatsApp Skincare Concierge</span>
                </a>
              ) : (
                <a
                  href="/contact"
                  onClick={(e) => handleLink(e, '/contact')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#7C5C3E] dark:text-[#C7A07A]" />
                  <span>Skincare Concierge Support</span>
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#E6DFD5] dark:border-[#322C26] flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#57534E] dark:text-[#B5ABA0]">
          <p>© {new Date().getFullYear()} Kira Secret Skincare. All rights reserved.</p>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="footer-currency" className="sr-only">
              Display Currency
            </label>
            <select
              id="footer-currency"
              value={currency.code}
              onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
              className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#F5F1EB] tabular-nums"
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A]"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
            </button>

            <PWAInstallButton variant="footer" />

            <span>
              Base NGN · {currencyFeedSource === 'live-fx' ? 'Live FX' : 'Standard FX'}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
