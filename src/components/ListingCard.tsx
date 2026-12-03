import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Gavel,
  Heart,
  MapPin,
  Phone,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsUp,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import type { Breed, Category, Listing, Region, SellerProfile } from '../types/marketplace';
import { formatPriceSar, formatRelativeArabicTime } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { trBreedName, trCategoryName, trCityName, trRegionName } from '../lib/bilingual';
import {
  buildSellerContactLinks,
  resolveListingStatusBadge,
  type ListingStatusBadgeKind,
} from '../lib/marketplace-helpers';
import { SafeImage } from './SafeImage';
import { isSellerVerified, VerifiedSellerBadge } from './VerifiedSellerBadge';

interface ListingCardProps {
  listing: Listing;
  category?: Category;
  breed?: Breed;
  subCategory?: Category;
  region?: Region;
  seller?: SellerProfile;
  isFavorite: boolean;
  isLiked?: boolean;
  currentUserId?: string | null;
  variant?: 'default' | 'showcase';
  onSelect: (listing: Listing) => void;
  onSelectSeller?: (sellerId: string) => void;
  onToggleFavorite: (listingId: string) => void;
  onToggleLike?: (listingId: string) => void;
}

const STATUS_BADGE_STYLES: Record<ListingStatusBadgeKind, string> = {
  sold: 'bg-[#3D2E20]/92 text-white border-white/20',
  featured: 'bg-[#3D2E20] text-[#FFFFFF] border-[#E7E2DB]/75',
  new: 'bg-[#3D2E20]/92 text-white border-[#E7E2DB]/40',
  pending: 'bg-[#3D2E20] text-[#FFFFFF] border-[#E7E2DB]/60',
  rejected: 'bg-red-800/95 text-white border-red-200/30',
  draft: 'bg-[#2C2015]/92 text-white border-white/15',
  expired: 'bg-[#2C2015]/92 text-white border-white/15',
};

function StatusBadgeIcon({ kind }: { kind: ListingStatusBadgeKind }) {
  switch (kind) {
    case 'sold':
      return <CheckCircle2 size={12} aria-hidden="true" />;
    case 'featured':
      return <Star size={12} className="fill-current" aria-hidden="true" />;
    case 'new':
      return <Sparkles size={12} className="text-[#E4D1AB]" aria-hidden="true" />;
    case 'rejected':
      return <XCircle size={12} aria-hidden="true" />;
    default:
      return <Clock size={12} aria-hidden="true" />;
  }
}

