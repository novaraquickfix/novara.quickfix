import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, PlusCircle, Sparkles } from 'lucide-react';

// All images from public/banner — filenames exactly as on disk
export const SLIDES = [
  {
    categoryId: 'plumbing',
    categoryLabel: '🔧 Plumbing',
    src: '/banner/Expert Plumbing Services by Handyman Unique – Fast & Reliable!.jpg',
    headline: 'Fast & Reliable Plumbing',
    sub: 'Certified plumbers dispatched to your door in 30 minutes.',
    cta: 'Find a Plumber',
  },
  {
    categoryId: 'borehole',
    categoryLabel: '🌊 Borehole Drilling',
    src: '/banner/Borewell Drilling Services in Ahmedabad _ Jaldhara Borewell.jpg',
    headline: 'Borehole Drilling Experts',
    sub: 'Deep-well drilling and pump installation by certified rigs.',
    cta: 'Get a Drilling Quote',
  },
  {
    categoryId: 'carpentry',
    categoryLabel: '🪚 Carpentry',
    src: '/banner/A carpenter creates a unique wooden chair in a cozy workshop, putting his heart into eve.jpg',
    headline: 'Master Carpentry & Furniture',
    sub: 'Custom cabinets, doors and furniture crafted with precision.',
    cta: 'Book a Carpenter',
  },
  {
    categoryId: 'electrical',
    categoryLabel: '⚡ Specialized Trades',
    src: '/banner/3 Specialized Tools You Didn\'t Know You Needed -___.jpg',
    headline: 'Specialized Trade Tools',
    sub: 'Skilled artisans with the right equipment for every job.',
    cta: 'Browse Artisans',
  },
  {
    categoryId: 'painting',
    categoryLabel: '🎨 Painting',
    src: '/banner/Should You Paint Trim, Walls or Ceilings First_.jpg',
    headline: 'Professional Painting & Finishing',
    sub: 'Interior & exterior painting done clean, on time, on budget.',
    cta: 'Get a Paint Quote',
  },
  {
    categoryId: 'mechanic',
    categoryLabel: '🚗 Auto Mechanic',
    src: '/banner/Car service Photos - Download Free High-Quality Pictures _ Magnific (formerly Freepik).jpg',
    headline: 'Auto Repair & Mechanic Services',
    sub: 'Diagnostics, engine tune-ups, and roadside assistance by vetted mechanics.',
    cta: 'Find a Mechanic',
  },
  {
    categoryId: 'catering',
    categoryLabel: '🍽️ Catering & Events',
    src: '/banner/Find everything you need for your unique wedding.jpg',
    headline: 'Event & Wedding Services',
    sub: 'Caterers, decorators, sound, and event staff for your special occasions.',
    cta: 'Book Event Pros',
  },
];

const AUTO_PLAY_MS = 4500;

interface BannerSliderProps {
  onPostRequest: () => void;
  activeCategoryId?: string;
  onSlideChange?: (categoryId: string, index: number) => void;
  heightClassName?: string;
}

export function BannerSlider({
  onPostRequest,
  activeCategoryId,
  onSlideChange,
  heightClassName,
}: BannerSliderProps) {
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState<'left' | 'right'>('right');
  const [paused, setPaused] = useState(false);

  const go = useCallback(
    (idx: number, dir: 'left' | 'right') => {
      setDirection(dir);
      setCurrent(idx);
      onSlideChange?.(SLIDES[idx].categoryId, idx);
    },
    [onSlideChange]
  );

  // Sync slider when parent selects a category pill
  useEffect(() => {
    if (!activeCategoryId) return;
    const matchIdx = SLIDES.findIndex((s) => s.categoryId === activeCategoryId);
    if (matchIdx !== -1 && matchIdx !== current) {
      setDirection(matchIdx > current ? 'right' : 'left');
      setCurrent(matchIdx);
    }
  }, [activeCategoryId]);

  const prev = () => go((current - 1 + SLIDES.length) % SLIDES.length, 'left');
  const next = useCallback(
    () => go((current + 1) % SLIDES.length, 'right'),
    [current, go]
  );

  // Auto-play
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(next, AUTO_PLAY_MS);
    return () => clearTimeout(id);
  }, [current, paused, next]);

  const slide = SLIDES[current];

  const variants = {
    enter: (dir: 'left' | 'right') => ({
      x: dir === 'right' ? '100%' : '-100%',
      opacity: 0,
    }),
    center: { x: 0, opacity: 1 },
    exit: (dir: 'left' | 'right') => ({
      x: dir === 'right' ? '-100%' : '100%',
      opacity: 0,
    }),
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-3xl shadow-xl ${
        heightClassName ||
        'min-h-[240px] sm:min-h-[270px] md:h-[280px] lg:h-[300px] xl:h-[320px]'
      }`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      {/* Slides */}
      <AnimatePresence mode="popLayout" custom={direction}>
        <motion.div
          key={current}
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
          className="absolute inset-0"
        >
          {/* Background image */}
          <img
            src={slide.src}
            alt={slide.headline}
            className="absolute inset-0 w-full h-full object-cover"
            draggable={false}
          />

          {/* Gradient overlay — full coverage on mobile, left-heavy on desktop */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/30 sm:bg-gradient-to-r sm:from-black/85 sm:via-black/55 sm:to-transparent" />

          {/* Text content */}
          <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 md:p-10 lg:p-12 pb-8 sm:pb-9 md:pb-12 lg:pb-14 max-w-sm sm:max-w-md md:max-w-xl lg:max-w-2xl">
            <span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-white/20 backdrop-blur-md text-[9px] sm:text-[11px] font-bold text-white mb-2 sm:mb-3">
              <Sparkles className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-yellow-300" />
              Verified Pros · 30-min Dispatch
            </span>
            <h2 className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-black text-white leading-tight mb-1.5 sm:mb-2.5 drop-shadow-md">
              {slide.headline}
            </h2>
            <p className="text-[11px] sm:text-xs md:text-sm lg:text-base text-white/90 mb-3.5 sm:mb-5 leading-relaxed line-clamp-2 max-w-lg">
              {slide.sub}
            </p>
            <button
              onClick={onPostRequest}
              className="self-start inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-3 rounded-xl sm:rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-[11px] sm:text-sm font-bold shadow-lg transition active:scale-95"
            >
              <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {slide.cta}
            </button>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Prev / Next arrows (shown on sm+ screens to preserve mobile text area) */}
      <button
        onClick={prev}
        className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm text-white items-center justify-center transition z-10"
        aria-label="Previous slide"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        onClick={next}
        className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm text-white items-center justify-center transition z-10"
        aria-label="Next slide"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Dot indicators */}
      <div className="absolute bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
        {SLIDES.map((_, i) => (
          <button
            key={i}
            onClick={() => go(i, i > current ? 'right' : 'left')}
            aria-label={`Slide ${i + 1}`}
            className={`rounded-full transition-all ${i === current
                ? 'w-4 sm:w-5 h-1.5 sm:h-2 bg-[#38BDF8]'
                : 'w-1.5 sm:w-2 h-1.5 sm:h-2 bg-white/60 hover:bg-white'
              }`}
          />
        ))}
      </div>
    </div>
  );
}

