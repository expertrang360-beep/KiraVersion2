import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Pause,
  Play,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SmartImage } from './SmartImage';

interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  primaryCta: { label: string; href: string };
  secondaryCta?: { label: string; href: string; external?: boolean };
}

const SLIDE_DURATION_MS = 6500;

export function HeroSlideshow({
  onNavigate,
  whatsappNumber,
}: {
  onNavigate: (path: string) => void;
  whatsappNumber: string;
}) {
  const cleanWa = whatsappNumber.replace(/[^0-9]/g, '');

  const slides: HeroSlide[] = useMemo(
    () => [
      {
        id: 'glow-collection',
        eyebrow: 'Kira Secret Global · Skin Shopping Made Easy',
        title: 'Quality Cosmetics & Radiant Glow Skincare',
        description:
          'Original halfcast strong whitening big sets, glowing body lotions, face creams, shower gels, pure organic powders, and stretch mark treatments with nationwide waybill.',
        image: '/src/assets/images/hero_slide_glow_collection_1797993490682.jpg',
        imageAlt:
          'Kira Secret brightening body lotion bottles, glowing amber serum dropper, and face creams on limestone',
        primaryCta: { label: 'Shop Collection', href: '/shop' },
        secondaryCta: cleanWa
          ? {
              label: 'WhatsApp Concierge',
              href: `https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello Kira Secret Skincare, I need routine guidance for my skin shade.')}`,
              external: true,
            }
          : { label: 'Explore Trending', href: '/shop?sort=bestselling' },
      },
      {
        id: 'new-arrivals',
        eyebrow: 'Just Published · Fresh Restocks',
        title: 'New Arrivals for Daily Radiance',
        description:
          'Discover the latest Vitamin C concentrates, botanical shower gels, pro-mixing organic powders, and hydrating cleansers formulated for tropical climates.',
        image: '/src/assets/images/hero_slide_new_arrivals_1797993490191.jpg',
        imageAlt:
          'Freshly formulated translucent serums, botanical shower gel, and pure organic skincare powders on cool stone',
        primaryCta: { label: 'Shop New Arrivals', href: '/shop?sort=newest' },
        secondaryCta: { label: 'View Trending', href: '/shop?sort=bestselling' },
      },
      {
        id: 'luxury-sets',
        eyebrow: 'Signature Full Sets · Highest-Valued',
        title: 'Complete Transformation Body Sets',
        description:
          'Elevate your ritual with our most sought-after full sets, concentrated oils, and targeted dark-knuckle and hyperpigmentation treatments.',
        image: '/src/assets/images/hero_slide_luxury_sets_1797993490356.jpg',
        imageAlt:
          'Curated luxury skincare treatment bottles, golden glow oil dropper, and exfoliating soap bars on slate pedestal',
        primaryCta: { label: 'Shop Featured Sets', href: '/shop?sort=price-desc' },
        secondaryCta: { label: 'Browse All', href: '/shop' },
      },
    ],
    [cleanWa]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const pointerStartX = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const total = slides.length;
  const activeSlide = slides[activeIndex];
  const autoPaused = paused || hovered || prefersReducedMotion;

  const goTo = useCallback(
    (nextIdx: number, dir?: number) => {
      const target = ((nextIdx % total) + total) % total;
      setDirection(dir ?? (target >= activeIndex ? 1 : -1));
      setActiveIndex(target);
    },
    [total, activeIndex]
  );

  const goNext = useCallback(() => {
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    if (autoPaused) return;
    const timer = window.setInterval(goNext, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [autoPaused, goNext, activeIndex]);

  const handleLink = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    onNavigate(href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('a, button')) return;
    pointerStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (pointerStartX.current === null) return;
    const delta = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(delta) > 48) {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured skincare campaigns"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={() => setHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className="relative w-full overflow-hidden rounded-2xl bg-[#0F1A2C] text-white min-h-[430px] sm:min-h-[480px] lg:min-h-[520px] flex items-end lg:items-center select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4]"
    >
      {/* Background Campaign Slides with Ken Burns zoom */}
      <AnimatePresence initial={false} mode="sync">
        <motion.div
          key={activeSlide.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0"
        >
          <SmartImage
            src={activeSlide.image}
            alt={activeSlide.imageAlt}
            loading={activeIndex === 0 ? 'eager' : 'lazy'}
            fetchPriority={activeIndex === 0 ? 'high' : 'auto'}
            className={`w-full h-full object-cover object-center ${
              !prefersReducedMotion ? 'hero-ken-burns' : ''
            }`}
          />
          {/* Measured dark scrim ensuring WCAG AA contrast for slide copy */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B111D]/90 via-[#0B111D]/55 to-[#0B111D]/20 lg:bg-gradient-to-r lg:from-[#0B111D]/88 lg:via-[#0B111D]/58 lg:to-[#0B111D]/15"
          />
        </motion.div>
      </AnimatePresence>

      {/* Slide Content Overlay */}
      <div className="relative z-10 w-full px-6 sm:px-10 lg:px-14 pt-20 pb-20 lg:py-16">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={activeSlide.id}
            initial={{ opacity: 0, x: direction * 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -16 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-xl"
          >
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.2em] font-semibold text-[#93C5FD]">
              {activeSlide.eyebrow}
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-5xl lg:text-[52px] font-bold leading-[1.07] text-white text-balance">
              {activeSlide.title}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-white/85 leading-relaxed max-w-md">
              {activeSlide.description}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3 sm:gap-4">
              <a
                href={activeSlide.primaryCta.href}
                onClick={(e) => handleLink(e, activeSlide.primaryCta.href)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#2370F4] hover:bg-[#1B5CD1] text-white text-sm font-semibold rounded-md shadow-xs transition-all duration-150 whitespace-nowrap active:scale-[0.98]"
              >
                <span>{activeSlide.primaryCta.label}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </a>

              {activeSlide.secondaryCta &&
                (activeSlide.secondaryCta.external ? (
                  <a
                    href={activeSlide.secondaryCta.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white/12 hover:bg-white/22 backdrop-blur-sm border border-white/30 text-white text-sm font-medium rounded-md transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0 text-[#93C5FD]" />
                    <span>{activeSlide.secondaryCta.label}</span>
                  </a>
                ) : (
                  <a
                    href={activeSlide.secondaryCta.href}
                    onClick={(e) => handleLink(e, activeSlide.secondaryCta!.href)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white/12 hover:bg-white/22 backdrop-blur-sm border border-white/30 text-white text-sm font-medium rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>{activeSlide.secondaryCta.label}</span>
                  </a>
                ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Controls Bar: Progress Indicators + Slide Counter + Prev/Next/Pause */}
      <div className="absolute bottom-0 inset-x-0 z-20 px-6 sm:px-10 lg:px-14 pb-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-1 max-w-xs" role="tablist" aria-label="Choose hero slide">
          {slides.map((slide, idx) => {
            const isCurrent = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`Slide ${idx + 1}: ${slide.title}`}
                onClick={() => goTo(idx)}
                className="group relative h-6 flex-1 flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
              >
                <span className="w-full h-[3px] rounded-full bg-white/30 overflow-hidden block">
                  {isCurrent && (
                    <span
                      key={`${activeIndex}-${paused}`}
                      style={{ '--slide-duration': `${SLIDE_DURATION_MS}ms` } as React.CSSProperties}
                      className={`block h-full w-full bg-white rounded-full ${
                        prefersReducedMotion
                          ? ''
                          : `slide-progress-fill ${autoPaused ? 'slide-progress-paused' : ''}`
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            aria-live="polite"
            className="hidden sm:inline text-xs font-medium text-white/80 tabular-nums mr-1"
          >
            {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
            title={paused ? 'Resume slideshow' : 'Pause slideshow'}
            className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/25 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white transition-colors"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous slide"
            className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/25 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next slide"
            className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/25 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
