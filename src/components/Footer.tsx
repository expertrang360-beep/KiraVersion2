import { useState } from 'react';
import {
  ArrowRight,
  Globe,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Sun,
} from 'lucide-react';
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
    navigate,
    categories,
    showToast,
  } = useStore();
  const [email, setEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '+2347036535661';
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
    <footer className="bg-[#0F172A] border-t border-[#1E293B] text-white mt-20">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Newsletter Band */}
        <div className="py-12 border-b border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-6 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#60A5FA]">
              Newsletter
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              Restock alerts &amp; exclusive skincare offers
            </h2>
            <p className="text-sm text-slate-400">
              Be the first to know about new formulations, restocks, and subscriber-only discounts.
            </p>
          </div>

          <form
            onSubmit={handleSubscribe}
            className="lg:col-span-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:justify-end"
          >
            <label htmlFor="footer-newsletter" className="sr-only">
              Email address
            </label>
            <input
              id="footer-newsletter"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              className="w-full sm:max-w-sm bg-white/5 border border-white/15 rounded-md px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#60A5FA] transition-colors"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#2370F4] hover:bg-[#1B5CD1] disabled:opacity-60 text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <span>{subscribing ? 'Subscribing...' : 'Subscribe'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Main 4-Column Footer Matrix */}
        <div className="py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand & Direct Contact */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-5">
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="inline-flex items-center gap-3 group"
            >
              <img
                src="/kira-logo.png"
                alt="Kira Secret Skincare"
                className="h-9 w-auto object-contain brightness-110 transition-transform group-hover:scale-105"
              />
              <span className="font-display text-2xl font-bold tracking-tight text-white">
                Kira Secret
              </span>
            </a>

            <p className="text-sm text-slate-400 leading-relaxed max-w-xs">
              Authentic cosmetics, whitening body sets, glowing lotions, serums, face creams, and organic powders. Dispatched nationwide from Lagos.
            </p>

            <ul className="space-y-2.5 text-sm text-slate-300">
              <li className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#60A5FA] shrink-0" aria-hidden="true" />
                <span>Lagos, Nigeria</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#60A5FA] shrink-0" aria-hidden="true" />
                <a
                  href="tel:+2347036535661"
                  className="hover:text-white transition-colors tabular-nums"
                >
                  +234 703 653 5661
                </a>
              </li>
              <li className="flex items-center gap-2.5 min-w-0">
                <Mail className="w-4 h-4 text-[#60A5FA] shrink-0" aria-hidden="true" />
                <a
                  href="mailto:Kirasecretskincare@gmail.com"
                  className="hover:text-white transition-colors truncate"
                >
                  Kirasecretskincare@gmail.com
                </a>
              </li>
            </ul>

            <div className="pt-1">
              <a
                href={`https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello Kira Secret Skincare, I need assistance with an order.')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/15 hover:border-[#60A5FA] rounded-md text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
                <span>WhatsApp Skincare Concierge</span>
              </a>
            </div>
          </div>

          {/* Shop Links */}
          <div className="lg:col-span-3 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-white font-sans">
              Shop
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a
                  href="/shop"
                  onClick={(e) => handleLink(e, '/shop')}
                  className="hover:text-white transition-colors"
                >
                  All Formulations
                </a>
              </li>
              <li>
                <a
                  href="/shop?sort=bestselling"
                  onClick={(e) => handleLink(e, '/shop?sort=bestselling')}
                  className="hover:text-white transition-colors"
                >
                  Trending Products
                </a>
              </li>
              <li>
                <a
                  href="/shop?sort=newest"
                  onClick={(e) => handleLink(e, '/shop?sort=newest')}
                  className="hover:text-white transition-colors"
                >
                  New Arrivals
                </a>
              </li>
              <li>
                <a
                  href="/shop?sort=price-desc"
                  onClick={(e) => handleLink(e, '/shop?sort=price-desc')}
                  className="hover:text-white transition-colors"
                >
                  Featured Sets
                </a>
              </li>
              {categories.slice(0, 4).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/product-category/${cat.slug}`}
                    onClick={(e) => handleLink(e, `/product-category/${cat.slug}`)}
                    className="hover:text-white transition-colors block truncate"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Care */}
          <div className="lg:col-span-3 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-white font-sans">
              Customer Care
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a
                  href="/my-account"
                  onClick={(e) => handleLink(e, '/my-account')}
                  className="hover:text-white transition-colors"
                >
                  My Account
                </a>
              </li>
              <li>
                <a
                  href="/track-order"
                  onClick={(e) => handleLink(e, '/track-order')}
                  className="hover:text-white transition-colors"
                >
                  Track Your Order
                </a>
              </li>
              <li>
                <a
                  href="/my-account/orders"
                  onClick={(e) => handleLink(e, '/my-account/orders')}
                  className="hover:text-white transition-colors"
                >
                  Order History
                </a>
              </li>
              <li>
                <a
                  href="/wishlist"
                  onClick={(e) => handleLink(e, '/wishlist')}
                  className="hover:text-white transition-colors"
                >
                  Saved Wishlist
                </a>
              </li>
              <li>
                <a
                  href="/shipping-delivery"
                  onClick={(e) => handleLink(e, '/shipping-delivery')}
                  className="hover:text-white transition-colors"
                >
                  Shipping &amp; Delivery
                </a>
              </li>
              <li>
                <a
                  href="/returns-refunds"
                  onClick={(e) => handleLink(e, '/returns-refunds')}
                  className="hover:text-white transition-colors"
                >
                  Returns &amp; Refunds
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => handleLink(e, '/faq')}
                  className="hover:text-white transition-colors"
                >
                  Frequently Asked Questions
                </a>
              </li>
            </ul>
          </div>

          {/* Company & Legal */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-white font-sans">
              Company
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleLink(e, '/about')}
                  className="hover:text-white transition-colors"
                >
                  About Us
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => handleLink(e, '/contact')}
                  className="hover:text-white transition-colors"
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="/privacy-policy"
                  onClick={(e) => handleLink(e, '/privacy-policy')}
                  className="hover:text-white transition-colors"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms-and-conditions"
                  onClick={(e) => handleLink(e, '/terms-and-conditions')}
                  className="hover:text-white transition-colors"
                >
                  Terms &amp; Conditions
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Payment & Delivery Assurance Line */}
        <div className="py-5 border-t border-white/10 flex flex-wrap items-center justify-center sm:justify-between gap-x-6 gap-y-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="font-medium text-slate-300">Accepted Payments</span>
            <span aria-hidden="true">·</span>
            <span>Direct Bank Transfer</span>
            <span aria-hidden="true">·</span>
            <span>Nomba Card, Transfer &amp; USSD</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>Lagos Same-Day Dispatch</span>
            <span aria-hidden="true">·</span>
            <span>Nationwide Waybill</span>
            <span aria-hidden="true">·</span>
            <span>Diaspora Shipping</span>
          </div>
        </div>

        {/* Bottom Copyright & Utilities Bar */}
        <div className="py-6 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p className="text-center md:text-left">
            © {new Date().getFullYear()} Kira Secret Skincare. All rights reserved.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <div className="relative flex items-center">
              <Globe
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="footer-currency" className="sr-only">
                Display Currency
              </label>
              <select
                id="footer-currency"
                value={currency.code}
                onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
                className="h-9 bg-white/5 border border-white/15 rounded-md pl-7 pr-3 text-xs text-slate-200 tabular-nums focus:outline-none focus:border-[#60A5FA] cursor-pointer"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code} className="bg-[#0F172A] text-white">
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 h-9 px-3 bg-white/5 border border-white/15 rounded-md text-xs font-medium text-slate-200 hover:border-[#60A5FA] hover:text-white transition-colors whitespace-nowrap"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <PWAInstallButton variant="dark-footer" />

            {/* Discreet icon-only management access */}
            <a
              href="/admin"
              rel="nofollow"
              onClick={(e) => handleLink(e, '/admin')}
              aria-label="Management"
              className="inline-flex items-center justify-center w-9 h-9 rounded-md text-slate-600 hover:text-slate-300 hover:bg-white/5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
            >
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
