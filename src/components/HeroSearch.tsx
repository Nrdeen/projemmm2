import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Breed, Category, Region } from '../types/marketplace';
import { useI18n } from '../lib/i18n';
import { useSiteCustomization } from '../lib/site-customization-context';
import {
  HERO_AUTOPLAY_INTERVAL_MS,
  resolveHeroKeyAction,
  resolveHeroSwipeDirection,
  stepHeroSlide,
} from '../lib/hero-slider';

export interface QuickFilterValues {
  q: string;
  categoryId: string;
  breedId: string;
  regionId: string;
  maxPrice: string;
}

interface HeroSearchProps {
  categories: Category[];
  breeds: Breed[];
  regions: Region[];
  onSearch: (filters: QuickFilterValues) => void;
  onBrowseAll: () => void;
  onAddListing?: () => void;
  onExploreBreeds?: () => void;
  onHowItWorks?: () => void;
}

interface HeroCopySlide {
  id: string;
  badge: string;
  title: string;
  accent: string;
  description: string;
}

const HERO_BG_SRC = '/assets/hero/hero-market-background.png';
const HERO_RAM_SRC = '/assets/hero/hero-ram-cutout.png';
const HERO_CAMEL_SRC = '/assets/hero/hero-camel-cutout.png';
const HERO_CAMEL_SUNSET_SRC = '/assets/aistudio/image_3b0bca2e.png';

const HERO_COPY_SLIDES_AR: HeroCopySlide[] = [
  {
    id: 'marketplace',
    badge: 'المنصة السعودية المتخصصة للثروة الحيوانية',
    title: 'سوق المواشي الموثوق',
    accent: 'من المراح إلى المشتري مباشرة',
    description:
      'تصفح إعلانات النعيمي والنجدي والحري والعارضي والإبل في جميع مناطق المملكة مع مواصفات دقيقة وتواصل مباشر وموثوق.',
  },
  {
    id: 'munaqiya-camel',
    badge: 'من موروثنا إلى مستقبلنا',
    title: 'مِرباح — المنصة السعودية للثروة الحيوانية',
    accent: 'سوم مباشر وموثّق مع فحص السلالات والأوزان',
    description:
      'حلالك إرثك: أعرض مواشيك بمواصفات موثقة وتواصل مباشرة مع المربين والمشترين في كافة مناطق المملكة بكل ثقة وشفافية.',
  },
];

const HERO_COPY_SLIDES_EN: HeroCopySlide[] = [
  {
    id: 'marketplace',
    badge: 'Your digital destination for authentic livestock breeds in Saudi Arabia',
    title: 'Saudi Livestock Market',
    accent: 'Authentic breeds with easier selection',
    description:
      'Discover the best livestock and authentic breeds, and connect directly with breeders across all regions of the Kingdom.',
  },
  {
    id: 'munaqiya-camel',
    badge: 'From Our Heritage to Our Future',
    title: 'Mirbah — Saudi Livestock Platform',
    accent: 'Verified direct bidding, pure breeds & clear specs',
    description:
      'Showcase your herd with verified specs and connect directly with trusted breeders and serious buyers across Saudi Arabia.',
  },
];

