import { useEffect, useState } from 'react';
import { ChevronDown, MessageCircle } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/apiClient';
import { applyPageSeo, buildFaqJsonLd } from '../lib/seo';
import type { WooFlexibleShippingSetup } from '../types/commerce';

export function AboutPage() {
  const { navigate } = useStore();
  useEffect(() => {
    applyPageSeo({
      title: 'About Kira Secret Skincare – Quality Cosmetics Nigeria',
      description:
        'Learn about Kira Secret Skincare, based in Lagos Nigeria. Quality cosmetics, whitening big sets, glowing lotions, and pure organic powders.',
      canonicalPath: '/about',
    });
  }, []);

  return (
    <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs uppercase tracking-[0.2em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">Kira Secret Global · Lagos, Nigeria</p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#172337] dark:text-[#F8FAFC] leading-tight">
            Quality Cosmetics &amp; Radiant Glow for African Skin
          </h1>
          <p className="text-base text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            Kira Secret Skincare is a premier skincare and cosmetics destination based in Lagos, Nigeria. We curate and deliver original halfcast strong whitening big sets, glowing body lotions, face serums, soaps, and pure organic powders for pro-mixing to thousands of confident customers across Nigeria and the diaspora.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-7 py-3.5 bg-[#2370F4] hover:bg-[#1B5CD1] text-white text-sm font-semibold rounded-md shadow-xs transition-colors"
          >
            Explore the Collection
          </button>
        </div>

        <div className="lg:col-span-6">
          <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F4F7FC] dark:bg-[#131C2E]">
            <SmartImage
              src="/src/assets/images/editorial_ritual_story_1796899661249.jpg"
              alt="Kira Secret Skincare cosmetics and glowing routine in Lagos Nigeria"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-10 border-t border-[#E2E8F0] dark:border-[#25344D]">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#172337] dark:text-[#F8FAFC]">100% Original Formulas</h2>
          <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            Direct sourcing of genuine whitening big sets, face creams, shower gels, and organic powders. No counterfeits or harsh damaging adulterants.
          </p>
        </div>
        <div>
          <h2 className="font-display text-2xl font-bold text-[#172337] dark:text-[#F8FAFC]">Nationwide Waybill &amp; Lagos Dispatch</h2>
          <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            Same-day and next-day Lagos deliveries. Interstate express waybill shipping to Abuja, Port Harcourt, Ibadan, Kano, and all 36 Nigerian states.
          </p>
        </div>
        <div>
          <h2 className="font-display text-2xl font-bold text-[#172337] dark:text-[#F8FAFC]">WhatsApp Routine Concierge</h2>
          <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            Dedicated customer guidance via WhatsApp on +234 703 653 5661 to help you choose the exact products and routine suited for your skin shade.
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
          <p className="text-xs uppercase tracking-[0.2em] font-semibold text-[#2370F4] dark:text-[#60A5FA]">Customer Care &amp; Support</p>
          <h1 className="font-display text-4xl font-bold text-[#172337] dark:text-[#F8FAFC]">Contact Kira Secret</h1>
          <p className="text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            Have questions about an existing order, bank transfer confirmation, or need personalized skin shade and routine advice? Our Lagos concierge team is ready to assist you.
          </p>

          <div className="space-y-3 pt-2 text-xs text-[#526075] dark:text-[#94A3B8]">
            <p className="flex items-center gap-2">
              <span className="font-semibold text-[#172337] dark:text-[#F8FAFC]">📍 Location:</span>
              <span>Lagos, Nigeria</span>
            </p>
            <p className="flex items-center gap-2">
              <span className="font-semibold text-[#172337] dark:text-[#F8FAFC]">📞 Phone / WhatsApp:</span>
              <a href="tel:+2347036535661" className="text-[#2370F4] dark:text-[#60A5FA] hover:underline font-medium">+234 703 653 5661</a>
            </p>
            <p className="flex items-center gap-2">
              <span className="font-semibold text-[#172337] dark:text-[#F8FAFC]">✉️ Email:</span>
              <a href="mailto:Kirasecretskincare@gmail.com" className="text-[#2370F4] dark:text-[#60A5FA] hover:underline font-medium">Kirasecretskincare@gmail.com</a>
            </p>
            <p className="flex items-center gap-2">
              <span className="font-semibold text-[#172337] dark:text-[#F8FAFC]">⏰ Hours:</span>
              <span>Mon – Sat: 8:00 AM – 6:00 PM WAT</span>
            </p>
          </div>

          {cleanWa && (
            <a
              href={`https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello Kira Secret Skincare, I have an inquiry about cosmetics and skincare routines.')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 px-5 py-3 bg-[#2370F4] text-white rounded-md text-xs font-semibold hover:bg-[#1B5CD1] shadow-xs transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat on WhatsApp Concierge</span>
            </a>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8 space-y-4"
        >
          {sent && (
            <div
              role="status"
              className="bg-[#2370F4]/10 border border-[#2370F4]/30 p-4 rounded-md text-xs text-[#2370F4] dark:text-[#60A5FA] font-medium"
            >
              {sent}
            </div>
          )}

          <div>
            <label htmlFor="contact-name" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Full Name
            </label>
            <input
              id="contact-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>
          <div>
            <label htmlFor="contact-email" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Email Address
            </label>
            <input
              id="contact-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>
          <div>
            <label htmlFor="contact-message" className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8] mb-1">
              Message
            </label>
            <textarea
              id="contact-message"
              required
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us your questions, order number, or skin concern..."
              className="w-full bg-white dark:bg-[#131C2E] border border-[#E2E8F0] dark:border-[#25344D] rounded-md px-3.5 py-2.5 text-sm text-[#172337] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2370F4] dark:focus:border-[#60A5FA]"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="px-7 py-3.5 bg-[#2370F4] hover:bg-[#1B5CD1] text-white text-sm font-semibold rounded-md shadow-xs transition-colors"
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
    q: 'How does nationwide waybill delivery work across Nigeria?',
    a: 'We offer same-day and next-day delivery within Lagos. For interstate orders (Abuja, Port Harcourt, Ibadan, Kano, Delta, Enugu, and all 36 states), parcels are dispatched via trusted interstate waybill courier services within 2–4 business days with direct waybill tracking updates.',
  },
  {
    q: 'Which Nigerian payment methods are accepted?',
    a: 'We accept instant debit cards (Mastercard, Visa, Verve), direct Nigerian bank transfers, and USSD via Nomba inline checkout. You can also select Direct Bank Transfer to pay directly to our official company Access Bank or UBA accounts.',
  },
  {
    q: 'How do Direct Bank Transfers (Access Bank / UBA) work?',
    a: 'When you choose Direct Bank Transfer at checkout, our official Access Bank and UBA account numbers, account name, and your unique order reference are displayed. Complete your transfer via your bank app or USSD, and our automated server system verifies the payment to initiate swift order packaging.',
  },
  {
    q: 'Are your whitening sets, lotions, and powders 100% original?',
    a: 'Yes, absolutely. Kira Secret Skincare guarantees 100% authentic cosmetics, glowing body sets, face creams, shower gels, and pure organic pro-mixing powders (Alpha Arbutin, Snow White, etc.) sourced directly from authorized manufacturers.',
  },
  {
    q: 'Can I track my past WooCommerce orders?',
    a: 'Yes. Simply click My Account or Track Order at the top of the page. Sign in with your registered email to inspect order fulfillment stages, waybill notes, billing addresses, and payment receipts.',
  },
  {
    q: 'Can I browse and pay in USD, NGN, GBP, EUR, or other diaspora currencies?',
    a: 'Yes. Use the currency selector in the navigation bar, footer, or checkout summary to switch between NGN, USD, GBP, EUR, CAD, GHS, or XAF. Your order total, WooCommerce order record, and email confirmation settle in your chosen currency.',
  },
  {
    q: 'How can I get personalized skincare consultation for my skin tone?',
    a: 'You can chat directly with our skincare experts via WhatsApp at +234 703 653 5661. Share your skin shade goals or concerns, and our team will recommend the ideal combination of sets, serums, and soaps.',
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
      <div className="border-b border-[#E2E8F0] dark:border-[#25344D] pb-6">
        <p className="text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">Support</p>
        <h1 className="mt-1 font-display text-4xl text-[#172337] dark:text-[#F8FAFC]">Frequently Asked Questions</h1>
      </div>

      <div className="mt-8 divide-y divide-[#E2E8F0] dark:divide-[#25344D]">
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
                <span className="text-base font-medium text-[#172337] dark:text-[#F8FAFC]">{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#526075] dark:text-[#94A3B8] shrink-0 transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {open && (
                <p className="mt-3 text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">{item.a}</p>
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
  const { navigate } = useStore();
  const [wooShippingSetup, setWooShippingSetup] = useState<WooFlexibleShippingSetup | null>(null);

  useEffect(() => {
    if (type !== 'shipping') return;
    let active = true;
    apiRequest<WooFlexibleShippingSetup>('/api/shipping/setup')
      .then((res) => {
        if (active) setWooShippingSetup(res);
      })
      .catch(() => {
        if (active) setWooShippingSetup(null);
      });
    return () => {
      active = false;
    };
  }, [type]);

  const content = {
    shipping: {
      title: 'Shipping & Delivery Policy',
      path: '/shipping-delivery',
      sections: [
        {
          heading: 'Processing & Packaging',
          body: 'Orders confirmed through WooCommerce are inspected and packed in protective glass-safe recyclable packaging prior to courier handover.',
        },
        {
          heading: 'Live WooCommerce Rate Calculation',
          body: 'Shipping fees are never flatly estimated or hardcoded—every delivery rate is calculated live by WooCommerce Flexible Shipping based on your exact destination country, state, cart weight, shipping class, and order contents.',
        },
        {
          heading: 'International Shipments & Order Tracking',
          body: 'International parcels include customs documentation; local duties may apply upon arrival. Signed-in customers can review order fulfillment progress under My Account → Order History, or use Track Order anytime.',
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
          heading: 'Storefront Pricing & Multi-Currency Settlement',
          body: 'Product catalog pricing is maintained in NGN and converted using live exchange rates into your chosen currency (NGN, USD, GBP, EUR, CAD, GHS, or XAF). At checkout, your order and confirmation email settle directly in your selected currency.',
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
      <div className="border-b border-[#E2E8F0] dark:border-[#25344D] pb-6">
        <p className="text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">Store Policies</p>
        <h1 className="mt-1 font-display text-4xl text-[#172337] dark:text-[#F8FAFC]">{content.title}</h1>
      </div>

      <div className="space-y-8">
        {content.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">{sec.heading}</h2>
            <p className="text-sm sm:text-base text-[#526075] dark:text-[#94A3B8] leading-relaxed">{sec.body}</p>
          </section>
        ))}
      </div>

      {type === 'shipping' && (
        <section className="pt-8 border-t border-[#E2E8F0] dark:border-[#25344D] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-[#172337] dark:text-[#F8FAFC]">
                Active WooCommerce Delivery Zones
              </h2>
              <p className="text-xs text-[#526075] dark:text-[#94A3B8]">
                Live courier options configured in WooCommerce · Calculate exact rates by entering your delivery address in your bag or at checkout.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#E2E8F0] dark:border-[#25344D] bg-white dark:bg-[#172337] rounded-md text-xs font-medium text-[#172337] dark:text-[#F8FAFC] hover:border-[#2370F4] dark:hover:border-[#60A5FA] transition-colors"
            >
              <span>Calculate Live Shipping in Bag</span>
            </button>
          </div>

          {wooShippingSetup && wooShippingSetup.zones.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {wooShippingSetup.zones
                .filter((zone) => zone.methods.some((m) => m.enabled))
                .map((zone) => (
                  <div
                    key={zone.id}
                    className="bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-5 space-y-3"
                  >
                    <div>
                      <h3 className="font-medium text-sm text-[#172337] dark:text-[#F8FAFC]">{zone.name}</h3>
                      {zone.locations.length > 0 && (
                        <p className="text-xs text-[#526075] dark:text-[#94A3B8] mt-0.5">
                          Regions: {zone.locations.map((loc) => loc.code).join(', ')}
                        </p>
                      )}
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {zone.methods
                        .filter((m) => m.enabled)
                        .map((m) => (
                          <li
                            key={`${zone.id}-${m.instance_id}`}
                            className="flex items-center justify-between gap-2 text-[#526075] dark:text-[#94A3B8]"
                          >
                            <span className="text-[#172337] dark:text-[#F8FAFC] font-medium">{m.title}</span>
                            <span className="text-[11px] shrink-0">Calculated by WooCommerce</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
