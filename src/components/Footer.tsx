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
    <footer className="bg-[#172337] border-t border-[#25344D] text-white mt-20">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand & Newsletter */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <img
                src="/kira-logo.png"
                alt="Kira Secret Skincare Logo"
                className="h-8 w-auto object-contain brightness-110"
              />
              <span className="font-display text-2xl font-bold tracking-tight text-white">
                Kira Secret
              </span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-sm">
              KIRA SECRET GLOBAL · Quality cosmetics, glowing body lotions, halfcast whitening sets, face creams, shower gels, and organic powders. Lagos dispatch &amp; nationwide waybill.
            </p>
            <div className="space-y-1.5 text-xs text-slate-300 pt-1">
              <p>📍 Lagos, Nigeria</p>
              <p>📞 Tel / WhatsApp: <a href="tel:+2347036535661" className="text-white hover:text-[#60A5FA]">+234 703 653 5661</a></p>
              <p>✉️ Email: <a href="mailto:Kirasecretskincare@gmail.com" className="text-white hover:text-[#60A5FA]">Kirasecretskincare@gmail.com</a></p>
            </div>

            <form onSubmit={handleSubscribe} className="pt-2 space-y-2 max-w-sm">
              <label
                htmlFor="footer-newsletter"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Restock Notes &amp; Exclusive Promos
              </label>
              <div className="flex gap-2">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="flex-1 bg-[#131C2E] border border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2370F4]"
                />
                <button
                  type="submit"
                  disabled={subscribing}
                  className="px-4 py-2.5 bg-[#2370F4] hover:bg-[#1B5CD1] text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
                >
                  {subscribing ? 'Joining...' : 'Subscribe'}
                </button>
              </div>
            </form>
          </div>

          {/* Shop */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans">
              Shop
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <a
                  href="/shop"
                  onClick={(e) => handleLink(e, '/shop')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  All Products
                </a>
              </li>
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/product-category/${cat.slug}`}
                    onClick={(e) => handleLink(e, `/product-category/${cat.slug}`)}
                    className="hover:text-[#2370F4] dark:hover:text-[#60A5FA]"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Account & Care */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans">
              Customer Care
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <a
                  href="/my-account"
                  onClick={(e) => handleLink(e, '/my-account')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  My Account
                </a>
              </li>
              <li>
                <a
                  href="/track-order"
                  onClick={(e) => handleLink(e, '/track-order')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Track Your Order
                </a>
              </li>
              <li>
                <a
                  href="/my-account/orders"
                  onClick={(e) => handleLink(e, '/my-account/orders')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Order History
                </a>
              </li>
              <li>
                <a
                  href="/wishlist"
                  onClick={(e) => handleLink(e, '/wishlist')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Saved Wishlist
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => handleLink(e, '/faq')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Frequently Asked Questions
                </a>
              </li>
              <li>
                <a
                  href="/shipping-delivery"
                  onClick={(e) => handleLink(e, '/shipping-delivery')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Shipping &amp; Delivery
                </a>
              </li>
              <li>
                <a
                  href="/returns-refunds"
                  onClick={(e) => handleLink(e, '/returns-refunds')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Returns &amp; Refunds
                </a>
              </li>
            </ul>
          </div>

          {/* Company & Concierge */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans">
              Brand &amp; Legal
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleLink(e, '/about')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  About Kira Secret
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => handleLink(e, '/contact')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="/privacy-policy"
                  onClick={(e) => handleLink(e, '/privacy-policy')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms-and-conditions"
                  onClick={(e) => handleLink(e, '/terms-and-conditions')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a
                  href="/admin"
                  onClick={(e) => handleLink(e, '/admin')}
                  className="hover:text-[#60A5FA] transition-colors"
                >
                  Admin Portal
                </a>
              </li>
            </ul>

            <div className="pt-3">
              {cleanWa ? (
                <a
                  href={`https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello Kira Secret Skincare, I need assistance with an order.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#131C2E] border border-[#25344D] rounded-md text-xs font-medium text-white hover:border-[#60A5FA] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#60A5FA]" />
                  <span>WhatsApp Skincare Concierge</span>
                </a>
              ) : (
                <a
                  href="/contact"
                  onClick={(e) => handleLink(e, '/contact')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#131C2E] border border-[#25344D] rounded-md text-xs font-medium text-white hover:border-[#60A5FA] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#60A5FA]" />
                  <span>Skincare Concierge Support</span>
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#25344D] flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>KIRA © {new Date().getFullYear()} by KIRAs All Rights Reserved.</p>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="footer-currency" className="sr-only">
              Display Currency
            </label>
            <select
              id="footer-currency"
              value={currency.code}
              onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
              className="bg-[#131C2E] border border-[#25344D] rounded-md px-2.5 py-1.5 text-xs text-white tabular-nums focus:outline-none"
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code} className="bg-[#172337] text-white">
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#131C2E] border border-[#25344D] rounded-md text-xs font-medium text-white hover:border-[#60A5FA] transition-colors"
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
