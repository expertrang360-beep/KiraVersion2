import { useState } from 'react';
import { ArrowRight, Gift, MessageCircle, Sparkles, Truck, X } from 'lucide-react';
import { motion } from 'motion/react';

/**
 * Hand-crafted layered SVG Poinsettia flower & evergreen holly sprig
 * with subtle botanical breathing motion (compositor-only transform).
 */
export function PoinsettiaSprig({
  className = '',
  flip = false,
}: {
  className?: string;
  flip?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 180 140"
      fill="none"
      aria-hidden="true"
      className={`${flip ? '-scale-x-100' : ''} pointer-events-none select-none ${className}`}
    >
      {/* Evergreen Pine & Holly Leaves */}
      <g className="origin-[90px_80px] christmas-sway-slow">
        <path
          d="M90 78 C66 42, 34 26, 12 30 C24 48, 30 68, 56 80 Z"
          fill="#14532D"
          opacity="0.92"
        />
        <path
          d="M90 78 C114 40, 148 24, 168 32 C156 50, 146 68, 120 82 Z"
          fill="#166534"
          opacity="0.9"
        />
        <path
          d="M84 82 C54 88, 28 104, 16 122 C44 124, 70 112, 90 92 Z"
          fill="#14532D"
          opacity="0.86"
        />
        <path
          d="M96 82 C126 88, 152 104, 164 120 C138 122, 112 110, 92 92 Z"
          fill="#15803D"
          opacity="0.82"
        />
        {/* Leaf Veins */}
        <path
          d="M86 76 L26 36 M94 76 L154 38 M84 84 L30 114 M96 84 L152 112"
          stroke="#4ADE80"
          strokeOpacity="0.22"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>

      {/* Outer Crimson Poinsettia Petals */}
      <g className="origin-[90px_72px] christmas-bloom">
        <path
          d="M90 72 C76 42, 76 16, 90 6 C104 16, 104 42, 90 72 Z"
          fill="#991B1B"
        />
        <path
          d="M90 72 C122 52, 148 52, 158 66 C144 82, 118 82, 90 72 Z"
          fill="#B91C1C"
        />
        <path
          d="M90 72 C112 96, 116 122, 102 132 C88 122, 82 96, 90 72 Z"
          fill="#991B1B"
        />
        <path
          d="M90 72 C62 84, 38 106, 26 96 C28 78, 56 64, 90 72 Z"
          fill="#B91C1C"
        />
        <path
          d="M90 72 C62 54, 42 42, 34 52 C42 70, 62 76, 90 72 Z"
          fill="#DC2626"
        />

        {/* Inner Velvet Red Petals */}
        <path
          d="M90 72 C84 52, 98 32, 118 28 C114 48, 106 64, 90 72 Z"
          fill="#DC2626"
        />
        <path
          d="M90 72 C74 52, 60 32, 54 22 C74 30, 86 48, 90 72 Z"
          fill="#DC2626"
        />
        <path
          d="M90 72 C110 78, 128 96, 134 114 C114 108, 98 92, 90 72 Z"
          fill="#B91C1C"
        />
        <path
          d="M90 72 C70 84, 54 102, 52 122 C72 114, 84 96, 90 72 Z"
          fill="#991B1B"
        />

        {/* Subtle Gold Petal Highlights */}
        <path
          d="M90 70 L90 22 M90 70 L142 66 M90 70 L42 90 M90 70 L114 38"
          stroke="#FDE68A"
          strokeOpacity="0.28"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {/* Golden Stamen Center */}
        <circle cx="90" cy="72" r="9.5" fill="#78350F" />
        <circle cx="86" cy="68" r="3" fill="#FDE68A" />
        <circle cx="94" cy="68" r="2.8" fill="#F59E0B" />
        <circle cx="90" cy="75" r="3.1" fill="#FBBF24" />
        <circle cx="84" cy="74" r="2.2" fill="#FDE68A" />
        <circle cx="96" cy="74" r="2.2" fill="#FCD34D" />
      </g>

      {/* Glossy Holly Berries */}
      <g>
        <circle cx="52" cy="40" r="4.8" fill="#B91C1C" />
        <circle cx="50.5" cy="38.5" r="1.4" fill="#FECACA" />
        <circle cx="62" cy="34" r="4.2" fill="#DC2626" />
        <circle cx="60.8" cy="32.8" r="1.2" fill="#FEE2E2" />
        <circle cx="132" cy="96" r="4.5" fill="#B91C1C" />
        <circle cx="130.6" cy="94.6" r="1.3" fill="#FECACA" />
      </g>
    </svg>
  );
}