export function HeroSearch({
  onBrowseAll,
  onAddListing,
}: HeroSearchProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const { lang, isEn, dir } = useI18n();
  const { config: siteConfig } = useSiteCustomization();
  const DirArrow = isEn ? ArrowRight : ArrowLeft;

  const slides = useMemo<HeroCopySlide[]>(() => {
    if (isEn) return HERO_COPY_SLIDES_EN;
    const first = siteConfig.hero.slides[0];
    const second = siteConfig.hero.slides[1];
    return [
      first
        ? {
            id: first.id || 'marketplace',
            badge: first.badgeAr || HERO_COPY_SLIDES_AR[0].badge,
            title: first.titleAr || HERO_COPY_SLIDES_AR[0].title,
            accent: first.accentAr || HERO_COPY_SLIDES_AR[0].accent,
            description: first.descriptionAr || HERO_COPY_SLIDES_AR[0].description,
          }
        : HERO_COPY_SLIDES_AR[0],
      {
        id: 'munaqiya-camel',
        badge: 'من موروثنا إلى مستقبلنا',
        title: second?.titleAr
          ? `مِرباح — ${second.titleAr}`
          : HERO_COPY_SLIDES_AR[1].title,
        accent: second?.accentAr || HERO_COPY_SLIDES_AR[1].accent,
        description: second?.descriptionAr || HERO_COPY_SLIDES_AR[1].description,
      },
    ];
  }, [isEn, siteConfig.hero.slides]);

  const slideCount = slides.length;
  const safeSlide = ((activeSlide % slideCount) + slideCount) % slideCount;
  const marketSlide = slides[0];
  const editorialSlide = slides[1];
  const isEditorialActive = safeSlide === 1;

  useEffect(() => {
    setActiveSlide(0);
  }, [lang]);

  useEffect(() => {
    if (slideCount <= 1 || isPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => stepHeroSlide(prev, slideCount, 'next'));
    }, HERO_AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [slideCount, isPaused]);

  const goToSlide = (index: number) => {
    setActiveSlide(((index % slideCount) + slideCount) % slideCount);
  };

  const handleStep = (direction: 'next' | 'prev') => {
    setActiveSlide((prev) => stepHeroSlide(prev, slideCount, direction));
  };

  const handleHeroKeyDown = (e: React.KeyboardEvent) => {
    const action = resolveHeroKeyAction(e.key, dir);
    if (!action) return;
    e.preventDefault();
    if (action === 'next') goToSlide(stepHeroSlide(safeSlide, slideCount, 'next'));
    else if (action === 'prev') goToSlide(stepHeroSlide(safeSlide, slideCount, 'prev'));
    else if (action === 'first') goToSlide(0);
    else if (action === 'last') goToSlide(slideCount - 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.changedTouches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch) return;
    const swipe = resolveHeroSwipeDirection(touch.clientX - start.x, touch.clientY - start.y);
    if (!swipe) return;
    goToSlide(stepHeroSlide(safeSlide, slideCount, swipe));
  };

  const browseLabel = isEn ? 'Browse Listings' : siteConfig.hero.secondaryCtaAr || 'تصفح السوق';
  const addLabel = isEn ? 'Add your listing' : siteConfig.hero.primaryCtaAr || 'أضف إعلان حلالك';

  return (
    <div className="bg-[var(--color-canvas)] transition-colors">
      <section
        aria-label={isEn ? 'Saudi Livestock Market' : 'سوق المواشي السعودية'}
        data-testid="home-hero-carousel"
        className="relative isolate overflow-hidden bg-[#FDFBF7] dark:bg-[#16100A] transition-colors"
        style={{ ['--hero-autoplay-ms' as string]: `${HERO_AUTOPLAY_INTERVAL_MS}ms` }}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsPaused(false);
          }
        }}
        onKeyDown={handleHeroKeyDown}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative min-h-[345px] sm:min-h-[395px] lg:h-[clamp(400px,31vw,465px)] w-full">
          {/* SLIDE 1: Classic Mirbah Market Composition */}
          <div
            aria-hidden={isEditorialActive}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              isEditorialActive ? 'opacity-0 pointer-events-none z-0' : 'opacity-100 z-10'
            }`}
          >
            {/* Market background */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <img
                key={safeSlide === 0 ? 'bg-market-active' : 'bg-market-idle'}
                src={HERO_BG_SRC}
                alt=""
                width={2048}
                height={601}
                decoding="async"
                fetchPriority="high"
                className={`absolute inset-0 h-full w-full object-cover object-[center_42%] transition-opacity dark:opacity-25 ${
                  !isEditorialActive ? 'hero-ken-burns-active' : ''
                }`}
              />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(253,251,247,0.58)_0%,rgba(253,251,247,0.24)_38%,rgba(253,251,247,0.06)_62%,transparent_78%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(22,16,10,0.72)_0%,rgba(22,16,10,0.48)_44%,rgba(22,16,10,0.28)_68%,transparent_86%)]" />
              <div
                className="pointer-events-none absolute inset-0 bg-[var(--color-green)] transition-opacity"
                style={{
                  opacity: Math.max(0, Math.min(0.6, (siteConfig.hero.overlayOpacity - 25) / 140)),
                }}
              />
              <div className="absolute inset-x-0 bottom-0 h-[28%] bg-gradient-to-t from-[#FDFBF7] via-[#FDFBF7]/70 to-transparent dark:from-[#16100A] dark:via-[#16100A]/80" />
              <div className="absolute inset-y-0 left-0 w-[10%] bg-gradient-to-r from-[#FDFBF7]/50 to-transparent dark:from-[#16100A]/70" />
              <div className="absolute inset-y-0 right-0 w-[10%] bg-gradient-to-l from-[#FDFBF7]/50 to-transparent dark:from-[#16100A]/70" />
            </div>

            <div className="relative mx-auto flex h-full min-h-[345px] w-full max-w-[1500px] flex-col items-center justify-center px-4 pb-11 pt-6 sm:min-h-[395px] sm:px-6 sm:pb-12 sm:pt-7 lg:min-h-0 lg:px-8">
              {siteConfig.hero.showSideVisuals && (
                <>
                  <img
                    src={HERO_RAM_SRC}
                    alt=""
                    width={655}
                    height={599}
                    decoding="async"
                    className="pointer-events-none absolute bottom-0 left-[-28px] z-[1] hidden h-auto w-[27vw] min-w-[210px] max-w-[390px] select-none sm:block lg:left-[-44px] lg:max-w-[420px]"
                  />
                  <img
                    src={HERO_CAMEL_SRC}
                    alt=""
                    width={656}
                    height={567}
                    decoding="async"
                    className="pointer-events-none absolute bottom-0 right-0 z-[1] hidden h-auto w-[25vw] min-w-[200px] max-w-[370px] select-none sm:block lg:max-w-[400px]"
                  />
                </>
              )}

              <div className="relative z-10 mx-auto flex w-full max-w-[700px] flex-col items-center px-2 text-center sm:px-5">
                <div
                  key={!isEditorialActive ? `copy-0-${safeSlide}` : 'copy-0-hidden'}
                  className={!isEditorialActive ? 'mirbah-hero-headline-enter w-full' : 'w-full'}
                  aria-live={!isEditorialActive ? 'polite' : undefined}
                  data-testid={!isEditorialActive ? 'home-hero-slide-copy' : undefined}
                  data-slide-id={!isEditorialActive ? marketSlide.id : undefined}
                >
                  <div className="mb-2 box-border inline-flex max-w-full flex-row items-center justify-center gap-1.5 rounded-full border border-[#C79A54]/85 bg-[#FFF8EE]/95 dark:bg-[#2C2015]/95 px-3 py-1 text-[14px] font-semibold text-[#3D2E20] dark:text-[#F5EFE4] sm:px-4 sm:py-1.5 shadow-2xs">
                    <span className="truncate">{marketSlide.badge}</span>
                    <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-[#C79A54] text-[#1A140D]">
                      <CheckCircle2 size={12} aria-hidden="true" />
                    </span>
                  </div>

                  <h1 className="w-full font-display text-[27px] font-semibold leading-[1.38] text-[#1A140D] dark:text-[#F5EFE4] sm:text-[35px] sm:leading-[48px] lg:text-[38px] lg:leading-[52px]">
                    {marketSlide.title}
                    <br />
                    <strong className="font-semibold text-[#9A7440] dark:text-[#D4AA68]">
                      {marketSlide.accent}
                    </strong>
                  </h1>

                  <p className="mx-auto mt-2.5 max-w-[562px] text-[14px] font-normal leading-[25px] text-[#3D2E20]/90 dark:text-[#E4D1AB]/90 sm:mt-3 sm:text-[15.5px] sm:leading-[27px]">
                    {marketSlide.description}
                  </p>
                </div>

                <div className="mt-4 flex w-full flex-col items-center justify-center gap-2.5 sm:mt-5 sm:w-auto sm:flex-row sm:gap-3.5">
                  <button
                    type="button"
                    tabIndex={isEditorialActive ? -1 : 0}
                    onClick={onBrowseAll}
                    className="inline-flex h-[44px] w-full items-center justify-center gap-2.5 rounded-full bg-[var(--color-green)] px-6 text-[15px] font-bold text-white transition-colors hover:bg-[var(--color-green-hover)] cursor-pointer sm:h-[46px] sm:w-auto sm:px-7 shadow-sm"
                  >
                    <span>{browseLabel}</span>
                    <span className="grid h-[15px] w-[15px] grid-cols-2 gap-[2px]" aria-hidden="true">
                      <span className="rounded-[2px] bg-white" />
                      <span className="rounded-[2px] bg-white" />
                      <span className="rounded-[2px] bg-white" />
                      <span className="rounded-[2px] bg-white" />
                    </span>
                  </button>
                  <button
                    type="button"
                    tabIndex={isEditorialActive ? -1 : 0}
                    onClick={() => onAddListing?.()}
                    className="inline-flex h-[44px] w-full items-center justify-center gap-2.5 rounded-full border border-[#C79A54] bg-white/95 dark:bg-[#211810]/95 px-6 text-[14.5px] font-bold text-[#1A140D] dark:text-[#F5EFE4] transition-colors hover:bg-[#FFF8EE] dark:hover:bg-[#2C2015] cursor-pointer sm:h-[46px] sm:w-auto sm:px-7 shadow-2xs"
                  >
                    <span>{addLabel}</span>
                    <span
                      className="grid h-5 w-5 place-items-center rounded-full bg-[#C79A54] text-[12px] font-black leading-none text-[#1A140D]"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* SLIDE 2: Golden Desert Sunset Camel Banner with Atmospheric Lighting */}
          <div
            aria-hidden={!isEditorialActive}
            className={`absolute inset-0 bg-[#1B1209] transition-opacity duration-700 ease-out ${
              isEditorialActive ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            }`}
          >
            {/* Full-width panoramic camel sunset image framed cleanly without excessive crop */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <img
                key={safeSlide === 1 ? 'bg-camel-active' : 'bg-camel-idle'}
                src={HERO_CAMEL_SUNSET_SRC}
                alt=""
                width={2005}
                height={784}
                decoding="async"
                className={`absolute inset-0 h-full w-full object-cover brightness-[1.03] contrast-[1.05] saturate-[1.07] ${
                  dir === 'rtl' ? 'object-[left_20%]' : 'object-[right_20%] -scale-x-100'
                } ${isEditorialActive ? 'hero-ken-burns-active' : ''}`}
              />

              {/* Warm sunset sun-flare rim light pulsing softly behind the camel */}
              <div
                className={`hero-sun-glow pointer-events-none absolute -top-24 h-[420px] w-[420px] rounded-full blur-3xl mix-blend-screen ${
                  dir === 'rtl' ? '-left-16' : '-right-16'
                }`}
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,212,135,0.52) 0%, rgba(236,169,74,0.22) 45%, transparent 74%)',
                }}
              />

              {/* Diagonal warm golden sunbeam streak across the sky */}
              <div
                className={`hero-sunbeam pointer-events-none absolute -top-20 h-[140%] w-[260px] blur-2xl mix-blend-screen ${
                  dir === 'rtl' ? 'left-[14%]' : 'right-[14%]'
                }`}
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,222,162,0.34) 0%, rgba(242,181,88,0.12) 55%, transparent 100%)',
                }}
              />

              {/* Soft warm amber-espresso readability gradient keeping sky & desert horizon visible */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    dir === 'rtl'
                      ? 'linear-gradient(to right, rgba(22,14,7,0.03) 0%, rgba(24,15,8,0.22) 42%, rgba(20,12,6,0.70) 68%, rgba(16,10,5,0.88) 100%)'
                      : 'linear-gradient(to left, rgba(22,14,7,0.03) 0%, rgba(24,15,8,0.22) 42%, rgba(20,12,6,0.70) 68%, rgba(16,10,5,0.88) 100%)',
                }}
              />

              {/* Subtle bottom golden-shadow edge & top rim highlight */}
              <div className="absolute inset-x-0 bottom-0 h-[28%] bg-gradient-to-t from-[#160F08]/75 via-[#160F08]/20 to-transparent" />
              <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#F6D38D]/45 to-transparent" />
            </div>

            <div className="relative z-10 mx-auto flex h-full min-h-[345px] w-full max-w-[1280px] items-center px-5 pb-11 pt-6 sm:min-h-[395px] sm:px-8 sm:pb-12 sm:pt-7 lg:min-h-0 lg:px-10">
              <div
                key={isEditorialActive ? `copy-1-${safeSlide}` : 'copy-1-hidden'}
                className={`w-full max-w-[560px] text-start ${
                  isEditorialActive ? 'mirbah-hero-headline-enter' : ''
                }`}
                aria-live={isEditorialActive ? 'polite' : undefined}
                data-testid={isEditorialActive ? 'home-hero-slide-copy' : undefined}
                data-slide-id={isEditorialActive ? editorialSlide.id : undefined}
              >
                {/* Kicker + Gold Rule Divider */}
                <div className="mb-2.5 flex items-center gap-3.5 max-w-full">
                  <span className="font-display text-[15px] sm:text-[18px] font-bold text-[#F3D393] tracking-wide whitespace-nowrap drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
                    {editorialSlide.badge}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-[1.5px] flex-1 max-w-[110px] bg-gradient-to-l rtl:bg-gradient-to-l ltr:bg-gradient-to-r from-[#E6BD6E]/80 to-transparent"
                  />
                </div>

                {/* Editorial Display Headline */}
                <h2 className="font-display text-[26px] sm:text-[34px] lg:text-[39px] font-black leading-[1.2] text-[#F8DFAA] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]">
                  {editorialSlide.title}
                </h2>

                <p className="mt-1.5 font-display text-[17px] sm:text-[21px] font-extrabold leading-[1.35] text-[#FFF9EE] drop-shadow-[0_2px_10px_rgba(0,0,0,0.68)]">
                  {editorialSlide.accent}
                </p>

                <p className="mt-2.5 max-w-[500px] text-[13.5px] sm:text-[15px] leading-[1.75] text-[#FDF6EA]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.82)]">
                  {editorialSlide.description}
                </p>

                {/* Munaqiya-Inspired Gold + Ghost CTAs */}
                <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    tabIndex={isEditorialActive ? 0 : -1}
                    onClick={() => onAddListing?.()}
                    className="inline-flex h-[42px] sm:h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#E0B76E] to-[#BF8E40] hover:from-[#ECC580] hover:to-[#CE9D4E] px-5 sm:px-7 text-[14px] sm:text-[15px] font-extrabold text-[#16100A] shadow-[0_10px_26px_-8px_rgba(224,183,110,0.62)] transition-all cursor-pointer"
                  >
                    <span>{addLabel}</span>
                    <span className="text-[16px] leading-none font-black" aria-hidden="true">
                      +
                    </span>
                  </button>

                  <button
                    type="button"
                    tabIndex={isEditorialActive ? 0 : -1}
                    onClick={onBrowseAll}
                    className="inline-flex h-[42px] sm:h-[46px] items-center justify-center gap-2 rounded-xl border border-[#F3D393]/55 bg-black/25 hover:bg-black/40 backdrop-blur-sm px-5 sm:px-6 text-[14px] sm:text-[15px] font-bold text-[#FFF9EE] transition-colors cursor-pointer"
                  >
                    <span>{browseLabel}</span>
                    <DirArrow size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Edge Stepper Arrows (Desktop/Tablet) */}
          <button
            type="button"
            onClick={() => handleStep('prev')}
            aria-label={isEn ? 'Previous banner' : 'البانر السابق'}
            className={`hidden md:inline-flex items-center justify-center w-9 h-9 rounded-full absolute top-1/2 -translate-y-1/2 start-3 lg:start-5 z-20 transition-all cursor-pointer border ${
              isEditorialActive
                ? 'bg-black/45 hover:bg-black/65 border-[#DFC082]/35 text-[#F7F4EE]'
                : 'bg-white/80 hover:bg-white dark:bg-[#241A11]/80 dark:hover:bg-[#2E2216] border-[#C79A54]/35 text-[#3D2E20] dark:text-[#F5EFE4]'
            } shadow-sm backdrop-blur-xs`}
          >
            {dir === 'rtl' ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>

          <button
            type="button"
            onClick={() => handleStep('next')}
            aria-label={isEn ? 'Next banner' : 'البانر التالي'}
            className={`hidden md:inline-flex items-center justify-center w-9 h-9 rounded-full absolute top-1/2 -translate-y-1/2 end-3 lg:end-5 z-20 transition-all cursor-pointer border ${
              isEditorialActive
                ? 'bg-black/45 hover:bg-black/65 border-[#DFC082]/35 text-[#F7F4EE]'
                : 'bg-white/80 hover:bg-white dark:bg-[#241A11]/80 dark:hover:bg-[#2E2216] border-[#C79A54]/35 text-[#3D2E20] dark:text-[#F5EFE4]'
            } shadow-sm backdrop-blur-xs`}
          >
            {dir === 'rtl' ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>

          {/* Bottom Slide Switcher Pills with Gold Autoplay Progress */}
          <div
            role="tablist"
            aria-label={isEn ? 'Hero banners' : 'شرائح البانر الرئيسي'}
            className="absolute bottom-3 inset-x-0 z-20 flex items-center justify-center gap-2 px-4"
          >
            {slides.map((slide, index) => {
              const selected = index === safeSlide;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={
                    isEn
                      ? `Show banner ${index + 1}`
                      : `عرض البانر ${index + 1}`
                  }
                  onClick={() => goToSlide(index)}
                  className={`relative h-2 overflow-hidden rounded-full transition-all duration-300 cursor-pointer ${
                    selected
                      ? 'w-10 bg-[#C79A54]/30 ring-1 ring-[#C79A54]/60'
                      : isEditorialActive
                      ? 'w-4 bg-white/35 hover:bg-white/60'
                      : 'w-4 bg-[#8E734B]/35 hover:bg-[#8E734B]/60 dark:bg-[#C79A54]/35'
                  }`}
                >
                  {selected && (
                    <span
                      key={`progress-${safeSlide}-${isPaused ? 'p' : 'r'}`}
                      className={`absolute inset-0 rounded-full bg-[#C79A54] ${
                        isPaused ? 'w-full' : 'hero-progress-bar'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
