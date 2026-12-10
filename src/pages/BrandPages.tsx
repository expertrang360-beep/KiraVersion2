import { useEffect, useState } from 'react';
import { ChevronDown, MessageCircle } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { applyPageSeo, buildFaqJsonLd } from '../lib/seo';

export function AboutPage() {
  const { navigate } = useStore();
  useEffect(() => {
    applyPageSeo({
      title: 'About Kira Secret Skincare – Philosophy & Formulations',
      description:
        'Learn about Kira Secret Skincare and our commitment to calm, barrier-supporting daily formulations.',
      canonicalPath: '/about',
    });
  }, []);

  return (
    <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs uppercase tracking-[0.16em] text-[#7C5C3E] dark:text-[#C7A07A]">About the Brand</p>
          <h1 className="font-display text-4xl sm:text-5xl text-[#1C1917] dark:text-[#F5F1EB] leading-tight">
            Skincare designed for steady, barrier-first radiance
          </h1>
          <p className="text-base text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
            Kira Secret Skincare focuses on thoughtful, uncomplicated daily routines. Every formula is curated to support hydration, even skin tone, and long-term barrier resilience without unnecessary complexity.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
          >
            Explore the Collection
          </button>
        </div>

        <div className="lg:col-span-6">
          <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F3EFE9] dark:bg-[#1B1815]">
            <SmartImage
              src="/src/assets/images/editorial_ritual_story_1796899661249.jpg"
              alt="Kira Secret Skincare apothecary formulation table"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-10 border-t border-[#E6DFD5] dark:border-[#322C26]">
        <div>
          <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Ingredient Clarity</h2>
          <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
            Full ingredient lists and usage guidance are published directly from our product catalog so you know what touches your skin.
          </p>
        </div>
        <div>
          <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Balanced Daily Rituals</h2>
          <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
            Gentle amino cleansing, humectant-rich serums, and ceramide barrier creams designed to layer effortlessly morning and evening.
          </p>
        </div>
        <div>
          <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">Direct Care &amp; Support</h2>
          <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
            Dedicated customer guidance via email and WhatsApp concierge to help you choose products suited to your skin goals.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { showToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '';
  const cleanWa = whatsappNumber.replace(/[^0-9]/g, '');

  useEffect(() => {
    applyPageSeo({
      title: 'Contact Us – Kira Secret Skincare',
      description: 'Reach Kira Secret Skincare customer care for order inquiries or routine guidance.',
      canonicalPath: '/contact',
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: { name, email, message },
      });
      setSent(res.message);
      setName('');
      setEmail('');
      setMessage('');
      showToast('Message received');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-5">
          <p className="text-xs uppercase tracking-[0.16em] text-[#7C5C3E] dark:text-[#C7A07A]">Customer Care</p>
          <h1 className="font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">Contact Kira Secret</h1>
          <p className="text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
            Questions about an existing WooCommerce order, delivery timelines, or selecting a routine? Send us a note and our team will assist promptly.
          </p>

          {cleanWa && (
            <a
              href={`https://wa.me/${cleanWa}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 px-5 py-3 bg-[#F3EFE9] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A]"
            >
              <MessageCircle className="w-4 h-4 text-[#7C5C3E] dark:text-[#C7A07A]" />
              <span>Chat on WhatsApp Concierge</span>
            </a>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-8 space-y-4"
        >
          {sent && (
            <div
              role="status"
              className="bg-[#F3EFE9] dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] p-4 rounded-md text-xs text-[#1C1917] dark:text-[#F5F1EB]"
            >
              {sent}
            </div>
          )}

          <div>
            <label htmlFor="contact-name" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Full Name
            </label>
            <input
              id="contact-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>
          <div>
            <label htmlFor="contact-email" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Email Address
            </label>
            <input
              id="contact-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>
          <div>
            <label htmlFor="contact-message" className="block text-xs font-medium text-[#57534E] dark:text-[#B5ABA0] mb-1">
              Message
            </label>
            <textarea
              id="contact-message"
              required
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full bg-white dark:bg-[#1B1815] border border-[#E6DFD5] dark:border-[#322C26] rounded-md px-3.5 py-2.5 text-sm text-[#1C1917] dark:text-[#F5F1EB] focus:outline-none focus:border-[#7C5C3E] dark:focus:border-[#C7A07A]"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="px-6 py-3 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-sm font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5] transition-colors"
          >
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
}

const FAQ_ITEMS = [
  {
    q: 'How are orders and inventory managed?',
    a: 'All product availability, pricing, coupons, and customer orders are synced directly with our WooCommerce store database so stock counts and order statuses remain accurate.',
  },
  {
    q: 'Which payment methods are accepted?',
    a: 'Online payments are processed through our configured Nomba WooCommerce payment gateway supporting cards, bank transfers, and USSD, verified server-side before order confirmation.',
  },
  {
    q: 'Can I track my past WooCommerce orders?',
    a: 'Yes. Sign in with your existing customer email on the My Account page to view your complete order history, billing and shipping addresses, and order status.',
  },
  {
    q: 'How long does shipping take?',
    a: 'Orders are carefully packed and dispatched within 24–48 business hours. Metro deliveries typically arrive in 2–3 business days, with express and international options available at checkout.',
  },
  {
    q: 'Can I browse prices in USD, GBP, EUR, or other currencies?',
    a: 'Yes. Use the currency selector in the navigation bar or footer to convert all prices and shipping estimates into NGN, USD, GBP, EUR, CAD, GHS, or XAF. Nomba settlement remains in NGN at checkout.',
  },
  {
    q: 'What is your returns policy?',
    a: 'Unopened, sealed products in original packaging may be eligible for return or exchange within 7 days of delivery. Please contact our care team with your order number.',
  },
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  useEffect(() => {
    applyPageSeo({
      title: 'Frequently Asked Questions – Kira Secret Skincare',
      description: 'Answers to common questions about ordering, shipping, currencies, payments, and skincare care.',
      canonicalPath: '/faq',
      jsonLd: buildFaqJsonLd(FAQ_ITEMS),
    });
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
      <div className="border-b border-[#E6DFD5] dark:border-[#322C26] pb-6">
        <p className="text-xs uppercase tracking-wider text-[#7C5C3E] dark:text-[#C7A07A]">Support</p>
        <h1 className="mt-1 font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">Frequently Asked Questions</h1>
      </div>

      <div className="mt-8 divide-y divide-[#E6DFD5] dark:divide-[#322C26]">
        {FAQ_ITEMS.map((item, idx) => {
          const open = openIdx === idx;
          return (
            <div key={item.q} className="py-5">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIdx(open ? null : idx)}
                className="w-full flex items-center justify-between gap-4 text-left"
              >
                <span className="text-base font-medium text-[#1C1917] dark:text-[#F5F1EB]">{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#57534E] dark:text-[#B5ABA0] shrink-0 transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {open && (
                <p className="mt-3 text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">{item.a}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PolicyPage({
  type,
}: {
  type: 'shipping' | 'returns' | 'privacy' | 'terms';
}) {
  const { shippingConfig, formatPrice, navigate } = useStore();

  const thresholdDisplay = shippingConfig?.rules.freeShippingEnabled
    ? formatPrice(shippingConfig.rules.freeShippingThresholdNgn, 'NGN')
    : null;
  const dispatchWindow = shippingConfig?.rules.estimatedDispatchWindow || '24–48 business hours';

  const content = {
    shipping: {
      title: 'Shipping & Delivery Policy',
      path: '/shipping-delivery',
      sections: [
        {
          heading: 'Processing & Dispatch Window',
          body: `Orders confirmed through WooCommerce are inspected, packed in ${
            shippingConfig?.rules.packagingNote || 'protective glass-safe recyclable packaging'
          } and handed over to our courier partners within ${dispatchWindow}.`,
        },
        {
          heading: 'Delivery Rates & Thresholds',
          body: thresholdDisplay
            ? `Exact shipping rates are matched dynamically based on your delivery country and state. Qualifying domestic orders at or above ${thresholdDisplay} automatically unlock complimentary standard delivery.`
            : 'Exact shipping rates are calculated dynamically during checkout based on your selected delivery city, state, and service speed.',
        },
        {
          heading: 'International Shipments & Order Tracking',
          body: `${
            shippingConfig?.rules.internationalNotice ||
            'International parcels include customs documentation; local duties may apply upon arrival.'
          } Signed-in customers can review order fulfillment progress under My Account → Order History, or use Track Order anytime.`,
        },
      ],
    },
    returns: {
      title: 'Returns & Refund Policy',
      path: '/returns-refunds',
      sections: [
        {
          heading: 'Eligibility',
          body: 'For hygiene and product safety, skincare formulations are eligible for return or replacement within 7 days of delivery only if unopened, unused, and with original tamper seals intact.',
        },
        {
          heading: 'Damaged or Incorrect Items',
          body: 'If an item arrives damaged in transit or differs from your order confirmation, please contact our support team within 48 hours with your order number and photos.',
        },
        {
          heading: 'Refund Processing',
          body: 'Approved refunds are issued back to the original payment method once the returned parcel has been inspected.',
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      path: '/privacy-policy',
      sections: [
        {
          heading: 'Information We Collect',
          body: 'We collect only the customer, billing, and shipping details required to process your WooCommerce orders, authenticate your customer account, and deliver your purchases.',
        },
        {
          heading: 'Payment Security',
          body: 'Payment card and bank credentials are handled directly by our configured Nomba payment gateway. Kira Secret Skincare never stores sensitive card numbers or WordPress password hashes in browser storage.',
        },
        {
          heading: 'Session Cookies',
          body: 'Secure HttpOnly session and cart tokens are used strictly to preserve your shopping bag and authenticated account state.',
        },
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      path: '/terms-and-conditions',
      sections: [
        {
          heading: 'Storefront Pricing & Multi-Currency Estimates',
          body: 'All product prices, taxes, coupon eligibility, and inventory levels are governed by our WooCommerce store catalog in NGN. Multi-currency displays convert live from NGN for convenience and settle in NGN at Nomba checkout.',
        },
        {
          heading: 'Order Acceptance & Payment Verification',
          body: 'An order is marked paid and queued for fulfillment only after server-side transaction verification with our payment gateway.',
        },
        {
          heading: 'Cosmetic Guidance',
          body: 'Our skincare products are formulated for topical cosmetic care. Patch-test new formulations prior to full application and discontinue use if irritation occurs.',
        },
      ],
    },
  }[type];

  useEffect(() => {
    applyPageSeo({
      title: `${content.title} – Kira Secret Skincare`,
      description: content.sections[0].body,
      canonicalPath: content.path,
    });
  }, [content]);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-8">
      <div className="border-b border-[#E6DFD5] dark:border-[#322C26] pb-6">
        <p className="text-xs uppercase tracking-wider text-[#7C5C3E] dark:text-[#C7A07A]">Store Policies</p>
        <h1 className="mt-1 font-display text-4xl text-[#1C1917] dark:text-[#F5F1EB]">{content.title}</h1>
      </div>

      <div className="space-y-8">
        {content.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">{sec.heading}</h2>
            <p className="text-sm sm:text-base text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">{sec.body}</p>
          </section>
        ))}
      </div>

      {type === 'shipping' && shippingConfig && (
        <section className="pt-8 border-t border-[#E6DFD5] dark:border-[#322C26] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-[#1C1917] dark:text-[#F5F1EB]">
                Active Delivery Zones &amp; Rates
              </h2>
              <p className="text-xs text-[#57534E] dark:text-[#B5ABA0]">
                Dispatch window: {dispatchWindow}
                {thresholdDisplay ? ` · Free standard delivery from ${thresholdDisplay}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#E6DFD5] dark:border-[#322C26] bg-white dark:bg-[#221E1A] rounded-md text-xs font-medium text-[#1C1917] dark:text-[#F5F1EB] hover:border-[#7C5C3E] dark:hover:border-[#C7A07A] transition-colors"
            >
              <span>Estimate Delivery in Bag</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {shippingConfig.zones.map((zone) => (
              <div
                key={zone.id}
                className="bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-5 space-y-3"
              >
                <div>
                  <h3 className="font-medium text-sm text-[#1C1917] dark:text-[#F5F1EB]">{zone.name}</h3>
                  <p className="text-xs text-[#57534E] dark:text-[#B5ABA0] mt-0.5">
                    Countries: {zone.countries.join(', ')}
                    {zone.states.length > 0 ? ` (${zone.states.join(', ')})` : ''}
                  </p>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {zone.methods
                    .filter((m) => m.enabled)
                    .map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 text-[#57534E] dark:text-[#B5ABA0]">
                        <span>
                          {m.name} <span className="text-[11px]">({m.eta})</span>
                        </span>
                        <span className="font-medium text-[#1C1917] dark:text-[#F5F1EB] tabular-nums shrink-0">
                          {m.baseRateNgn === 0 ? 'Complimentary' : formatPrice(m.baseRateNgn, 'NGN')}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