/**
 * Animated Silk Crimson Ribbon Bow with two swaying golden bells.
 * Click/hover triggers an extra playful bell chime swing!
 */
export function RibbonAndBells({
  className = '',
  interactive = true,
}: {
  className?: string;
  interactive?: boolean;
}) {
  const [chimeKey, setChimeKey] = useState(0);

  return (
    <button
      type="button"
      onClick={() => interactive && setChimeKey((k) => k + 1)}
      aria-label={interactive ? 'Ring Christmas bells' : undefined}
      title={interactive ? 'Happy Holidays from Kira Secret!' : undefined}
      disabled={!interactive}
      className={`group relative inline-flex items-center justify-center focus:outline-none ${
        interactive ? 'cursor-pointer' : 'pointer-events-none'
      } ${className}`}
    >
      <svg
        key={chimeKey}
        viewBox="0 0 180 156"
        fill="none"
        aria-hidden="true"
        className="w-full h-full overflow-visible"
      >
        {/* Soft ribbon tails */}
        <path
          d="M84 52 C68 82, 46 112, 22 140 L48 134 L54 148 C68 118, 82 86, 90 56 Z"
          fill="#991B1B"
        />
        <path
          d="M96 52 C112 82, 134 112, 158 140 L132 134 L126 148 C112 118, 98 86, 90 56 Z"
          fill="#7F1D1D"
        />

        {/* Hanging Left Golden Bell */}
        <g
          className={`origin-[72px_54px] ${
            chimeKey > 0 ? 'christmas-bell-ring-left' : 'christmas-bell-sway-left'
          }`}
        >
          <path d="M72 54 L58 84" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
          <g transform="rotate(-14 58 88)">
            <path
              d="M42 116 C42 94, 48 80, 58 80 C68 80, 74 94, 74 116 L79 122 L37 122 Z"
              fill="url(#kiraGoldBell)"
              stroke="#92400E"
              strokeWidth="1"
            />
            <ellipse cx="58" cy="122" rx="21" ry="4.5" fill="#B45309" />
            <circle cx="58" cy="126" r="5" fill="#FDE68A" stroke="#92400E" strokeWidth="1" />
            <path
              d="M48 92 C48 88, 52 84, 56 84"
              stroke="#FFFBEB"
              strokeOpacity="0.7"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Hanging Right Golden Bell */}
        <g
          className={`origin-[108px_54px] ${
            chimeKey > 0 ? 'christmas-bell-ring-right' : 'christmas-bell-sway-right'
          }`}
        >
          <path d="M108 54 L122 84" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
          <g transform="rotate(14 122 88)">
            <path
              d="M106 116 C106 94, 112 80, 122 80 C132 80, 138 94, 138 116 L143 122 L101 122 Z"
              fill="url(#kiraGoldBell)"
              stroke="#92400E"
              strokeWidth="1"
            />
            <ellipse cx="122" cy="122" rx="21" ry="4.5" fill="#B45309" />
            <circle cx="122" cy="126" r="5" fill="#FDE68A" stroke="#92400E" strokeWidth="1" />
            <path
              d="M112 92 C112 88, 116 84, 120 84"
              stroke="#FFFBEB"
              strokeOpacity="0.7"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Satin Crimson Bow Loops */}
        <path
          d="M90 48 C68 18, 28 10, 20 34 C14 54, 48 64, 90 50 Z"
          fill="url(#kiraCrimsonRibbon)"
        />
        <path
          d="M90 48 C112 18, 152 10, 160 34 C166 54, 132 64, 90 50 Z"
          fill="url(#kiraCrimsonRibbon)"
        />
        {/* Inner bow shadow fold */}
        <path d="M84 48 C68 38, 52 38, 42 46" stroke="#7F1D1D" strokeWidth="2" strokeOpacity="0.6" strokeLinecap="round" />
        <path d="M96 48 C112 38, 128 38, 138 46" stroke="#7F1D1D" strokeWidth="2" strokeOpacity="0.6" strokeLinecap="round" />
        {/* Satin ribbon knot */}
        <rect x="78" y="34" width="24" height="24" rx="8" fill="#B91C1C" stroke="#FDE68A" strokeOpacity="0.45" strokeWidth="1.2" />

        {/* Gold sparkle trim accents */}
        <circle cx="90" cy="46" r="3.5" fill="#FDE68A" />

        <defs>
          <linearGradient id="kiraGoldBell" x1="37" y1="80" x2="79" y2="122" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="32%" stopColor="#FBBF24" />
            <stop offset="70%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
          <linearGradient id="kiraCrimsonRibbon" x1="20" y1="16" x2="160" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="48%" stopColor="#B91C1C" />
            <stop offset="100%" stopColor="#7F1D1D" />
          </linearGradient>
        </defs>
      </svg>
    </button>
  );
}

