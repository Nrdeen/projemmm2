import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Plus,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { Breed, Category, Listing, Region, SellerProfile } from '../types/marketplace';
import { trBreedName, trRegionName } from '../lib/bilingual';
import { formatPriceSar } from '../lib/format';
import { useI18n } from '../lib/i18n';
import {
  listingMatchesSearchQuery,
  sortListingsDeterministic,
  type DirectoryFilters,
} from '../lib/listing-search';
import {
  DEFAULT_OCCASION_SLUG,
  OCCASION_BY_SLUG,
  OCCASION_DEFINITIONS,
  scoreListingForOccasion,
  type OccasionSlug,
} from '../lib/occasions';
import type { PageView } from '../lib/router';
import { DynamicHeroBanner } from './DynamicHeroBanner';
import { ListingCard } from './ListingCard';
import { isSellerVerified } from './VerifiedSellerBadge';

interface OccasionsViewProps {
  occasionSlug?: OccasionSlug | null;
  onChangeOccasion: (slug: OccasionSlug) => void;
  listings: Listing[];
  categories: Category[];
  breeds: Breed[];
  regions: Region[];
  sellers: SellerProfile[];
  favoriteIds: string[];
  likedListingIds: string[];
  currentUserId?: string | null;
  onSelectListing: (listing: Listing) => void;
  onSelectSeller?: (sellerId: string) => void;
  onToggleFavorite: (listingId: string) => void;
  onToggleLike?: (listingId: string) => void;
  onNavigate: (page: PageView, opts?: { listingFilters?: Partial<DirectoryFilters> }) => void;
}

type OccasionSortOption = 'recommended' | 'price_asc' | 'price_desc' | 'newest';
type PriceBandFilter = 'all' | 'under_1500' | '1500_2200' | 'over_2200';