export function ListingCard({
  listing,
  category,
  breed,
  subCategory,
  region,
  seller,
  isFavorite,
  isLiked = false,
  currentUserId = null,
  variant = 'default',
  onSelect,
  onSelectSeller,
  onToggleFavorite,
  onToggleLike,
}: ListingCardProps) {
  const { lang, isEn } = useI18n();
  const coverImage = listing.images[0]?.url || breed?.imageUrl;
  const likesCount = listing.likesCount ?? 0;
  const viewsCount = listing.viewsCount ?? 0;
  const canLike = listing.status === 'Published' && Boolean(onToggleLike);
  const isOpenBid = Boolean(listing.allowPriceOffers || listing.isNegotiable);
  const highestBid =
    typeof listing.highestBid === 'number' && listing.highestBid > 0 ? listing.highestBid : 0;
  const bidsCount =
    typeof listing.bidsCount === 'number' && listing.bidsCount > 0 ? listing.bidsCount : 0;
  const displayHeadPrice = highestBid > 0 ? highestBid : listing.priceAmount;
  const totalHerdValue =
    listing.quantity > 1 ? displayHeadPrice * listing.quantity : null;
  const isSold = listing.status === 'Sold';

  const locationText = [trRegionName(region?.name, lang), trCityName(listing.city, lang)]
    .filter(Boolean)
    .join(' — ');

  const statusBadge = resolveListingStatusBadge(listing, { lang });

  if (variant === 'showcase') {
    const isFeaturedShowcase = listing.isFeatured && !isSold;
    const isNewShowcase = statusBadge?.kind === 'new';
    const categoryLabel = category
      ? trCategoryName(category.name, lang)
      : isEn
      ? 'Livestock'
      : 'مواشي';
    const breedLabel = breed
      ? trBreedName(breed.name, lang)
      : isEn
      ? 'Saudi Sheep'
      : 'أغنام سعودية';
    const regionLabel = trRegionName(region?.name, lang);
    const cityLabel = trCityName(listing.city, lang);
    const compactLocation = [regionLabel, cityLabel].filter(Boolean).join(' / ');
    const sellerName = seller?.displayName || (isEn ? 'Seller' : 'مربٍّ');
    const sellerInitials = sellerName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
    const sellerVerified = seller ? isSellerVerified(seller) : false;
    const contactLinks = buildSellerContactLinks({
      isSignedIn: Boolean(currentUserId),
      isOwner: Boolean(currentUserId && currentUserId === listing.sellerId),
      seller,
      listingTitle: listing.title,
      lang,
    });
    const DirArrow = isEn ? ArrowRight : ArrowLeft;

    return (
      <>
        {/* Mobile Compact Horizontal Card */}
        <div className="sm:hidden">
          <article
            className={`relative overflow-hidden rounded-xl border bg-white dark:bg-[var(--color-surface)] shadow-[0_10px_24px_-18px_rgba(61,46,32,0.28)] transition-colors hover:border-[#C79A54] ${
              isFeaturedShowcase
                ? 'border-[var(--color-border)] shadow-[0_6px_18px_-12px_rgba(61,46,32,0.28)]'
                : 'border-[var(--color-border)]'
            } ${isSold ? 'opacity-90' : ''}`}
          >
            <div className="flex min-h-[120px]">
              <div className="relative w-[34%] max-w-[120px] shrink-0 bg-[var(--color-cream)]/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => onSelect(listing)}
                  aria-label={
                    isEn ? `View details for ${listing.title}` : `عرض تفاصيل ${listing.title}`
                  }
                  className="w-full h-full block cursor-pointer"
                >
                  <SafeImage
                    src={coverImage}
                    alt={listing.title}
                    width={320}
                    height={240}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full object-cover ${isSold ? 'grayscale-[30%]' : ''}`}
                  />
                </button>
                {(isFeaturedShowcase || isSold || isOpenBid) && (
                  <span
                    className={`pointer-events-none absolute top-1.5 start-1.5 max-w-[calc(100%-0.75rem)] truncate rounded px-1.5 py-0.5 text-[9px] font-bold inline-flex items-center gap-0.5 ${
                      isSold
                        ? 'bg-[#3D2E20]/90 text-white'
                        : isFeaturedShowcase
                        ? 'bg-[var(--color-gold)] text-[#1A140D]'
                        : 'bg-[#1A140D]/85 text-[#E4D1AB] border border-[#C79A54]/45'
                    }`}
                  >
                    {isSold
                      ? isEn
                        ? 'Sold'
                        : 'مباع'
                      : isFeaturedShowcase
                      ? isEn
                        ? 'Featured'
                        : 'مميز'
                      : bidsCount > 0
                      ? isEn
                        ? `${bidsCount} bids`
                        : `${bidsCount} سومة`
                      : isEn
                      ? 'Open Bid'
                      : 'على السوم'}
                  </span>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col px-2.5 py-2">
                <div className="flex min-w-0 items-start justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelect(listing)}
                    className="line-clamp-2 min-w-0 text-start text-[12px] font-bold leading-[1.35] text-[var(--color-ink)] hover:text-[var(--color-green-ink)] cursor-pointer"
                  >
                    {listing.title}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(listing.id);
                    }}
                    aria-label={
                      isFavorite
                        ? isEn
                          ? 'Remove from favorites'
                          : 'إزالة من المفضلة'
                        : isEn
                        ? 'Add to favorites'
                        : 'إضافة إلى المفضلة'
                    }
                    aria-pressed={isFavorite}
                    className={`relative z-20 -mt-0.5 -me-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      isFavorite
                        ? 'bg-red-50 dark:bg-red-950/50 text-red-500'
                        : 'bg-[var(--color-cream)]/80 text-[var(--color-muted)] hover:text-red-500'
                    }`}
                  >
                    <Heart size={15} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>

                <span className="mt-0.5 truncate text-[10px] text-[var(--color-muted)] tabular-nums">
                  {categoryLabel} · {breedLabel}
                  {listing.weightKg > 0
                    ? ` · ${listing.weightKg} ${isEn ? 'kg' : 'كجم'}`
                    : ` · ${listing.ageMonths} ${isEn ? 'mo' : 'أشهر'}`}
                </span>

                <div className="mt-auto min-w-0 space-y-0.5 pt-1.5">
                  <div className="flex items-center justify-between gap-1.5 text-[10px] text-[var(--color-muted)]">
                    <span className="flex min-w-0 items-center gap-1">
                      <MapPin size={11} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">{compactLocation || locationText}</span>
                    </span>
                    <span
                      data-testid="listing-views-count"
                      title={isEn ? `${viewsCount} views` : `${viewsCount} مشاهدة`}
                      className="inline-flex items-center gap-0.5 shrink-0 font-semibold text-[var(--color-ink)] tabular-nums"
                    >
                      <Eye size={10} className="text-[var(--color-green-ink)] shrink-0" aria-hidden="true" />
                      <span>{viewsCount.toLocaleString('en-US')}</span>
                    </span>
                  </div>
                  {isOpenBid && (
                    <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-[#8C6635] dark:text-[#C79A54]">
                      <Gavel size={9.5} aria-hidden="true" />
                      <span>
                        {highestBid > 0
                          ? isEn
                            ? `Top bid · ${bidsCount}`
                            : `أعلى سوم · ${bidsCount} سومة`
                          : isEn
                          ? 'Open Bid'
                          : 'على السوم'}
                      </span>
                    </span>
                  )}
                  <strong className="block whitespace-nowrap text-[14px] font-black leading-5 text-[var(--color-ink)] tabular-nums">
                    {formatPriceSar(displayHeadPrice, lang)}
                  </strong>
                </div>
              </div>
            </div>
          </article>
        </div>

        {/* Desktop & Tablet Showcase Card (Compact 16:10, crisp marketplace proportions) */}
        <article
          className={`hidden sm:flex flex-col h-full bg-white dark:bg-[var(--color-surface)] rounded-xl overflow-hidden transition-all duration-200 group min-w-0 shadow-[0_8px_20px_-16px_rgba(61,46,32,0.24)] hover:border-[#C79A54] ${
            isFeaturedShowcase
              ? 'border-[1.5px] border-[var(--color-border)] shadow-[0_8px_22px_-14px_rgba(61,46,32,0.24)]'
              : 'border border-[var(--color-border)] hover:shadow-[0_10px_24px_-14px_rgba(61,46,32,0.16)] hover:-translate-y-[2px]'
          } ${isSold ? 'opacity-90' : ''}`}
        >
          {/* Compact 16:10 Media Container */}
          <div className="relative aspect-[16/10] bg-[var(--color-cream)]/65 overflow-hidden shrink-0 border-b border-[var(--color-border)]/70">
            <button
              type="button"
              onClick={() => onSelect(listing)}
              aria-label={
                isEn ? `View details for ${listing.title}` : `عرض تفاصيل ${listing.title}`
              }
              className="w-full h-full block text-start cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-gold)]"
            >
              <SafeImage
                src={coverImage}
                alt={listing.title}
                width={640}
                height={400}
                loading="lazy"
                decoding="async"
                className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                  isSold ? 'grayscale-[30%]' : ''
                }`}
              />
            </button>

            {/* Single Clean Top-Start Status Tag */}
            {statusBadge ? (
              <span
                data-status-badge={statusBadge.kind}
                className={`pointer-events-none absolute top-2 start-2 px-2 py-0.5 rounded-md border backdrop-blur-xs text-[10px] font-extrabold inline-flex items-center gap-1 shadow-xs whitespace-nowrap ${STATUS_BADGE_STYLES[statusBadge.kind]}`}
              >
                <StatusBadgeIcon kind={statusBadge.kind} />
                <span>{statusBadge.label}</span>
              </span>
            ) : (
              <span
                data-status-badge="category"
                className="pointer-events-none absolute top-2 start-2 px-2 py-0.5 rounded-md bg-[var(--color-green)]/90 text-white text-[10px] font-bold shadow-xs whitespace-nowrap"
              >
                {categoryLabel}
              </span>
            )}

            {/* Top-End Compact Circular Favorite Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(listing.id);
              }}
              aria-label={
                isFavorite
                  ? isEn
                    ? 'Remove from favorites'
                    : 'إزالة من المفضلة'
                  : isEn
                  ? 'Add to favorites'
                  : 'إضافة إلى المفضلة'
              }
              title={
                isFavorite
                  ? isEn
                    ? 'Remove from favorites'
                    : 'إزالة من المفضلة'
                  : isEn
                  ? 'Save to favorites'
                  : 'حفظ في المفضلة'
              }
              aria-pressed={isFavorite}
              className="absolute end-2 top-2 z-20 w-8 h-8 rounded-full bg-white/95 dark:bg-[#241A11]/92 shadow-sm flex items-center justify-center transition-transform hover:scale-105 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-gold)]"
            >
              <Heart
                size={15}
                className={`transition-all duration-200 ${
                  isFavorite
                    ? 'fill-red-500 text-red-500 scale-110'
                    : 'text-[#6B6B6B] dark:text-[#C79A54] hover:text-red-500'
                }`}
                aria-hidden="true"
              />
            </button>

            {listing.video?.url && (
              <span className="pointer-events-none absolute bottom-2 start-2 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-xs text-white text-[9.5px] font-semibold inline-flex items-center gap-1">
                <Play
                  size={9}
                  className="fill-[var(--color-gold)] text-[var(--color-gold)]"
                  aria-hidden="true"
                />
                <span>{isEn ? 'Video' : 'فيديو'}</span>
              </span>
            )}
            {isOpenBid && !isSold && (
              <span className="pointer-events-none absolute bottom-2 end-2 px-2 py-0.5 rounded-md bg-[#1A140D]/82 backdrop-blur-xs text-[#E4D1AB] border border-[#C79A54]/45 text-[10px] font-extrabold inline-flex items-center gap-1 shadow-xs tabular-nums">
                <Gavel size={10} className="text-[#C79A54]" aria-hidden="true" />
                <span>
                  {bidsCount > 0
                    ? isEn
                      ? `Open Bid · ${bidsCount}`
                      : `على السوم · ${bidsCount} سومة`
                    : isEn
                    ? 'Open Bid'
                    : 'على السوم'}
                </span>
              </span>
            )}
          </div>

          {/* Compact Card Body */}
          <div className="flex flex-col flex-1 min-w-0 p-2.5 sm:p-3">
            {/* Single-line Taxonomy & Specs */}
            <div className="flex items-center gap-1 text-[10.5px] text-[var(--color-muted)] mb-1 truncate">
              <span className="font-semibold text-[var(--color-ink)] shrink-0">{categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-[var(--color-green-ink)] truncate">
                {subCategory ? trCategoryName(subCategory.name, lang) : breedLabel}
              </span>
              {listing.weightKg > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums shrink-0">
                    {listing.weightKg} {isEn ? 'kg' : 'كجم'}
                  </span>
                </>
              )}
              {listing.vaccinated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-green-ink)] shrink-0">
                    <ShieldCheck size={11} aria-hidden="true" />
                    <span>{isEn ? 'Vac.' : 'محصّن'}</span>
                  </span>
                </>
              )}
            </div>

            {/* Listing Title */}
            <h3 className="mb-1.5 min-h-[2.25rem]">
              <button
                type="button"
                onClick={() => onSelect(listing)}
                className="text-start font-display text-[13px] sm:text-[13.5px] font-extrabold text-[var(--color-ink)] hover:text-[var(--color-green-ink)] leading-[1.35] line-clamp-2 cursor-pointer w-full focus-visible:outline-2 focus-visible:outline-[var(--color-gold)] rounded-sm"
              >
                {listing.title}
              </button>
            </h3>

            {/* Price + Sowm Indicator + Head Count */}
            <div className="mb-2">
              {isOpenBid ? (
                <div className="flex items-center gap-1 text-[10px] font-bold text-[#8C6635] dark:text-[#C79A54] mb-0.5">
                  <Gavel size={10} aria-hidden="true" />
                  <span>
                    {highestBid > 0
                      ? isEn
                        ? `Top Bid (${bidsCount})`
                        : `أعلى سوم (على السوم · ${bidsCount} سومة)`
                      : isEn
                      ? 'Open Bid · Guide Price'
                      : 'على السوم · يبدأ من'}
                  </span>
                </div>
              ) : (
                <div className="text-[10px] font-semibold text-[var(--color-muted)] mb-0.5">
                  {isEn ? 'Fixed Price' : 'بالحد (سعر محدد)'}
                </div>
              )}
              <div className="flex items-baseline flex-wrap gap-1">
                <span className="font-display text-[16px] sm:text-[17px] font-black text-[var(--color-green-ink)] tabular-nums leading-tight">
                  {formatPriceSar(displayHeadPrice, lang)}
                </span>
                <span className="text-[10.5px] font-semibold text-[var(--color-muted)]">
                  {isEn ? '/ head' : '/ للرأس'}
                </span>
                {listing.quantity > 1 && (
                  <span className="text-[10.5px] text-[var(--color-muted)] font-semibold tabular-nums">
                    · {listing.quantity} {isEn ? 'head' : 'رأس'}
                  </span>
                )}
              </div>
            </div>

            {/* Clean Compact Footer */}
            <div className="mt-auto pt-2 border-t border-[var(--color-border)]/75 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--color-muted)]">
                <span className="flex items-center gap-1 truncate min-w-0">
                  <MapPin size={10.5} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{compactLocation || locationText}</span>
                </span>
                <span
                  data-testid="listing-views-count"
                  title={isEn ? `${viewsCount} views` : `${viewsCount} مشاهدة`}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--color-muted)] tabular-nums shrink-0"
                >
                  <Eye size={11} className="text-[var(--color-green-ink)] shrink-0" aria-hidden="true" />
                  <span>{viewsCount.toLocaleString('en-US')}</span>
                  {isNewShowcase && (
                    <span className="text-[var(--color-gold-hover)] dark:text-[var(--color-gold)] font-bold">
                      · {isEn ? 'New' : 'جديد'}
                    </span>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <div
                    aria-hidden="true"
                    className="w-5 h-5 rounded-full bg-[var(--color-gold-soft)] flex items-center justify-center text-[8.5px] font-extrabold text-[var(--color-green-ink)] shrink-0"
                  >
                    {sellerInitials || 'U'}
                  </div>
                  <span className="min-w-0 flex-1">
                    {onSelectSeller && seller ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSeller(seller.userId);
                        }}
                        title={sellerName}
                        className="block truncate text-[11px] font-bold text-[var(--color-ink)] hover:text-[var(--color-green-ink)] hover:underline cursor-pointer max-w-full"
                      >
                        {sellerName}
                      </button>
                    ) : (
                      <span
                        title={sellerName}
                        className="block truncate text-[11px] font-bold text-[var(--color-ink)]"
                      >
                        {sellerName}
                      </span>
                    )}
                  </span>

                  {sellerVerified && (
                    <span
                      title={isEn ? 'Verified Breeder' : 'مربٍّ موثق'}
                      className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[var(--color-gold-soft)] text-[var(--color-green-ink)]"
                    >
                      <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      <span className="sr-only">
                        {isEn ? 'Verified Breeder' : 'مربٍّ موثق'}
                      </span>
                    </span>
                  )}
                </div>

                <div className="relative z-20 flex items-center gap-1 shrink-0">
                  {contactLinks.whatsappHref && (
                    <a
                      href={contactLinks.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={isEn ? 'Message seller on WhatsApp' : 'مراسلة البائع عبر واتساب'}
                      className="w-6 h-6 rounded-md bg-[var(--color-cream)] flex items-center justify-center hover:bg-[var(--color-cream-hover)] transition-colors"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="w-[13px] h-[13px] fill-[#15803D] dark:fill-[#4ADE80]"
                      >
                        <path d="M16.6 14c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.3-.6.8-.8 1-.1.2-.3.2-.6.1-.3-.1-1.1-.4-2.1-1.2-.8-.7-1.3-1.5-1.5-1.8-.2-.3 0-.4.1-.6.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.6-1.5-.8-2-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.1 3c.2.2 2 3.1 4.9 4.3.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2.1-1.5.3-.8.3-1.5.2-1.7-.1-.1-.3-.2-.6-.3zM12 20.3c-1.4 0-2.8-.4-4-1.1l-.3-.2-3 1 1-2.9-.2-.3c-.8-1.2-1.2-2.7-1.2-4.2 0-4.3 3.5-7.8 7.8-7.8s7.8 3.5 7.8 7.8-3.5 7.8-7.8 7.8zM12 2C6.5 2 2 6.5 2 12c0 1.7.4 3.4 1.3 4.9L2 22l5.2-1.3C8.6 21.6 10.3 22 12 22c5.5 0 10-4.5 10-10S17.5 2 12 2z" />
                      </svg>
                    </a>
                  )}
                  {contactLinks.telHref && (
                    <a
                      href={contactLinks.telHref}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={isEn ? 'Call seller' : 'الاتصال بالبائع'}
                      className="w-6 h-6 rounded-md bg-[var(--color-cream)] flex items-center justify-center hover:bg-[var(--color-cream-hover)] transition-colors text-[var(--color-muted)]"
                    >
                      <Phone size={11} aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelect(listing)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--color-green-ink)] hover:underline cursor-pointer ps-0.5"
                  >
                    <span>
                      {isOpenBid
                        ? isEn
                          ? 'Bid & Details'
                          : 'سُم وتفاصيل'
                        : isEn
                        ? 'Details'
                        : 'التفاصيل'}
                    </span>
                    <DirArrow size={11} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </article>
      </>
    );
  }

  return (
    <article
      className={`group h-full bg-[var(--color-surface)] rounded-xl border overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C79A54] hover:shadow-[0_10px_24px_-14px_rgba(61,46,32,0.18)] flex flex-col min-w-0 ${
        statusBadge?.kind === 'featured'
          ? 'border-[var(--color-border)]/55'
          : 'border-[var(--color-border)]'
      } ${isSold ? 'opacity-90' : ''}`}
    >
      {/* Compact 16:10 Image Container */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--color-cream)] border-b border-[var(--color-border)]/70">
        <button
          type="button"
          onClick={() => onSelect(listing)}
          className="w-full h-full block text-start cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-gold)]"
          aria-label={
            isEn ? `View details for ${listing.title}` : `عرض تفاصيل ${listing.title}`
          }
        >
          <SafeImage
            src={coverImage}
            alt={listing.title}
            width={640}
            height={400}
            loading="lazy"
            decoding="async"
            className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
              isSold ? 'grayscale-[30%]' : ''
            }`}
          />
        </button>

        {/* Top-Start Visual Status Badge */}
        {statusBadge && (
          <div className="pointer-events-none absolute top-2 start-2">
            <span
              data-status-badge={statusBadge.kind}
              className={`px-2 py-0.5 rounded-md border backdrop-blur-xs text-[10px] font-extrabold tracking-tight inline-flex items-center gap-1 shadow-sm whitespace-nowrap ${STATUS_BADGE_STYLES[statusBadge.kind]}`}
            >
              <StatusBadgeIcon kind={statusBadge.kind} />
              <span>{statusBadge.label}</span>
            </span>
          </div>
        )}

        {/* Compact Circular Favorite Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(listing.id);
          }}
          aria-label={
            isFavorite
              ? isEn
                ? 'Remove from favorites'
                : 'إزالة من المفضلة'
              : isEn
              ? 'Add to favorites'
              : 'إضافة إلى المفضلة'
          }
          title={
            isFavorite
              ? isEn
                ? 'Remove from favorites'
                : 'إزالة من المفضلة'
              : isEn
              ? 'Save to favorites'
              : 'حفظ في المفضلة'
          }
          aria-pressed={isFavorite}
          className={`absolute top-2 end-2 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-xs focus-visible:outline-2 focus-visible:outline-[var(--color-gold)] ${
            isFavorite
              ? 'bg-[var(--color-green)] text-[var(--color-gold)]'
              : 'bg-[var(--color-surface)]/92 text-[var(--color-ink)] hover:bg-[var(--color-surface)]'
          }`}
        >
          <Heart size={15} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>

        {/* Bottom Media Metadata */}
        {listing.video?.url && (
          <span className="pointer-events-none absolute bottom-2 start-2 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-xs text-white text-[9.5px] font-semibold inline-flex items-center gap-1">
            <Play
              size={9}
              className="fill-[var(--color-gold)] text-[var(--color-gold)]"
              aria-hidden="true"
            />
            <span>{isEn ? 'Video' : 'فيديو'}</span>
          </span>
        )}
        {listing.images.length > 1 && (
          <span className="pointer-events-none absolute bottom-2 end-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9.5px] font-semibold tabular-nums">
            {isEn ? `${listing.images.length} photos` : `${listing.images.length} صور`}
          </span>
        )}
      </div>

      {/* Compact Card Body */}
      <div className="p-2.5 sm:p-3 flex flex-col flex-1 justify-between gap-2 min-w-0">
        <div className="min-w-0 space-y-1">
          {/* Single-line Category / Breed / Specs */}
          <div className="flex items-center gap-1 text-[10.5px] text-[var(--color-muted)] truncate">
            {category && (
              <>
                <span className="font-medium text-[var(--color-ink)] shrink-0">
                  {trCategoryName(category.name, lang)}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-bold text-[var(--color-green-ink)] truncate">
              {breed ? trBreedName(breed.name, lang) : isEn ? 'Sheep' : 'أغنام'}
            </span>
            {subCategory && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--color-ink)] font-medium truncate">
                  {trCategoryName(subCategory.name, lang)}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums shrink-0">
              {isEn ? `${listing.weightKg} kg` : `${listing.weightKg} كجم`}
            </span>
            {listing.vaccinated && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 text-[var(--color-green-ink)] font-semibold shrink-0">
                  <ShieldCheck size={11} aria-hidden="true" />
                  <span>{isEn ? 'Vac.' : 'محصّن'}</span>
                </span>
              </>
            )}
          </div>

          {/* Listing Title */}
          <h3 className="font-display text-[13px] sm:text-[13.5px] font-bold text-[var(--color-ink)] leading-[1.35] line-clamp-2 min-h-[2.25rem]">
            <button
              type="button"
              onClick={() => onSelect(listing)}
              className="text-start hover:text-[var(--color-green-ink)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-gold)] rounded-sm"
            >
              {listing.title}
            </button>
          </h3>

          {/* Seller Row */}
          {seller && (
            <div className="flex items-center gap-1 text-[11px] min-w-0">
              <UserIcon
                size={12}
                className="text-[var(--color-muted)] shrink-0"
                aria-hidden="true"
              />
              {onSelectSeller ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSeller(seller.userId);
                  }}
                  title={seller.displayName}
                  className="font-semibold text-[var(--color-ink)] hover:text-[var(--color-green-ink)] hover:underline transition-colors cursor-pointer truncate min-w-0"
                >
                  {seller.displayName}
                </button>
              ) : (
                <span title={seller.displayName} className="font-semibold text-[var(--color-ink)] truncate min-w-0">
                  {seller.displayName}
                </span>
              )}
              {isSellerVerified(seller) && <VerifiedSellerBadge variant="inline" />}
            </div>
          )}
        </div>

        {/* Pricing, Location & Compact Actions Footer */}
        <div className="pt-2 border-t border-[var(--color-border)]/80 space-y-1.5 min-w-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0">
              {isOpenBid && (
                <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#8C6635] dark:text-[#C79A54] mb-0.5">
                  <Gavel size={10} aria-hidden="true" />
                  <span>
                    {highestBid > 0
                      ? isEn
                        ? `Top Bid · ${bidsCount}`
                        : `أعلى سوم · ${bidsCount} سومة`
                      : isEn
                      ? 'Open Bid'
                      : 'على السوم'}
                  </span>
                </div>
              )}
              <p className="font-display text-[16px] sm:text-[17px] font-black text-[var(--color-green-ink)] tabular-nums leading-tight">
                {formatPriceSar(displayHeadPrice, lang)}
                <span className="text-[10.5px] font-semibold text-[var(--color-muted)] ms-1">
                  {isEn ? '/ head' : '/ للرأس'}
                </span>
              </p>
              <p className="text-[10.5px] text-[var(--color-muted)] mt-0.5 tabular-nums truncate">
                <span className="font-semibold text-[var(--color-ink)]">
                  {isEn ? `${listing.quantity} head` : `${listing.quantity} رأس`}
                </span>
                {totalHerdValue !== null && (
                  <span className="listing-herd-total ms-1">
                    · {formatPriceSar(totalHerdValue, lang)}
                  </span>
                )}
              </p>
            </div>

            <div className="text-end text-[10.5px] text-[var(--color-muted)] shrink-0 max-w-[48%]">
              <p className="font-medium text-[var(--color-ink)] inline-flex items-center gap-0.5 justify-end max-w-full">
                <MapPin size={10.5} className="text-[var(--color-muted)] shrink-0" aria-hidden="true" />
                <span className="truncate">{trCityName(listing.city, lang) || locationText}</span>
              </p>
              <p className="mt-0.5 tabular-nums flex items-center justify-end gap-1 whitespace-nowrap">
                <span>{formatRelativeArabicTime(listing.publishedAt, undefined, lang)}</span>
                <span aria-hidden="true">·</span>
                <span
                  data-testid="listing-views-count"
                  title={isEn ? `${viewsCount} views` : `${viewsCount} مشاهدة`}
                  className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-ink)]"
                >
                  <Eye size={10.5} className="text-[var(--color-green-ink)] shrink-0" aria-hidden="true" />
                  <span>{viewsCount.toLocaleString('en-US')}</span>
                </span>
              </p>
            </div>
          </div>

          <div className="pt-1.5 border-t border-[var(--color-border)]/60 flex items-center justify-between gap-2">
            {canLike ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLike?.(listing.id);
                }}
                aria-pressed={isLiked}
                aria-label={
                  isLiked
                    ? isEn
                      ? `Unlike listing (${likesCount})`
                      : `إلغاء الإعجاب بالإعلان (${likesCount})`
                    : isEn
                    ? `Like listing (${likesCount})`
                    : `الإعجاب بالإعلان (${likesCount})`
                }
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-all duration-150 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--color-gold)] ${
                  isLiked
                    ? 'bg-[var(--color-cream)] border-[var(--color-green-ink)] text-[var(--color-green-ink)]'
                    : 'bg-transparent border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-cream)]/60'
                }`}
              >
                <ThumbsUp
                  size={12.5}
                  aria-hidden="true"
                  className={isLiked ? 'fill-[var(--color-gold)] text-[var(--color-green-ink)]' : ''}
                />
                <span>{isLiked ? (isEn ? 'Liked' : 'أعجبني') : isEn ? 'Like' : 'إعجاب'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-bold">{likesCount}</span>
              </button>
            ) : (
              <span className="h-8 inline-flex items-center gap-1 text-[11px] text-[var(--color-muted)] tabular-nums">
                <ThumbsUp size={12} aria-hidden="true" />
                <span>{isEn ? `${likesCount} likes` : `${likesCount} إعجاب`}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => onSelect(listing)}
              className="h-8 px-2.5 rounded-lg text-[11px] font-bold text-[var(--color-green-ink)] hover:bg-[var(--color-cream)] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--color-gold)]"
            >
              {isOpenBid
                ? isEn
                  ? 'Bid & Details'
                  : 'سُم وتفاصيل'
                : isEn
                ? 'Details'
                : 'التفاصيل'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