/**
 * Lightweight, non-intrusive drifting festive golden sparkle & snow overlay
 * (only 14 GPU-animated particles, pointer-events-none, dismissible).
 */
export function FestiveAmbientParticles({ active }: { active: boolean }) {
  if (!active) return null;

  const specks = [
    { left: '4%', delay: '0s', duration: '14s', size: 6, gold: true },
    { left: '12%', delay: '2.5s', duration: '17s', size: 4, gold: false },
    { left: '21%', delay: '5s', duration: '15s', size: 5, gold: true },
    { left: '32%', delay: '1.2s', duration: '19s', size: 4, gold: false },
    { left: '41%', delay: '6.8s', duration: '16s', size: 5, gold: true },
    { left: '53%', delay: '3.1s', duration: '18s', size: 4, gold: false },
    { left: '62%', delay: '0.7s', duration: '14.5s', size: 6, gold: true },
    { left: '71%', delay: '4.4s', duration: '17.5s', size: 4, gold: false },
    { left: '79%', delay: '2s', duration: '15.5s', size: 5, gold: true },
    { left: '88%', delay: '5.8s', duration: '16.5s', size: 4, gold: false },
    { left: '95%', delay: '1.5s', duration: '18.5s', size: 5, gold: true },
  ];

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-20 pointer-events-none overflow-hidden"
    >
      {specks.map((s, idx) => (
        <span
          key={idx}
          style={
            {
              left: s.left,
              width: s.size,
              height: s.size,
              animationDelay: s.delay,
              animationDuration: s.duration,
            } as React.CSSProperties
          }
          className={`christmas-particle absolute -top-4 rounded-full ${
            s.gold
              ? 'bg-[#FBBF24]/65 shadow-[0_0_6px_rgba(251,191,36,0.55)]'
              : 'bg-white/60 dark:bg-white/45'
          }`}
        />
      ))}
    </div>
  );
}

/**
 * Editorial "Christmas Glow Advantage" showcase band featuring animated
 * poinsettia flowers, crimson silk ribbon & gently swaying golden bells.
 */