export function OccasionsView({
  occasionSlug,
  onChangeOccasion,
  listings,
  categories,
  breeds,
  regions,
  sellers,
  favoriteIds,
  likedListingIds,
  currentUserId = null,
  onSelectListing,
  onSelectSeller,
  onToggleFavorite,
  onToggleLike,
  onNavigate,
}: OccasionsViewProps) {
  const { lang, isEn, dir } = useI18n();
  const activeSlug = occasionSlug || DEFAULT_OCCASION_SLUG;
  const active = OCCASION_BY_SLUG[activeSlug] || OCCASION_BY_SLUG[DEFAULT_OCCASION_SLUG];
  const DirArrow = isEn ? ArrowRight : ArrowLeft;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBreedId, setSelectedBreedId] = useState<string>('all');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('all');
  const [priceBand, setPriceBand] = useState<PriceBandFilter>('all');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);
  const [vaccinatedOnly, setVaccinatedOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<OccasionSortOption>('recommended');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const resetLocalFilters = () => {
    setSearchQuery('');
    setSelectedBreedId('all');
    setSelectedRegionId('all');
    setPriceBand('all');
    setVerifiedOnly(false);
    setVaccinatedOnly(false);
    setSortBy('recommended');
  };

  const handleSwitchOccasion = (nextSlug: OccasionSlug) => {
    resetLocalFilters();
    setOpenFaqIndex(0);
    onChangeOccasion(nextSlug);
  };

  const publishedListings = useMemo(
    () => listings.filter((item) => item.status === 'Published'),
    [listings]
  );

  // Base occasion-matched list (relevant livestock ready for this occasion)
  const occasionPool = useMemo(() => {
    const scored = publishedListings
      .map((item) => ({
        listing: item,
        score: scoreListingForOccasion(item, active.slug, breeds, sellers),
      }))
      // Exclude non-slaughter pedigree-only entries from feast/aqiqa/ramadan unless fallback needed
      .filter(({ listing }) => {
        if (active.slug === 'aqiqa' || active.slug === 'ramadan-eid' || active.slug === 'hospitality') {
          return listing.subCategoryId !== 'sub_show';
        }
        return true;
      });

    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.listing);
  }, [publishedListings, active.slug, breeds, sellers]);

  const filteredListings = useMemo(() => {
    const lookupContext = { breeds, categories, regions, sellers };
    const matched = occasionPool.filter((listing) => {
      if (selectedBreedId !== 'all' && listing.breedId !== selectedBreedId) return false;
      if (selectedRegionId !== 'all' && listing.regionId !== selectedRegionId) return false;
      if (priceBand === 'under_1500' && listing.priceAmount >= 1500) return false;
      if (priceBand === '1500_2200' && (listing.priceAmount < 1500 || listing.priceAmount > 2200)) {
        return false;
      }
      if (priceBand === 'over_2200' && listing.priceAmount <= 2200) return false;
      if (vaccinatedOnly && !listing.vaccinated) return false;
      if (verifiedOnly) {
        const seller = sellers.find((s) => s.userId === listing.sellerId);
        if (!isSellerVerified(seller)) return false;
      }
      if (searchQuery.trim() && !listingMatchesSearchQuery(listing, searchQuery, lookupContext)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'recommended') {
      return matched;
    }
    return sortListingsDeterministic(matched, sortBy);
  }, [
    occasionPool,
    breeds,
    categories,
    regions,
    sellers,
    selectedBreedId,
    selectedRegionId,
    priceBand,
    vaccinatedOnly,
    verifiedOnly,
    searchQuery,
    sortBy,
  ]);

  const hasActiveLocalFilters =
    Boolean(searchQuery.trim()) ||
    selectedBreedId !== 'all' ||
    selectedRegionId !== 'all' ||
    priceBand !== 'all' ||
    verifiedOnly ||
    vaccinatedOnly ||
    sortBy !== 'recommended';

  const heroStats = useMemo(() => {
    const base = filteredListings.length > 0 ? filteredListings : occasionPool;
    const minPrice =
      base.length > 0 ? Math.min(...base.map((l) => l.priceAmount)) : 1350;
    const verifiedCount = base.filter((l) =>
      isSellerVerified(sellers.find((s) => s.userId === l.sellerId))
    ).length;

    return [
      {
        label: isEn ? 'matching listings' : 'إعلان مناسب حالياً',
        value: `${filteredListings.length}`,
        accent: true,
      },
      {
        label: isEn ? 'starting from' : 'تبدأ الأسعار من',
        value: formatPriceSar(minPrice, lang),
      },
      {
        label: isEn ? 'verified ranches' : 'من مربين موثقين',
        value: `${verifiedCount}`,
      },
      {
        label: isEn ? 'target age' : 'العمر الموصى به',
        value: isEn ? active.defaultAgeLabelEn : active.defaultAgeLabelAr,
      },
    ];
  }, [filteredListings, occasionPool, sellers, isEn, lang, active]);

  return (
    <section dir={dir} className="bg-[var(--color-canvas)] transition-colors">
      <DynamicHeroBanner
        pageKey="occasions"
        breadcrumbs={[
          { label: isEn ? 'Home' : 'الرئيسية', onClick: () => onNavigate('home') },
          { label: isEn ? 'Listings' : 'الإعلانات', onClick: () => onNavigate('listings') },
          { label: isEn ? 'Occasions' : 'المناسبات' },
          { label: isEn ? active.navLabelEn : active.navLabelAr },
        ]}
        contextLabel={isEn ? active.seasonTagEn : active.seasonTagAr}
        eyebrow={isEn ? active.eyebrowEn : active.eyebrowAr}
        title={isEn ? active.titleEn : active.titleAr}
        titleAccent={isEn ? active.titleAccentEn : active.titleAccentAr}
        description={isEn ? active.subtitleEn : active.subtitleAr}
        stats={heroStats}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('feast')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--color-green)] hover:bg-[var(--color-green-hover)] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shrink-0 cursor-pointer shadow-xs transition-colors"
            >
              <Calculator size={15} aria-hidden="true" />
              <span>{isEn ? 'Feast Headcount Calculator' : 'احسب عدد الذبائح لضيوفك'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('add')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--color-surface)] hover:bg-[var(--color-surface-warm)] border border-[var(--color-border)] hover:border-[var(--color-border)] text-[var(--color-ink)] text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer shadow-xs transition-colors"
            >
              <Plus size={15} className="text-[var(--color-green-ink)]" aria-hidden="true" />
              <span>{isEn ? 'List Livestock for This Occasion' : 'أضف إعلان للمناسبة'}</span>
            </button>
          </>
        }
        interactiveDock={
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-bold text-[var(--color-muted)]">
                {isEn ? 'Select Occasion & Season Submenu:' : 'أقسام المناسبات والمواسم الفرعية:'}
              </span>
              <span className="text-[11px] font-semibold text-[var(--color-green-ink)] dark:text-[#C79A54]">
                {isEn ? 'Direct breeder listings · SAR' : 'إعلانات مباشرة من المربين · ريال سعودي'}
              </span>
            </div>

            <div
              role="tablist"
              aria-label={isEn ? 'Occasion subcategories' : 'القوائم الفرعية للمناسبات'}
              className="flex flex-wrap items-center gap-2"
            >
              {OCCASION_DEFINITIONS.map((item) => {
                const selected = item.slug === active.slug;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleSwitchOccasion(item.slug)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--color-green)] text-white border-[var(--color-green)] shadow-xs'
                        : 'bg-[var(--color-canvas)] text-[var(--color-ink)] border-[var(--color-border)] hover:border-[var(--color-border)]'
                    }`}
                  >
                    {isEn ? item.navLabelEn : item.navLabelAr}
                  </button>
                );
              })}
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10 space-y-9">
        {/* 1. Sharia & Market Readiness Strip (matches nasl.ma/events/sbou specification strip) */}
        <div
          aria-label={isEn ? 'Occasion specifications' : 'ضوابط ومواصفات المناسبة'}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          {active.specs.map((spec) => (
            <div
              key={spec.labelAr}
              className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] px-4 py-3.5"
            >
              <p className="text-[11.5px] font-semibold text-[var(--color-muted)]">
                {isEn ? spec.labelEn : spec.labelAr}
              </p>
              <p className="mt-1 font-display text-sm sm:text-[15px] font-extrabold text-[var(--color-ink)] tabular-nums">
                {isEn ? spec.valueEn : spec.valueAr}
              </p>
            </div>
          ))}
        </div>

        {/* 2. Live Marketplace Listings Directory for Selected Occasion */}
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--color-ink)]">
                {isEn
                  ? `Available Livestock — ${active.navLabelEn}`
                  : `الإعلانات المتاحة — ${active.navLabelAr}`}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[var(--color-muted)]">
                {isEn
                  ? 'Listings are ordered by suitability for this occasion; filter by breed, region, or price below.'
                  : 'يتم ترتيب الإعلانات تلقائياً حسب ملاءمتها للمناسبة، ويمكنك الفرز حسب السلالة أو المنطقة أو السعر.'}
              </p>
            </div>

            <div className="text-xs font-bold text-[var(--color-muted)] tabular-nums shrink-0">
              {isEn
                ? `${filteredListings.length} listings shown`
                : `عرض ${filteredListings.length} إعلان مطابق`}
            </div>
          </div>

          {/* Interactive Filter Toolbar */}
          <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 space-y-3.5 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search inside occasion listings */}
              <div className="md:col-span-4 relative">
                <Search
                  size={15}
                  className={`absolute top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none ${
                    isEn ? 'left-3.5' : 'right-3.5'
                  }`}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search by breed, city, or title...'
                      : 'ابحث بالسلالة أو المدينة أو وصف العرض...'
                  }
                  aria-label={isEn ? 'Search occasion listings' : 'البحث في إعلانات المناسبة'}
                  className={`w-full min-h-[42px] rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-green)] ${
                    isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                  }`}
                />
              </div>

              {/* Breed selector */}
              <div className="md:col-span-3">
                <select
                  value={selectedBreedId}
                  onChange={(e) => setSelectedBreedId(e.target.value)}
                  aria-label={isEn ? 'Filter by breed' : 'تصفية حسب السلالة'}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs sm:text-sm font-semibold text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-green)] cursor-pointer"
                >
                  <option value="all">{isEn ? 'All Breeds' : 'جميع السلالات'}</option>
                  {breeds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {trBreedName(b.name, lang)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Region selector */}
              <div className="md:col-span-3">
                <select
                  value={selectedRegionId}
                  onChange={(e) => setSelectedRegionId(e.target.value)}
                  aria-label={isEn ? 'Filter by region' : 'تصفية حسب المنطقة'}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs sm:text-sm font-semibold text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-green)] cursor-pointer"
                >
                  <option value="all">{isEn ? 'All Saudi Regions' : 'جميع مناطق المملكة'}</option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {trRegionName(r.name, lang)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort selector */}
              <div className="md:col-span-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as OccasionSortOption)}
                  aria-label={isEn ? 'Sort listings' : 'ترتيب الإعلانات'}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs sm:text-sm font-semibold text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-green)] cursor-pointer"
                >
                  <option value="recommended">
                    {isEn ? 'Best Match' : 'الأنسب للمناسبة'}
                  </option>
                  <option value="price_asc">
                    {isEn ? 'Price: Low to High' : 'الأقل سعراً'}
                  </option>
                  <option value="price_desc">
                    {isEn ? 'Price: High to Low' : 'الأعلى سعراً'}
                  </option>
                  <option value="newest">{isEn ? 'Newest First' : 'الأحدث نشراً'}</option>
                </select>
              </div>
            </div>

            {/* Quick Price Bands & Attribute Toggles */}
            <div className="pt-2 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--color-muted)] me-1">
                  <SlidersHorizontal size={12} aria-hidden="true" />
                  <span>{isEn ? 'Price:' : 'السعر:'}</span>
                </span>
                {(
                  [
                    { id: 'all', ar: 'الكل', en: 'All' },
                    { id: 'under_1500', ar: 'أقل من 1,500 ر.س', en: 'Under 1,500 SAR' },
                    { id: '1500_2200', ar: '1,500 – 2,200 ر.س', en: '1,500 – 2,200 SAR' },
                    { id: 'over_2200', ar: 'أكثر من 2,200 ر.س', en: 'Above 2,200 SAR' },
                  ] as const
                ).map((band) => (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => setPriceBand(band.id)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11.5px] font-bold transition-colors cursor-pointer ${
                      priceBand === band.id
                        ? 'bg-[var(--color-green)] text-white'
                        : 'bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-ink)] hover:border-[var(--color-border)]'
                    }`}
                  >
                    {isEn ? band.en : band.ar}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVerifiedOnly((v) => !v)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11.5px] font-bold transition-colors cursor-pointer ${
                    verifiedOnly
                      ? 'bg-[var(--color-green-ink)] text-white border-[var(--color-green-ink)]'
                      : 'bg-[var(--color-canvas)] border-[var(--color-border)] text-[var(--color-ink)] hover:border-[var(--color-border)]'
                  }`}
                >
                  {isEn ? 'Verified Breeders Only' : 'مربون موثقون فقط'}
                </button>
                <button
                  type="button"
                  onClick={() => setVaccinatedOnly((v) => !v)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11.5px] font-bold transition-colors cursor-pointer ${
                    vaccinatedOnly
                      ? 'bg-[var(--color-green-ink)] text-white border-[var(--color-green-ink)]'
                      : 'bg-[var(--color-canvas)] border-[var(--color-border)] text-[var(--color-ink)] hover:border-[var(--color-border)]'
                  }`}
                >
                  {isEn ? 'Vaccinated Only' : 'محصّن بيطرياً فقط'}
                </button>
                {hasActiveLocalFilters && (
                  <button
                    type="button"
                    onClick={resetLocalFilters}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg text-[11.5px] font-bold text-[var(--color-green-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    <span>{isEn ? 'Reset' : 'إعادة ضبط'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Listings Grid or Empty State */}
          {filteredListings.length === 0 ? (
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-8 sm:p-10 text-center space-y-4">
              <p className="font-display text-lg font-extrabold text-[var(--color-ink)]">
                {isEn
                  ? 'No listings matched the selected filters'
                  : 'لا توجد إعلانات مطابقة للخيارات المحددة حالياً'}
              </p>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto">
                {isEn
                  ? 'Try clearing one of the breed, region, or price filters or view the complete marketplace directory.'
                  : 'جرّب تخفيف فلتر السلالة أو المنطقة أو السعر، أو استعرض جميع الإعلانات المتاحة في السوق.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={resetLocalFilters}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--color-green)] hover:bg-[var(--color-green-hover)] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {isEn ? 'Reset Filters' : 'عرض جميع إعلانات المناسبة'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('listings')}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-[var(--color-border)] text-xs sm:text-sm font-bold text-[var(--color-ink)] cursor-pointer"
                >
                  {isEn ? 'Browse Full Directory' : 'تصفح كامل السوق'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
              {filteredListings.map((listing) => (
                <ListingCard
                  key={listing.id}
                  variant="showcase"
                  currentUserId={currentUserId}
                  listing={listing}
                  category={categories.find((c) => c.id === listing.categoryId)}
                  breed={breeds.find((b) => b.id === listing.breedId)}
                  subCategory={categories.find((c) => c.id === listing.subCategoryId)}
                  region={regions.find((r) => r.id === listing.regionId)}
                  seller={sellers.find((s) => s.userId === listing.sellerId)}
                  isFavorite={favoriteIds.includes(listing.id)}
                  isLiked={likedListingIds.includes(listing.id)}
                  onSelect={onSelectListing}
                  onSelectSeller={onSelectSeller}
                  onToggleFavorite={onToggleFavorite}
                  onToggleLike={onToggleLike}
                />
              ))}
            </div>
          )}

          {/* View All in Marketplace Footer Strip */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate('listings', { listingFilters: active.directoryFilterPatch })
              }
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[var(--color-surface)] hover:bg-[var(--color-surface-warm)] border border-[var(--color-border)] hover:border-[var(--color-border)] text-xs sm:text-sm font-extrabold text-[var(--color-ink)] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {isEn
                  ? 'Open Advanced Marketplace Filters'
                  : 'استعراض المزيد في دليل الإعلانات المتقدم'}
              </span>
              <DirArrow size={15} aria-hidden="true" />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('weights')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border)] text-xs font-bold text-[var(--color-ink)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Scale size={14} className="text-[var(--color-green-ink)]" aria-hidden="true" />
                <span>{isEn ? 'Smart Weight Calculator' : 'حاسبة الوزن الذكية'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('breeds')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border)] text-xs font-bold text-[var(--color-ink)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{isEn ? 'Seasonal Price Index' : 'مؤشر الأسعار الموسمي'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3. Lower Editorial Section: Sharia Checklist + Occasion FAQs (nasl.ma/events/sbou lower section) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-4 border-t border-[var(--color-border)]">
          {/* Buying & Sharia Inspection Checklist */}
          <div className="lg:col-span-5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-green-ink)] dark:text-[#C79A54]">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>{isEn ? 'Buyer Verification Guide' : 'دليل المعاينة قبل الاتفاق'}</span>
            </div>
            <h3 className="font-display text-lg font-extrabold text-[var(--color-ink)]">
              {isEn ? active.checklistTitleEn : active.checklistTitleAr}
            </h3>
            <ul className="space-y-3 text-xs sm:text-sm text-[var(--color-ink)] leading-relaxed">
              {(isEn ? active.checklistEn : active.checklistAr).map((tip) => (
                <li key={tip} className="flex items-start gap-2.5">
                  <CheckCircle2
                    size={16}
                    className="text-[var(--color-green-ink)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Interactive FAQ Accordion */}
          <div className="lg:col-span-7 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-extrabold text-[var(--color-ink)]">
                {isEn
                  ? `Frequently Asked Questions — ${active.navLabelEn}`
                  : `الأسئلة الشائعة حول ${active.navLabelAr}`}
              </h3>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                {isEn
                  ? 'Clear answers on Sharia criteria, weight expectations, and breeder ordering.'
                  : 'إجابات عملية حول الضوابط الشرعية والأوزان وآلية الطلب المباشر من المربين.'}
              </p>
            </div>

            <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
              {active.faqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={faq.questionAr} className="py-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex((prev) => (prev === idx ? null : idx))}
                      className="w-full flex items-center justify-between gap-3 text-start text-xs sm:text-sm font-extrabold text-[var(--color-ink)] hover:text-[var(--color-green-ink)] py-1 cursor-pointer"
                    >
                      <span>{isEn ? faq.questionEn : faq.questionAr}</span>
                      <ChevronDown
                        size={16}
                        className={`shrink-0 text-[var(--color-muted)] transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-[var(--color-green-ink)]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                        {isEn ? faq.answerEn : faq.answerAr}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
