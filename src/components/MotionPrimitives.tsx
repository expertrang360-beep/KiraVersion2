import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 18,
}: ScrollRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface KineticMarqueeProps {
  items: string[];
  className?: string;
}

export function KineticMarquee({ items, className = '' }: KineticMarqueeProps) {
  if (!items.length) return null;

  return (
    <div
      aria-label="Store highlights"
      className={`marquee-wrapper relative overflow-hidden border-y border-[#E2E8F0] dark:border-[#25344D] bg-[#F4F7FC]/70 dark:bg-[#131C2E]/80 py-3 ${className}`}
    >
      <div className="marquee-track items-center gap-8 sm:gap-12 pr-8 sm:pr-12">
        {[...items, ...items].map((item, idx) => (
          <div
            key={`${item}-${idx}`}
            aria-hidden={idx >= items.length}
            className="flex items-center gap-8 sm:gap-12 shrink-0 whitespace-nowrap"
          >
            <span className="text-xs sm:text-[13px] font-medium tracking-[0.08em] uppercase text-[#172337] dark:text-[#E2E8F0]">
              {item}
            </span>
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[#2370F4] dark:bg-[#60A5FA] shrink-0 opacity-75"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 520);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={scrollToTop}
          initial={{ opacity: 0, scale: 0.9, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Scroll back to top"
          title="Back to top"
          className="fixed bottom-20 right-5 sm:bottom-24 sm:right-7 z-30 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/95 dark:bg-[#172337]/95 border border-[#E2E8F0] dark:border-[#25344D] text-[#172337] dark:text-[#F8FAFC] shadow-md hover:border-[#2370F4] dark:hover:border-[#60A5FA] hover:text-[#2370F4] dark:hover:text-[#60A5FA] transition-colors flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2370F4]"
        >
          <ArrowUp className="w-4 h-4" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