export function ChristmasCampaignBanner({
  onNavigate,
  whatsappNumber,
  showParticles,
  onToggleParticles,
}: {
  onNavigate: (path: string) => void;
  whatsappNumber: string;
  showParticles: boolean;
  onToggleParticles: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  const cleanWa = whatsappNumber.replace(/[^0-9]/g, '');

  if (dismissed) return null;

  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-2">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F291E] via-[#132A24] to-[#2B1018] border border-[#D9A441]/30 text-white shadow-lg"
      >
        {/* Subtle Champagne Gold Garland Line across top */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-r from-[#991B1B] via-[#FDE68A] to-[#166534]"
        />

        {/* Decorative Animated Poinsettia Corners */}
        <PoinsettiaSprig className="absolute -bottom-6 -left-8 w-36 sm:w-44 lg:w-52 opacity-85" />
        <PoinsettiaSprig
          flip
          className="absolute -bottom-6 -right-8 w-36 sm:w-44 lg:w-52 opacity-85"
        />

        {/* Subtle radial warm gold glow */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[560px] h-[220px] bg-[#FBBF24]/10 blur-3xl pointer-events-none"
        />

        {/* Top-right utility buttons (sparkle toggle & dismiss) */}
        <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleParticles}
            aria-pressed={showParticles}
            title={showParticles ? 'Pause festive sparkles' : 'Play festive sparkles'}
            aria-label={showParticles ? 'Pause festive sparkles' : 'Play festive sparkles'}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              showParticles
                ? 'bg-[#FBBF24]/15 border-[#FDE68A]/40 text-[#FEF3C7]'
                : 'bg-white/5 border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span className="hidden sm:inline">{showParticles ? 'Sparkle On' : 'Sparkle Off'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Hide holiday banner"
            className="w-7 h-7 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative z-10 px-6 sm:px-10 lg:px-14 py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Interactive Ribbon & Bells centerpiece */}
          <div className="lg:col-span-3 flex flex-col items-center text-center">
            <RibbonAndBells className="w-32 h-28 sm:w-36 sm:h-32 drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]" />
            <p className="mt-1 text-[11px] text-[#FDE68A]/85 tracking-wide">
              Tap the bells for a festive chime
            </p>
          </div>

          {/* Holiday Messaging & CTAs */}
          <div className="lg:col-span-6 text-center lg:text-left space-y-3">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#FDE68A]">
              Season&apos;s Greetings · Christmas Glow Advantage
            </p>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight text-balance">
              Glow Into the Holidays with Curated Gift Sets
            </h2>
            <p className="text-sm sm:text-[15px] text-white/80 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Treat yourself or surprise someone special this Christmas with original brightening body sets, serums, and nourishing oils — freshly packed with priority Lagos dispatch &amp; nationwide waybill.
            </p>

            {/* Real Festive Advantages (no fake discount claims) */}
            <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs text-[#FEF3C7]">
              <span className="inline-flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5 text-[#FBBF24]" />
                <span>Curated Gifting Sets</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#4ADE80]" />
                <span>Priority Holiday Dispatch</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#FDE68A]" />
                <span>Verified Original Formulations</span>
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="lg:col-span-3 flex flex-col items-stretch sm:items-center lg:items-end gap-3">
            <a
              href="/shop?sort=price-desc"
              onClick={(e) => go(e, '/shop?sort=price-desc')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#B91C1C] hover:bg-[#DC2626] text-white text-sm font-semibold rounded-md border border-[#FDE68A]/35 shadow-sm transition-all whitespace-nowrap active:scale-[0.98]"
            >
              <span>Shop Christmas Sets</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </a>
            {cleanWa ? (
              <a
                href={`https://wa.me/${cleanWa}?text=${encodeURIComponent('Merry Christmas Kira Secret Skincare! Please recommend a Christmas gift set for my skin goal.')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-medium rounded-md transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                <span>Ask Gift Concierge</span>
              </a>
            ) : (
              <a
                href="/shop?sort=newest"
                onClick={(e) => go(e, '/shop?sort=newest')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-medium rounded-md transition-colors whitespace-nowrap"
              >
                <span>View New Arrivals</span>
              </a>
            )}
          </div>
        </div>
      </motion.div>
    </section>
  );
}
