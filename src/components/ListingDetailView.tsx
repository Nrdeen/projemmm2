import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Crown,
  Eye,
  Flag,
  Gavel,
  Heart,
  Image as ImageIcon,
  Info,
  Loader2,
  LogIn,
  MapPin,
  Maximize2,
  MessageSquare,
  Navigation,
  Pencil,
  Phone,
  Play,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import type {
  CommissionEligibility,
  CommissionSettings,
} from '../lib/commission';
import type {
  Breed,
  Category,
  Listing,
  PublicListingBid,
  Region,
  SellerProfile,
  User,
} from '../types/marketplace';
import { formatPriceSar, formatRelativeArabicTime, formatStatusLabel } from '../lib/format';
import {
  buildListingSharePayload,
  canUseNativeShare,
  copyTextWithFallback,
  triggerNativeShareWithFallback,
} from '../lib/share';
import { SafeImage } from './SafeImage';
import { Modal } from './Modal';
import { MarkSoldModal } from './MarkSoldModal';
import { ImageLightbox } from './ImageLightbox';
import { ListingCard } from './ListingCard';
import { ListingCommentsSection } from './ListingCommentsSection';
import { isSellerVerified, VerifiedSellerBadge } from './VerifiedSellerBadge';
import { buildSellerContactLinks, resolveListingStatusBadge } from '../lib/marketplace-helpers';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { AuthMode } from '../lib/router';

interface ListingDetailViewProps {
  listing: Listing;
  /** null for visitors who are not signed in. */
  currentUser: User | null;
  category?: Category;
  subCategory?: Category;
  breed?: Breed;
  region?: Region;
  seller?: SellerProfile;
  isFavorite: boolean;
  isLiked?: boolean;
  favoriteIds?: string[];
  likedListingIds?: string[];
  onBack: () => void;
  onGoHome?: () => void;
  onToggleFavorite: (listingId: string) => void;
  onToggleLike?: (listingId: string) => void;
  onStartConversation: (listingId: string, initialMessage: string) => Promise<void>;
  onReportListing: (listingId: string, reason: string, details: string) => Promise<void>;
  onOpenSellerProfile: (sellerId: string) => void;
  onNotify?: (message: string) => void;
  comparableListings: Listing[];
  allCategories: Category[];
  allBreeds: Breed[];
  allRegions: Region[];
  allSellers: SellerProfile[];
  onSelectListing: (listing: Listing) => void;
  onEditListing?: (listing: Listing) => void;
  onMarkSold?: (listingId: string) => Promise<void>;
  commissionSettings?: CommissionSettings | null;
  commissionEligibility?: CommissionEligibility | null;
  onRefreshData?: () => Promise<void>;
  commentRefreshSignal?: number;
  offerRefreshSignal?: number;
  targetCommentId?: string | null;
  onRequireAuth?: (mode?: AuthMode) => void;
  onOfferSummaryChange?: (
    listingId: string,
    summary: { highestBid: number | null; bidsCount: number; acceptedBidId: string | null }
  ) => void;
}

function normalizeBidDigits(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[^\d]/g, '');
}

export function ListingDetailView({
  listing,
  currentUser,
  category,
  subCategory,
  breed,
  region,
  seller,
  isFavorite,
  isLiked = false,
  favoriteIds = [],
  likedListingIds = [],
  onBack,
  onGoHome: _onGoHome,
  onToggleFavorite,
  onToggleLike,
  onStartConversation,
  onReportListing,
  onOpenSellerProfile,
  onNotify,
  comparableListings,
  allCategories,
  allBreeds,
  allRegions,
  allSellers,
  onSelectListing,
  onEditListing,
  onMarkSold: _onMarkSold,
  commissionSettings = null,
  commissionEligibility = null,
  onRefreshData,
  commentRefreshSignal = 0,
  offerRefreshSignal = 0,
  targetCommentId = null,
  onRequireAuth,
  onOfferSummaryChange,
}: ListingDetailViewProps) {
  const { lang, isEn } = useI18n();
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const zoomBtnRef = useRef<HTMLButtonElement | null>(null);

  // Direct inquiry state
  const [messageOpen, setMessageOpen] = useState(false);
  const [messageText, setMessageText] = useState(
    isEn
      ? `Peace be upon you, I am inquiring about listing: ${listing.title}`
      : `السلام عليكم، أستفسر عن إعلان: ${listing.title}`
  );
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgSuccess, setMsgSuccess] = useState(false);
  const [msgError, setMsgError] = useState('');

  // Report Modal State
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('بيانات غير مطابقة');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState('');

  // Seller Contact Reveal State
  const [showPhone, setShowPhone] = useState(false);
  const [revealedContact, setRevealedContact] = useState<{
    phone?: string;
    whatsapp?: string;
  } | null>(null);
  const [revealingContact, setRevealingContact] = useState(false);
  const [contactError, setContactError] = useState('');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [markingSold, setMarkingSold] = useState(false);
  const [markSoldOpen, setMarkSoldOpen] = useState(false);
  const [requestingFeature, setRequestingFeature] = useState(false);

  // Sowm (Open Bidding) State
  const [offers, setOffers] = useState<PublicListingBid[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [highestBid, setHighestBid] = useState<number | null>(listing.highestBid ?? null);
  const [bidsCount, setBidsCount] = useState<number>(listing.bidsCount ?? 0);
  const [acceptedBidId, setAcceptedBidId] = useState<string | null>(
    listing.acceptedBidId ?? null
  );
  const [showAllBids, setShowAllBids] = useState(false);
  const [bidAmountInput, setBidAmountInput] = useState('');
  const [bidQuantity, setBidQuantity] = useState(1);
  const [bidNote, setBidNote] = useState('');
  const [showBidExtras, setShowBidExtras] = useState(false);
  const [submittingBid, setSubmittingBid] = useState(false);
  const [bidError, setBidError] = useState('');
  const [respondingOfferId, setRespondingOfferId] = useState<string | null>(null);
  const bidInputRef = useRef<HTMLInputElement | null>(null);
  const onOfferSummaryChangeRef = useRef(onOfferSummaryChange);
  onOfferSummaryChangeRef.current = onOfferSummaryChange;

  // Share Listing State
  const [copiedLink, setCopiedLink] = useState(false);
  const [manualShareUrlVisible, setManualShareUrlVisible] = useState(false);
  const [localToast, setLocalToast] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const copyPhoneTimerRef = useRef<number | null>(null);
  const localToastTimerRef = useRef<number | null>(null);

  const directMsgRef = useRef<HTMLTextAreaElement | null>(null);
  const actionPanelRef = useRef<HTMLDivElement | null>(null);
  const galleryTouchRef = useRef<{ x: number; y: number } | null>(null);
  const activeListingIdRef = useRef(listing.id);
  activeListingIdRef.current = listing.id;
  const reportCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (copyPhoneTimerRef.current !== null) window.clearTimeout(copyPhoneTimerRef.current);
      if (localToastTimerRef.current !== null) window.clearTimeout(localToastTimerRef.current);
      if (reportCloseTimerRef.current !== null) window.clearTimeout(reportCloseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (reportCloseTimerRef.current !== null) {
      window.clearTimeout(reportCloseTimerRef.current);
      reportCloseTimerRef.current = null;
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (copyPhoneTimerRef.current !== null) {
      window.clearTimeout(copyPhoneTimerRef.current);
      copyPhoneTimerRef.current = null;
    }
    if (localToastTimerRef.current !== null) {
      window.clearTimeout(localToastTimerRef.current);
      localToastTimerRef.current = null;
    }
    setActiveMediaIdx(0);
    setLightboxOpen(false);
    setManualShareUrlVisible(false);
    setCopiedLink(false);
    setCopiedPhone(false);
    setLocalToast(null);
    setShowPhone(false);
    setRevealedContact(null);
    setRevealingContact(false);
    setContactError('');
    setMessageOpen(false);
    setMessageText(
      isEn
        ? `Peace be upon you, I am inquiring about listing: ${listing.title}`
        : `السلام عليكم، أستفسر عن إعلان: ${listing.title}`
    );
    setSendingMsg(false);
    setMsgSuccess(false);
    setMsgError('');
    setShowReportModal(false);
    setReportReason('بيانات غير مطابقة');
    setReportDetails('');
    setReportSent(false);
    setReportError('');
    setMarkingSold(false);
    setMarkSoldOpen(false);
    setRequestingFeature(false);
    setOffers([]);
    setOffersLoading(false);
    setHighestBid(listing.highestBid ?? null);
    setBidsCount(listing.bidsCount ?? 0);
    setAcceptedBidId(listing.acceptedBidId ?? null);
    setShowAllBids(false);
    setBidAmountInput('');
    setBidQuantity(1);
    setBidNote('');
    setShowBidExtras(false);
    setSubmittingBid(false);
    setBidError('');
    setRespondingOfferId(null);
  }, [listing.id, listing.title, isEn]);

  const isOpenBid = Boolean(listing.allowPriceOffers || listing.isNegotiable);

  useEffect(() => {
    setHighestBid(listing.highestBid ?? null);
    setBidsCount(listing.bidsCount ?? 0);
    setAcceptedBidId(listing.acceptedBidId ?? null);
  }, [listing.id, listing.highestBid, listing.bidsCount, listing.acceptedBidId]);

  useEffect(() => {
    if (!isOpenBid) return;
    let cancelled = false;
    const targetListingId = listing.id;
    setOffersLoading(true);
    api
      .getListingOffers(targetListingId)
      .then((res) => {
        if (cancelled || activeListingIdRef.current !== targetListingId) return;
        setOffers(res.offers || []);
        setHighestBid(res.highestBid ?? null);
        setBidsCount(res.bidsCount ?? 0);
        setAcceptedBidId(res.acceptedBidId ?? null);
        onOfferSummaryChangeRef.current?.(targetListingId, {
          highestBid: res.highestBid ?? null,
          bidsCount: res.bidsCount ?? 0,
          acceptedBidId: res.acceptedBidId ?? null,
        });
      })
      .catch(() => {
        // Keep initial listing summary cleanly when transient fetch fails
      })
      .finally(() => {
        if (!cancelled && activeListingIdRef.current === targetListingId) {
          setOffersLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [listing.id, isOpenBid, offerRefreshSignal, currentUser?.id]);

  const images = useMemo(
    () =>
      listing.images.length > 0
        ? [...listing.images].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        : [{ id: 'default', url: breed?.imageUrl || '', position: 1 }],
    [listing.images, breed?.imageUrl]
  );

  const galleryItems = useMemo(() => {
    const items: Array<
      | { id: string; kind: 'image'; url: string }
      | { id: string; kind: 'video'; url: string; mimeType?: string }
    > = images.map((img) => ({ id: img.id, kind: 'image', url: img.url }));
    if (listing.video?.url) {
      items.push({
        id: listing.video.id || 'listing-video',
        kind: 'video',
        url: listing.video.url,
        mimeType: listing.video.mimeType,
      });
    }
    return items;
  }, [images, listing.video]);

  const safeMediaIdx = activeMediaIdx < galleryItems.length ? activeMediaIdx : 0;
  const activeMedia = galleryItems[safeMediaIdx] || galleryItems[0];
  const activeImageIndex = useMemo(() => {
    if (activeMedia?.kind !== 'image') return 0;
    const found = images.findIndex((img) => img.url === activeMedia.url);
    return found >= 0 ? found : 0;
  }, [activeMedia, images]);

  const isOwner = !!currentUser && currentUser.id === listing.sellerId;
  const activeBidAmount = highestBid && highestBid > 0 ? highestBid : listing.priceAmount;
  const displayHeadPrice = isOpenBid ? activeBidAmount : listing.priceAmount;
  const totalHerdValue =
    listing.quantity > 1 ? displayHeadPrice * listing.quantity : null;
  const isPublished = listing.status === 'Published';
  const statusBadge = resolveListingStatusBadge(listing, { lang });
  const isNewListing = statusBadge?.kind === 'new';

  const activeOffers = useMemo(
    () => offers.filter((offer) => offer.status !== 'rejected'),
    [offers]
  );
  const myRejectedOffers = useMemo(
    () => offers.filter((offer) => offer.status === 'rejected' && offer.isMine),
    [offers]
  );
  const displayedOffers = useMemo(
    () => (showAllBids ? activeOffers : activeOffers.slice(0, 3)),
    [activeOffers, showAllBids]
  );
  const acceptedBid = useMemo(
    () =>
      activeOffers.find(
        (offer) => offer.id === acceptedBidId || offer.status === 'accepted'
      ) || null,
    [activeOffers, acceptedBidId]
  );
  const quickBidSteps = useMemo(() => {
    const base = highestBid && highestBid > 0 ? highestBid : listing.priceAmount;
    if (base < 2000) return [50, 100, 250];
    if (base < 10000) return [100, 250, 500];
    return [500, 1000, 2500];
  }, [highestBid, listing.priceAmount]);

  const handleSubmitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth?.('login');
      return;
    }
    const normalized = normalizeBidDigits(bidAmountInput);
    const parsedPrice = Number(normalized);
    if (!normalized || !Number.isFinite(parsedPrice) || parsedPrice < 100 || parsedPrice > 50_000_000) {
      setBidError('أدخل مبلغ سومة صحيح لا يقل عن ١٠٠ ر.س');
      return;
    }
    if (highestBid && highestBid > 0 && parsedPrice <= highestBid) {
      setBidError(`يجب أن تكون سومتك أعلى من السوم الحالي (${formatPriceSar(highestBid)})`);
      return;
    }
    const clampedQty = Math.min(Math.max(1, Math.round(bidQuantity || 1)), Math.max(1, listing.quantity));
    const targetListingId = listing.id;
    setSubmittingBid(true);
    setBidError('');
    try {
      const res = await api.createOffer(targetListingId, {
        offeredPrice: Math.round(parsedPrice),
        quantity: clampedQty,
        note: bidNote.trim() || undefined,
      });
      if (activeListingIdRef.current !== targetListingId) return;
      setHighestBid(res.summary.highestBid ?? null);
      setBidsCount(res.summary.bidsCount ?? 0);
      setAcceptedBidId(res.summary.acceptedBidId ?? null);
      onOfferSummaryChangeRef.current?.(targetListingId, res.summary);
      setBidAmountInput('');
      setBidNote('');
      setShowBidExtras(false);
      const refreshed = await api.getListingOffers(targetListingId);
      if (activeListingIdRef.current === targetListingId) {
        setOffers(refreshed.offers || []);
      }
      showToastNotification('تم تسجيل سومتك بنجاح وإشعار المربي');
    } catch (err: unknown) {
      if (activeListingIdRef.current !== targetListingId) return;
      setBidError(
        err instanceof Error ? err.message : 'تعذر تقديم السومة حالياً، حاول مرة أخرى'
      );
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setSubmittingBid(false);
      }
    }
  };

  const handleRespondOffer = async (offerId: string, status: 'accepted' | 'rejected') => {
    const targetListingId = listing.id;
    setRespondingOfferId(offerId);
    setBidError('');
    try {
      const res = await api.respondToOffer(offerId, status);
      if (activeListingIdRef.current !== targetListingId) return;
      setHighestBid(res.summary.highestBid ?? null);
      setBidsCount(res.summary.bidsCount ?? 0);
      setAcceptedBidId(res.summary.acceptedBidId ?? null);
      onOfferSummaryChangeRef.current?.(targetListingId, res.summary);
      const refreshed = await api.getListingOffers(targetListingId);
      if (activeListingIdRef.current === targetListingId) {
        setOffers(refreshed.offers || []);
      }
      showToastNotification(
        status === 'accepted' ? 'تم قبول السومة وإشعار المزايد' : 'تم الاعتذار عن السومة'
      );
    } catch (err: unknown) {
      if (activeListingIdRef.current !== targetListingId) return;
      showToastNotification(
        err instanceof Error ? err.message : 'تعذر تحديث حالة السومة'
      );
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setRespondingOfferId(null);
      }
    }
  };

  const relatedListings = useMemo(() => {
    const candidates = comparableListings.filter(
      (item) => item.id !== listing.id && item.status === 'Published'
    );
    if (candidates.length === 0) return [];
    const scored = candidates.map((item) => {
      let score = 0;
      if (item.breedId === listing.breedId) score += 4;
      if (item.categoryId === listing.categoryId) score += 2;
      if (item.regionId === listing.regionId) score += 1;
      return { item, score };
    });
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const bDate = b.item.publishedAt || b.item.createdAt || '';
      const aDate = a.item.publishedAt || a.item.createdAt || '';
      return bDate.localeCompare(aDate);
    });
    return scored.slice(0, 3).map((entry) => entry.item);
  }, [comparableListings, listing.id, listing.breedId, listing.categoryId, listing.regionId]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    const targetListingId = listing.id;
    setSendingMsg(true);
    setMsgError('');
    setMsgSuccess(false);
    try {
      await onStartConversation(targetListingId, messageText.trim());
      if (activeListingIdRef.current !== targetListingId) return;
      setMsgSuccess(true);
    } catch (err: unknown) {
      if (activeListingIdRef.current !== targetListingId) return;
      setMsgError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Unable to send message, please try again'
            : 'تعذر إرسال رسالتك، حاول مرة أخرى'
      );
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setSendingMsg(false);
      }
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError('');
    const targetListingId = listing.id;
    try {
      await onReportListing(targetListingId, reportReason, reportDetails);
    } catch (err: unknown) {
      if (activeListingIdRef.current !== targetListingId) return;
      setReportError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Unable to submit report, please try again'
            : 'تعذر إرسال البلاغ، حاول مرة أخرى'
      );
      return;
    }
    if (activeListingIdRef.current !== targetListingId) return;
    setReportSent(true);
    if (reportCloseTimerRef.current !== null) {
      window.clearTimeout(reportCloseTimerRef.current);
    }
    reportCloseTimerRef.current = window.setTimeout(() => {
      reportCloseTimerRef.current = null;
      if (activeListingIdRef.current !== targetListingId) return;
      setShowReportModal(false);
      setReportSent(false);
      setReportDetails('');
    }, 1200);
  };

  const sharePayload = useMemo(
    () =>
      buildListingSharePayload({
        listing,
        breedName: breed?.name,
        regionName: region?.name,
      }),
    [listing, breed?.name, region?.name]
  );
  const supportsNativeShare = canUseNativeShare();
  const likesCount = listing.likesCount ?? 0;
  const viewsCount = listing.viewsCount ?? 0;
  const likesEnabled = listing.status === 'Published';

  const contactLinks = useMemo(
    () =>
      buildSellerContactLinks({
        isSignedIn: Boolean(currentUser),
        isOwner,
        seller: revealedContact,
        listingTitle: listing.title,
      }),
    [currentUser, isOwner, revealedContact, listing.title]
  );

  const handleRevealContact = async () => {
    if (!currentUser) {
      onRequireAuth?.('login');
      return;
    }
    if (isOwner || revealingContact) return;
    if (listing.status !== 'Published') {
      setContactError('بيانات الاتصال المباشر متاحة فقط للإعلانات المنشورة');
      return;
    }
    const targetListingId = listing.id;
    setRevealingContact(true);
    setContactError('');
    try {
      const res = await api.revealListingContact(targetListingId);
      if (activeListingIdRef.current !== targetListingId) return;
      const nextContact = {
        phone: res.phone || undefined,
        whatsapp: res.whatsapp || undefined,
      };
      if (!nextContact.phone && !nextContact.whatsapp) {
        setContactError('لا تتوفر أرقام اتصال مباشر لهذا المربي، يمكنك المراسلة عبر المنصة أدناه.');
      } else {
        setRevealedContact(nextContact);
        setShowPhone(true);
      }
    } catch (err: unknown) {
      if (activeListingIdRef.current !== targetListingId) return;
      setContactError(
        err instanceof Error ? err.message : 'تعذر إظهار بيانات التواصل حالياً، حاول مرة أخرى'
      );
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setRevealingContact(false);
      }
    }
  };

  const handleCopyPhone = async () => {
    const rawPhone = contactLinks.phoneDisplay || revealedContact?.phone;
    if (!rawPhone) return;
    const copied = await copyTextWithFallback(rawPhone);
    if (copied) {
      setCopiedPhone(true);
      if (copyPhoneTimerRef.current !== null) window.clearTimeout(copyPhoneTimerRef.current);
      copyPhoneTimerRef.current = window.setTimeout(() => {
        setCopiedPhone(false);
        copyPhoneTimerRef.current = null;
      }, 2200);
      showToastNotification('تم نسخ رقم الجوال');
    }
  };

  const handleConfirmMarkSold = async () => {
    if (markingSold) return;
    setMarkSoldOpen(true);
  };

  const handleRequestFeatured = async () => {
    if (requestingFeature) return;
    setRequestingFeature(true);
    try {
      await api.requestListingFeatured(listing.id);
      await onRefreshData?.();
      onNotify?.('تم تسجيل طلب تمييز الإعلان؛ يمكنك تأكيد الحوالة من سجل العمولة في لوحة حسابي');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر تسجيل طلب التمييز');
    } finally {
      setRequestingFeature(false);
    }
  };

  const showToastNotification = (message: string) => {
    if (onNotify) {
      onNotify(message);
      return;
    }
    setLocalToast(message);
    if (localToastTimerRef.current !== null) {
      window.clearTimeout(localToastTimerRef.current);
    }
    localToastTimerRef.current = window.setTimeout(() => {
      setLocalToast(null);
      localToastTimerRef.current = null;
    }, 3200);
  };

  const handleCopyShareLink = async () => {
    const copied = await copyTextWithFallback(sharePayload.url);
    if (copied) {
      setCopiedLink(true);
      setManualShareUrlVisible(false);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
        copyTimerRef.current = null;
      }, 2500);
      showToastNotification('تم نسخ رابط الإعلان إلى الحافظة');
    } else {
      setManualShareUrlVisible(true);
      showToastNotification('تعذر النسخ التلقائي، يمكنك نسخ الرابط الظاهر يدوياً');
    }
  };

  const handleNativeShare = async () => {
    await triggerNativeShareWithFallback({
      title: sharePayload.title,
      text: sharePayload.summary,
      url: sharePayload.url,
      onFallbackCopy: handleCopyShareLink,
    });
  };

  const focusDirectMessageForm = () => {
    setMessageOpen(true);
    window.setTimeout(() => {
      directMsgRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      directMsgRef.current?.focus();
    }, 120);
  };

  const sellerInitials = (seller?.displayName || 'م')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();

  const locationSummary = [region?.name, listing.city].filter(Boolean).join('، ');
  const mapsSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    [listing.city, region?.name, 'السعودية'].filter(Boolean).join(', ')
  )}`;

  const specCards: Array<{
    label: string;
    value: string;
    highlight?: boolean;
  }> = [
    {
      label: isEn ? 'Category' : 'الفصيلة / النوع',
      value: category?.name || 'أغنام',
    },
    {
      label: isEn ? 'Breed' : 'السلالة',
      value: `${breed?.name || 'غير محدد'}${subCategory ? ` · ${subCategory.name}` : ''}`,
    },
    {
      label: isEn ? 'Age' : 'العمر',
      value: isEn ? `${listing.ageMonths} mo` : `${listing.ageMonths} أشهر`,
    },
    {
      label: isEn ? 'Gender' : 'الجنس',
      value: listing.sex || 'غير محدد',
    },
    {
      label: isEn ? 'Weight' : 'الوزن',
      value: listing.weightKg > 0 ? `${listing.weightKg} كجم` : 'حسب المعاينة',
    },
    {
      label: isEn ? 'Quantity' : 'العدد المتاح',
      value: `${listing.quantity} رأس`,
    },
    {
      label: isEn ? 'Vaccination' : 'التحصين البيطري',
      value: listing.vaccinated ? 'محصّن (دموي ومعوي)' : 'حسب المعاينة',
      highlight: listing.vaccinated,
    },
    {
      label: isEn ? 'City' : 'المدينة',
      value: region?.name ? `${region.name} — ${listing.city}` : listing.city || 'السعودية',
    },
  ];

  const DirBackArrow = isEn ? ArrowLeft : ArrowRight;

  return (
    <section className="listing-detail min-h-screen bg-white dark:bg-[var(--color-canvas)] text-[var(--color-ink)] transition-colors overflow-x-clip">
      <div
        className={`mx-auto max-w-[1260px] px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 ${
          !isOwner && isPublished ? 'pb-28 lg:pb-16' : 'pb-16'
        }`}
      >
        {/* 1. Compact Back Button (Munaqiya Style) */}
        <div className="mb-3.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-[13px] font-semibold text-[var(--color-ink)] hover:border-[#C79A54]/60 hover:bg-[#f3f4f6] dark:hover:bg-[var(--color-cream)] transition-colors cursor-pointer"
          >
            <DirBackArrow size={15} aria-hidden="true" />
            <span>{isEn ? 'Back to Market' : 'العودة للسوق'}</span>
          </button>
        </div>

        {/* Non-published Status Notice */}
        {!isPublished && (
          <div className="mb-5 flex items-start gap-3 rounded-[14px] border border-[#C79A54]/50 bg-white dark:bg-[#2C2015] p-4 text-[var(--color-ink)] shadow-[0_2px_10px_rgba(26,20,13,0.03)]">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#9A7440] dark:text-[#C79A54]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-extrabold">
                حالة هذا الإعلان: {formatStatusLabel(listing.status)}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
                {listing.status === 'Sold'
                  ? 'تم إتمام بيع هذا العرض، لذلك تم إيقاف أزرار التواصل المباشر.'
                  : 'أزرار التواصل المباشر متاحة فقط للإعلانات المنشورة والنشطة في السوق.'}
              </p>
            </div>
          </div>
        )}

        <div className="listing-detail-layout">
          <div className="listing-detail-gallery min-w-0 flex flex-col gap-5">
            {/* Blurred-Backdrop Gallery + 76x76 Thumbnail Strip */}
            <div>
              <div
                className="relative aspect-[4/3] sm:aspect-[3/2] w-full overflow-hidden rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-[#f7f7f6] dark:bg-[var(--color-surface)] flex items-center justify-center group touch-pan-y select-none"
                tabIndex={galleryItems.length > 1 ? 0 : undefined}
                aria-label={isEn ? 'Listing photo and video gallery' : 'معرض صور وفيديو الإعلان'}
                onTouchStart={(e) => {
                  if (galleryItems.length <= 1 || !e.touches[0]) return;
                  galleryTouchRef.current = {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                  };
                }}
                onTouchEnd={(e) => {
                  if (galleryItems.length <= 1 || !galleryTouchRef.current || !e.changedTouches[0]) {
                    galleryTouchRef.current = null;
                    return;
                  }
                  const dx = e.changedTouches[0].clientX - galleryTouchRef.current.x;
                  const dy = e.changedTouches[0].clientY - galleryTouchRef.current.y;
                  galleryTouchRef.current = null;
                  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
                  const moveNext = isEn ? dx < 0 : dx > 0;
                  setActiveMediaIdx((prev) =>
                    moveNext
                      ? (prev + 1) % galleryItems.length
                      : (prev - 1 + galleryItems.length) % galleryItems.length
                  );
                }}
                onKeyDown={(e) => {
                  if (galleryItems.length <= 1) return;
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setActiveMediaIdx((prev) =>
                      isEn
                        ? (prev - 1 + galleryItems.length) % galleryItems.length
                        : (prev + 1) % galleryItems.length
                    );
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    setActiveMediaIdx((prev) =>
                      isEn
                        ? (prev + 1) % galleryItems.length
                        : (prev - 1 + galleryItems.length) % galleryItems.length
                    );
                  }
                }}
              >
                {activeMedia?.kind === 'video' ? (
                  <video
                    key={activeMedia.url}
                    src={activeMedia.url}
                    poster={images[0]?.url || undefined}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-w-full max-h-full w-full h-full object-contain bg-[#f7f7f6] dark:bg-black"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label={isEn ? 'Enlarge image' : 'تكبير الصورة'}
                    className="relative w-full h-full block cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-gold)]"
                  >
                    <SafeImage
                      src={activeMedia?.url}
                      alt={
                        isEn
                          ? `${listing.title} - Photo ${safeMediaIdx + 1}`
                          : `${listing.title} - صورة ${safeMediaIdx + 1}`
                      }
                      width={1080}
                      height={680}
                      loading="eager"
                      className="relative z-[1] w-full h-full object-contain transition-opacity duration-300"
                    />
                  </button>
                )}

                {/* Media Counter Badge */}
                {galleryItems.length > 1 && (
                  <div className="absolute top-3 start-3 z-20 px-2 py-0.5 rounded-md bg-white/95 dark:bg-black/60 border border-[#e5e7eb] dark:border-transparent text-[var(--color-ink)] dark:text-white text-[12px] font-semibold inline-flex items-center gap-1 tabular-nums pointer-events-none">
                    <ImageIcon size={13} aria-hidden="true" />
                    <span>
                      {safeMediaIdx + 1}/{galleryItems.length}
                    </span>
                  </div>
                )}

                {activeMedia?.kind === 'video' && (
                  <div className="absolute top-3 end-3 z-20 px-2.5 py-1 rounded-lg bg-[#4E3B29]/90 text-[#FBFAF8] text-xs font-bold inline-flex items-center gap-1 pointer-events-none">
                    <Play size={11} className="fill-[#E4D1AB] text-[#E4D1AB]" aria-hidden="true" />
                    <span>{isEn ? 'Video' : 'فيديو المعاينة'}</span>
                  </div>
                )}

                {/* Zoom Tag */}
                {activeMedia?.kind === 'image' && (
                  <button
                    ref={zoomBtnRef}
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label={isEn ? 'View fullscreen image' : 'تكبير الصورة'}
                    className="absolute bottom-3 end-3 z-20 h-8 rounded-lg bg-white/95 dark:bg-black/60 border border-[#e5e7eb] dark:border-transparent px-2.5 text-[var(--color-ink)] dark:text-white hover:border-[#C79A54] inline-flex items-center gap-1 text-[12px] font-semibold transition-colors cursor-pointer"
                  >
                    <Maximize2 size={13} aria-hidden="true" />
                    <span>{isEn ? 'Zoom' : 'تكبير'}</span>
                  </button>
                )}

                {/* Prev / Next Controls */}
                {galleryItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={isEn ? 'Previous media' : 'الوسيط السابق'}
                      onClick={() =>
                        setActiveMediaIdx(
                          (prev) => (prev - 1 + galleryItems.length) % galleryItems.length
                        )
                      }
                      className="absolute start-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/95 dark:bg-black/60 border border-[#e5e7eb] dark:border-transparent text-[var(--color-ink)] dark:text-white hover:border-[#C79A54] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {isEn ? (
                        <ChevronLeft size={19} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={19} aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={isEn ? 'Next media' : 'الوسيط التالي'}
                      onClick={() =>
                        setActiveMediaIdx((prev) => (prev + 1) % galleryItems.length)
                      }
                      className="absolute end-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/95 dark:bg-black/60 border border-[#e5e7eb] dark:border-transparent text-[var(--color-ink)] dark:text-white hover:border-[#C79A54] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {isEn ? (
                        <ChevronRight size={19} aria-hidden="true" />
                      ) : (
                        <ChevronLeft size={19} aria-hidden="true" />
                      )}
                    </button>

                    {activeMedia?.kind !== 'video' && (
                      <div
                        aria-hidden="true"
                        className="sm:hidden absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-xs pointer-events-none"
                      >
                        {galleryItems.map((item, idx) => (
                          <span
                            key={item.id}
                            className={`h-1.5 rounded-full transition-all ${
                              idx === safeMediaIdx ? 'w-5 bg-[#E4D1AB]' : 'w-1.5 bg-white/60'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 76x76 Square Rounded Thumbnail Strip */}
              {galleryItems.length > 1 && (
                <div className="mt-2.5 flex gap-2.5 overflow-x-auto pb-1.5 no-scrollbar">
                  {galleryItems.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveMediaIdx(idx)}
                      aria-current={idx === safeMediaIdx ? 'true' : undefined}
                      aria-label={
                        item.kind === 'video'
                          ? isEn
                            ? 'Select listing video'
                            : 'تشغيل فيديو الإعلان'
                          : isEn
                            ? `${listing.title} - Photo ${idx + 1}`
                            : `${listing.title} - صورة مصغرة رقم ${idx + 1}`
                      }
                      className={`relative w-[72px] h-[72px] rounded-[10px] overflow-hidden shrink-0 cursor-pointer bg-[#f7f7f6] dark:bg-[var(--color-surface)] transition-colors ${
                        idx === safeMediaIdx
                          ? 'border border-[#C79A54]'
                          : 'border border-[#e5e7eb] dark:border-[var(--color-border)] hover:border-[#C79A54]/50'
                      }`}
                    >
                      {item.kind === 'video' ? (
                        <div className="relative w-full h-full bg-[#211810]">
                          <video
                            src={`${item.url}#t=0.1`}
                            poster={images[0]?.url || undefined}
                            muted
                            playsInline
                            preload="metadata"
                            aria-hidden="true"
                            className="w-full h-full object-cover pointer-events-none"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 bg-black/35 flex items-center justify-center"
                          >
                            <Play size={22} className="fill-white/90 text-white/90" aria-hidden="true" />
                          </span>
                        </div>
                      ) : (
                        <SafeImage
                          src={item.url}
                          alt={`صورة مصغرة رقم ${idx + 1}`}
                          width={160}
                          height={160}
                          className="w-full h-full object-contain"
                        />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Owner Quick Edit Strip right below Gallery */}
            {isOwner && onEditListing && (
              <button
                type="button"
                onClick={() => onEditListing(listing)}
                className="w-full py-2.5 rounded-lg border border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] hover:border-[#C79A54] text-[13px] font-bold text-[var(--color-ink)] inline-flex items-center justify-center gap-1.5 shadow-[0_1px_4px_rgba(26,20,13,0.03)] transition-colors cursor-pointer"
              >
                <Pencil size={15} aria-hidden="true" />
                <span>{isEn ? 'Edit Listing' : 'تعديل الإعلان'}</span>
              </button>
            )}
          </div>

          <div className="listing-detail-main min-w-0 flex flex-col gap-5">
            <section className="listing-detail-card rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] p-5 sm:p-6">
              <h2 className="font-display text-[19px] font-semibold text-[var(--color-ink)] mb-2">
                {isEn ? 'Description' : 'الوصف'}
              </h2>
              <div className="text-[15px] text-[var(--color-ink)] leading-7 whitespace-pre-line break-words">
                {listing.description}
              </div>
            </section>

            <section className="listing-detail-card rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin size={16} className="text-[#C79A54] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-medium text-[var(--color-muted)]">
                      {isEn ? 'Location & Field Inspection' : 'نطاق التواجد والمعاينة'}
                    </h3>
                    <p className="text-[15px] font-medium text-[var(--color-ink)] truncate">
                      {locationSummary || 'المملكة العربية السعودية'}
                      <span className="font-normal text-[var(--color-muted)]">
                        {' '}
                        · {isEn ? 'On-site inspection available' : 'معاينة مباشرة بالموقع'}
                      </span>
                    </p>
                  </div>
                </div>
                <a
                  href={mapsSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-1.5 rounded-[10px] border border-[#C79A54] bg-white dark:bg-transparent px-3 text-[13px] font-semibold text-[#8C6635] dark:text-[#E6C891] hover:bg-[#C79A54]/8 transition-colors shrink-0"
                >
                  <Navigation size={13} aria-hidden="true" />
                  <span>{isEn ? 'Open in Google Maps' : 'فتح في الخريطة'}</span>
                </a>
              </div>
            </section>

            {/* Questions & Comments Section */}
            <ListingCommentsSection
              listing={listing}
              currentUser={currentUser}
              refreshSignal={commentRefreshSignal}
              targetCommentId={targetCommentId}
              onRequireAuth={() => onRequireAuth?.('login')}
              onNotify={onNotify}
            />

            {/* 3-Button Share & Report Bar (Munaqiya Style) */}
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={sharePayload.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[130px] h-11 px-3 rounded-[10px] bg-white dark:bg-[#25D366]/10 border border-[#25D366]/50 text-[#15803D] dark:text-[#25D366] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F0FDF4] dark:hover:bg-[#25D366]/18 transition-colors"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                  <path d="M12.04 2a9.93 9.93 0 0 0-8.5 15.05L2 22l5.1-1.34A9.93 9.93 0 1 0 12.04 2Zm5.78 14.08c-.24.68-1.4 1.3-1.94 1.38-.5.07-1.13.1-1.82-.12-.42-.14-.96-.32-1.65-.62-2.9-1.25-4.79-4.18-4.93-4.37-.14-.2-1.18-1.57-1.18-3 0-1.42.74-2.12 1-2.41.27-.29.58-.36.77-.36h.56c.18 0 .42-.07.66.5.24.58.82 2 .9 2.14.07.14.12.31.02.5-.1.2-.15.32-.29.49-.15.17-.3.38-.44.51-.14.15-.3.3-.13.59.17.29.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.15.46.12.63-.07.17-.2.72-.84.91-1.13.2-.29.39-.24.65-.15.27.1 1.68.8 1.97.94.29.15.48.22.55.34.07.12.07.7-.17 1.38Z" />
                </svg>
                <span>{isEn ? 'Share WhatsApp' : 'مشاركة واتساب'}</span>
              </a>

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="flex-1 min-w-[120px] h-11 px-3 rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] hover:border-[#C79A54]/60 text-[var(--color-ink)] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <Check size={15} className="text-[#047857] dark:text-[#34D399]" aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                <span>{copiedLink ? (isEn ? 'Copied' : 'تم النسخ') : isEn ? 'Copy Link' : 'نسخ الرابط'}</span>
              </button>

              {supportsNativeShare && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  aria-label="مشاركة عبر تطبيقات الجهاز"
                  className="h-11 px-3.5 rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] hover:border-[#C79A54]/60 text-[var(--color-ink)] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Share2 size={15} aria-hidden="true" />
                  <span>{isEn ? 'Share' : 'مشاركة'}</span>
                </button>
              )}

              {!isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) {
                      onRequireAuth?.('login');
                      return;
                    }
                    setReportError('');
                    setShowReportModal(true);
                  }}
                  className="h-11 px-4 rounded-[10px] bg-white dark:bg-red-500/10 border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Flag size={15} aria-hidden="true" />
                  <span>{isEn ? 'Report' : 'إبلاغ'}</span>
                </button>
              )}
            </div>

            {manualShareUrlVisible && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] p-2.5">
                <input
                  type="text"
                  readOnly
                  value={sharePayload.url}
                  aria-label="رابط الإعلان للنسخ اليدوي"
                  onFocus={(e) => e.currentTarget.select()}
                  dir="ltr"
                  className="flex-1 h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs text-[var(--color-ink)] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setManualShareUrlVisible(false)}
                  className="h-9 px-3 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            )}
          </div>

          <aside className="listing-detail-aside min-w-0 flex flex-col gap-5 lg:sticky lg:top-24">
            {/* 1. Header, Status, Badges & Save/Views Card */}
            <div className="listing-detail-card rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-1.5 mb-3">
                {listing.status === 'Sold' ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[12px] font-semibold text-red-600 dark:text-red-400">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>تم البيع</span>
                  </span>
                ) : !isPublished ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[12px] font-semibold text-amber-700 dark:text-amber-300">
                    <Info size={13} aria-hidden="true" />
                    <span>{formatStatusLabel(listing.status)}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-600/25 bg-emerald-500/10 px-2 py-0.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>نشط</span>
                  </span>
                )}

                {listing.isFeatured && isPublished && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#C79A54]/30 bg-[#C79A54]/8 px-2 py-0.5 text-[12px] font-semibold text-[#8C6635] dark:text-[#C79A54]">
                    <Zap size={12} className="fill-current" aria-hidden="true" />
                    <span>إعلان مميز</span>
                  </span>
                )}

                {isNewListing && isPublished && !listing.isFeatured && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#C79A54]/25 bg-[#C79A54]/8 px-2 py-0.5 text-[12px] font-semibold text-[#8C6635] dark:text-[#C79A54]">
                    <Sparkles size={12} aria-hidden="true" />
                    <span>جديد</span>
                  </span>
                )}
              </div>

              <h1 className="font-display text-[24px] sm:text-[28px] font-semibold leading-snug text-[var(--color-ink)] mb-1.5">
                {listing.title}
              </h1>

              <p className="text-[15px] text-[var(--color-ink)] mb-1">
                {breed?.name || category?.name || 'أغنام'}
                <span className="text-[var(--color-muted)]"> · {listing.ageMonths} أشهر</span>
              </p>
              <p className="text-[14px] text-[var(--color-muted)] mb-3 flex flex-wrap items-center gap-1.5">
                <MapPin size={14} className="text-[#C79A54] shrink-0" aria-hidden="true" />
                <span>{locationSummary || 'المملكة العربية السعودية'}</span>
                <span aria-hidden="true">·</span>
                <span>نُشر {formatRelativeArabicTime(listing.publishedAt)}</span>
              </p>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {listing.vaccinated && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-600/25 bg-emerald-500/10 px-2 py-0.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck size={12} aria-hidden="true" />
                    <span>محصّن بيطرياً</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-md border border-[#C79A54]/20 bg-[#C79A54]/6 px-2 py-0.5 text-[12px] font-medium text-[#8C6635] dark:text-[#C79A54]">
                  <Check size={12} aria-hidden="true" />
                  <span>{listing.quantity} رأس متاح</span>
                </span>
                {seller && isSellerVerified(seller) && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#C79A54]/35 bg-white dark:bg-transparent px-2 py-0.5 text-[12px] font-semibold text-[#8C6635] dark:text-[#C79A54]">
                    <CheckCircle2 size={12} aria-hidden="true" />
                    <span>مربي موثق</span>
                  </span>
                )}
              </div>

              {/* Save + Views + Like Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(listing.id)}
                  aria-pressed={isFavorite}
                  aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                    isFavorite
                      ? 'border-red-500/30 bg-white text-red-600 dark:text-red-400'
                      : 'border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-canvas)] text-[var(--color-muted)] hover:border-[#C79A54]/60'
                  }`}
                >
                  <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
                  <span>{isFavorite ? 'مفضلة' : 'حفظ'}</span>
                </button>

                {likesEnabled && (
                  <button
                    type="button"
                    disabled={!onToggleLike}
                    aria-pressed={isLiked}
                    onClick={() => onToggleLike?.(listing.id)}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-medium transition-colors cursor-pointer tabular-nums ${
                      isLiked
                        ? 'border-[#C79A54]/45 bg-white text-[#8C6635] dark:text-[#C79A54]'
                        : 'border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-canvas)] text-[var(--color-muted)] hover:border-[#C79A54]/60'
                    }`}
                  >
                    <ThumbsUp size={15} className={isLiked ? 'fill-current' : ''} aria-hidden="true" />
                    <span>{likesCount}</span>
                  </button>
                )}

                <div className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-canvas)] px-3 text-[13px] font-medium text-[var(--color-muted)] tabular-nums">
                  <Eye size={16} aria-hidden="true" />
                  <span>{viewsCount.toLocaleString('en-US')} مشاهدة</span>
                </div>
              </div>

              <div className="mt-3 text-[12px] text-[var(--color-muted)] tabular-nums" dir="ltr">
                #{listing.id.slice(0, 8)}
              </div>
            </div>

            {/* 2. Hover-Lift Specs Cards Grid (Munaqiya .spec-card-hover) */}
            <section
              aria-labelledby="specs-heading"
              className="listing-detail-card rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] p-5 sm:p-6"
            >
              <h2 id="specs-heading" className="font-display text-[19px] font-semibold text-[var(--color-ink)] mb-1">
                مواصفات الإعلان
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-8">
                {specCards.map((spec) => (
                  <div
                    key={spec.label}
                    className="flex items-baseline justify-between gap-3 border-b border-[#e5e7eb] dark:border-[var(--color-border)] py-2.5 last:border-b-0 sm:[&:nth-last-child(-n+2)]:border-b-0"
                  >
                    <div className="text-[13px] font-medium text-[var(--color-muted)]">
                      {spec.label}
                    </div>
                    <div
                      className={`text-[15px] font-medium leading-snug text-end break-words ${
                        spec.highlight
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[var(--color-ink)]'
                      }`}
                    >
                      {spec.value}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. Price / Open Sowm (السوم) Hero Card + Main CTA / Owner Actions */}
            <div
              ref={actionPanelRef}
              id="action-panel"
              className={`listing-detail-card rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] p-5 sm:p-6 ${
                isOpenBid ? 'text-start' : 'text-center'
              }`}
            >
              {isOpenBid ? (
                <div className="space-y-4">
                  {/* Open Sowm Header */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-[#C79A54]/12 border border-[#C79A54]/30 text-[#8C6635] dark:text-[#C79A54] flex items-center justify-center shrink-0">
                        <Gavel size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-display text-[17px] font-semibold text-[var(--color-ink)] leading-snug">
                          مفتوح للسوم
                        </h2>
                        <p className="text-[12px] text-[var(--color-muted)]">
                          يحق للبائع قبول أو رفض أي سومة
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-md border border-[#C79A54]/30 bg-[#C79A54]/10 px-2.5 py-1 text-[12px] font-semibold text-[#8C6635] dark:text-[#E6C891] shrink-0 tabular-nums">
                      <span>المزايدات: {bidsCount} سومة</span>
                    </span>
                  </div>

                  {/* Highest Bid Hero Box */}
                  <div className="rounded-xl border border-[#C79A54]/30 bg-[#C79A54]/[0.06] dark:bg-[#C79A54]/10 p-4 text-center">
                    <div className="text-[12px] font-semibold text-[#8C6635] dark:text-[#E6C891] mb-1">
                      {highestBid && highestBid > 0
                        ? 'أعلى سوم حالي'
                        : 'بداية السوم الاسترشادية'}
                    </div>
                    <div className="inline-flex items-baseline justify-center gap-1.5">
                      <span className="font-display text-[32px] sm:text-[34px] font-semibold leading-none tracking-tight text-[#8C6635] dark:text-[#C79A54] tabular-nums">
                        {formatPriceSar(displayHeadPrice).replace(/\s*ر\.س\s*$/, '')}
                      </span>
                      <span className="text-[13px] font-semibold text-[#8C6635] dark:text-[#C79A54]">
                        ر.س
                      </span>
                      {listing.quantity > 1 && (
                        <span className="text-[12px] font-medium text-[var(--color-muted)]">
                          / للرأس
                        </span>
                      )}
                    </div>

                    {totalHerdValue !== null && (
                      <div className="mt-2.5 pt-2.5 border-t border-[#C79A54]/20 flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-[var(--color-muted)]">
                          إجمالي قيمة القطيع ({listing.quantity} رأس)
                        </span>
                        <strong className="font-display font-semibold text-[var(--color-ink)] tabular-nums">
                          {formatPriceSar(totalHerdValue)}
                        </strong>
                      </div>
                    )}
                  </div>

                  {/* Accepted Bid Banner */}
                  {acceptedBid && (
                    <div className="rounded-xl border border-emerald-600/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300 min-w-0">
                        <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          تم قبول سومة {acceptedBid.bidderDisplayName} بقيمة{' '}
                          {formatPriceSar(acceptedBid.offeredPrice)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Top Bids Leaderboard */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold text-[var(--color-ink)]">
                        أعلى السومات ({activeOffers.length})
                      </span>
                      {activeOffers.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                          <span>مباشر الآن</span>
                        </span>
                      )}
                    </div>

                    {offersLoading && activeOffers.length === 0 ? (
                      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 flex items-center justify-center gap-2 text-xs text-[var(--color-muted)]">
                        <Loader2 size={15} className="animate-spin text-[#C79A54]" aria-hidden="true" />
                        <span>جاري تحميل سجل السومات...</span>
                      </div>
                    ) : activeOffers.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#C79A54]/35 bg-[var(--color-canvas)] p-3.5 text-center text-xs text-[var(--color-muted)]">
                        لا توجد سومات بعد — كن أول من يفتح السوم على هذا الحلال
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {displayedOffers.map((bid, idx) => {
                          const isTop = idx === 0;
                          const canSellerAct =
                            (isOwner || bid.canRespond) &&
                            bid.status === 'pending' &&
                            isPublished;
                          const isBusy = respondingOfferId === bid.id;

                          return (
                            <div
                              key={bid.id}
                              className={`rounded-xl border px-3 py-2.5 transition-colors ${
                                isTop
                                  ? 'border-[#C79A54]/55 bg-[#C79A54]/[0.07] dark:bg-[#C79A54]/12'
                                  : 'border-[#e5e7eb] dark:border-[var(--color-border)] bg-[var(--color-canvas)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-6 h-6 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                                      isTop
                                        ? 'bg-[#C79A54] text-white'
                                        : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted)]'
                                    }`}
                                  >
                                    {isTop ? <Crown size={13} aria-hidden="true" /> : idx + 1}
                                  </span>

                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[13px] font-bold text-[var(--color-ink)] truncate">
                                        {bid.bidderDisplayName}
                                      </span>
                                      {bid.isMine && (
                                        <span className="rounded bg-[#C79A54]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#8C6635] dark:text-[#E6C891]">
                                          سومتك
                                        </span>
                                      )}
                                      {bid.status === 'accepted' && (
                                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                          مقبولة
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[var(--color-muted)]">
                                      {formatRelativeArabicTime(bid.createdAt)}
                                      {bid.quantity > 1 && ` · ${bid.quantity} رأس`}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-end shrink-0">
                                  <div className="font-display text-[15px] font-bold text-[#8C6635] dark:text-[#E6C891] tabular-nums">
                                    {formatPriceSar(bid.offeredPrice)}
                                  </div>
                                </div>
                              </div>

                              {bid.note && (
                                <p className="mt-1.5 text-[11px] text-[var(--color-muted)] bg-[var(--color-surface)] rounded-lg px-2.5 py-1.5 border border-[var(--color-border)]/70 break-words">
                                  {bid.note}
                                </p>
                              )}

                              {canSellerAct && (
                                <div className="mt-2 pt-2 border-t border-[var(--color-border)]/70 flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRespondOffer(bid.id, 'accepted')}
                                    className="flex-1 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
                                  >
                                    {isBusy ? (
                                      <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                                    ) : (
                                      <Check size={13} aria-hidden="true" />
                                    )}
                                    <span>قبول السومة</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRespondOffer(bid.id, 'rejected')}
                                    className="flex-1 h-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-red-400 hover:text-red-600 dark:hover:text-red-400 text-[var(--color-muted)] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
                                  >
                                    <X size={13} aria-hidden="true" />
                                    <span>اعتذار</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {activeOffers.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setShowAllBids((prev) => !prev)}
                            className="w-full py-1.5 text-xs font-bold text-[#8C6635] dark:text-[#E6C891] hover:underline inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            {showAllBids ? (
                              <>
                                <ChevronUp size={14} aria-hidden="true" />
                                <span>عرض أعلى ٣ سومات فقط</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown size={14} aria-hidden="true" />
                                <span>عرض جميع السومات ({activeOffers.length})</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    {myRejectedOffers.length > 0 && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                        اعتذر المربي عن سومتك السابقة ({formatPriceSar(myRejectedOffers[0].offeredPrice)}) — يمكنك تقديم سومة جديدة أعلى.
                      </p>
                    )}
                  </div>

                  {/* Buyer Bid Form OR Visitor Login Prompt */}
                  {!isOwner && (
                    <div className="pt-3 border-t border-[var(--color-border)] space-y-3">
                      {!isPublished ? (
                        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 text-center text-xs font-semibold text-[var(--color-muted)]">
                          المزايدة متاحة فقط للإعلانات النشطة والمنشورة.
                        </div>
                      ) : !currentUser ? (
                        <button
                          type="button"
                          onClick={() => onRequireAuth?.('login')}
                          className="w-full min-h-[44px] px-4 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <LogIn size={17} aria-hidden="true" />
                          <span>سجّل دخولك لتقديم سومة</span>
                        </button>
                      ) : (
                        <form onSubmit={handleSubmitBid} className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="open-bid-amount"
                              className="text-xs font-bold text-[var(--color-ink)]"
                            >
                              ضع سومتك المفتوحة (ر.س):
                            </label>
                            {highestBid && highestBid > 0 && (
                              <span className="text-[11px] text-[var(--color-muted)] tabular-nums">
                                فوق {formatPriceSar(highestBid)}
                              </span>
                            )}
                          </div>

                          {/* Quick Increment Chips */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!(highestBid && highestBid > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setBidAmountInput(String(listing.priceAmount));
                                  if (bidError) setBidError('');
                                }}
                                className="h-8 px-2.5 rounded-lg border border-[#C79A54]/35 bg-[#C79A54]/8 hover:bg-[#C79A54]/15 text-[11px] font-bold text-[#8C6635] dark:text-[#E6C891] tabular-nums cursor-pointer transition-colors"
                              >
                                الاسترشادي ({listing.priceAmount.toLocaleString('en-US')})
                              </button>
                            )}
                            {quickBidSteps.map((step) => {
                              const baseForStep =
                                highestBid && highestBid > 0 ? highestBid : listing.priceAmount;
                              const nextTarget = baseForStep + step;
                              return (
                                <button
                                  key={step}
                                  type="button"
                                  onClick={() => {
                                    setBidAmountInput(String(nextTarget));
                                    if (bidError) setBidError('');
                                  }}
                                  className="h-8 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-[#C79A54] text-[11px] font-bold text-[var(--color-ink)] tabular-nums cursor-pointer transition-colors"
                                >
                                  +{step.toLocaleString('en-US')}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-stretch gap-2">
                            <div className="relative flex-1 min-w-0">
                              <input
                                ref={bidInputRef}
                                id="open-bid-amount"
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                value={bidAmountInput}
                                onChange={(e) => {
                                  const cleaned = normalizeBidDigits(e.target.value);
                                  setBidAmountInput(cleaned);
                                  if (bidError) setBidError('');
                                }}
                                placeholder={
                                  highestBid && highestBid > 0
                                    ? String(highestBid + quickBidSteps[0])
                                    : String(listing.priceAmount)
                                }
                                className="w-full h-11 pe-11 ps-3 rounded-[10px] border border-[var(--color-border)] bg-white dark:bg-[var(--color-canvas)] text-sm font-bold text-[var(--color-ink)] tabular-nums focus:outline-none focus:border-[#C79A54]"
                              />
                              <span className="absolute inset-y-0 end-3 flex items-center text-[11px] font-bold text-[var(--color-muted)] pointer-events-none">
                                ر.س
                              </span>
                            </div>

                            <button
                              type="submit"
                              disabled={submittingBid}
                              className="min-h-[44px] px-4 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
                            >
                              {submittingBid ? (
                                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                              ) : (
                                <Gavel size={15} aria-hidden="true" />
                              )}
                              <span>{submittingBid ? 'جاري الإرسال...' : 'تقديم السومة'}</span>
                            </button>
                          </div>

                          {/* Optional quantity & note */}
                          <button
                            type="button"
                            onClick={() => setShowBidExtras((prev) => !prev)}
                            className="text-[11px] font-semibold text-[var(--color-muted)] hover:text-[#8C6635] dark:hover:text-[#E6C891] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {showBidExtras ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            <span>
                              {listing.quantity > 1
                                ? 'تحديد العدد المطلوب أو إضافة ملاحظة للمربي'
                                : 'إضافة ملاحظة قصيرة للمربي (اختياري)'}
                            </span>
                          </button>

                          {showBidExtras && (
                            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 space-y-2.5">
                              {listing.quantity > 1 && (
                                <div className="flex items-center justify-between gap-2">
                                  <label
                                    htmlFor="open-bid-qty"
                                    className="text-xs font-semibold text-[var(--color-ink)]"
                                  >
                                    العدد المطلوب (من أصل {listing.quantity})
                                  </label>
                                  <input
                                    id="open-bid-qty"
                                    type="number"
                                    min={1}
                                    max={listing.quantity}
                                    value={bidQuantity}
                                    onChange={(e) =>
                                      setBidQuantity(
                                        Math.min(
                                          Math.max(1, Number(e.target.value) || 1),
                                          listing.quantity
                                        )
                                      )
                                    }
                                    className="w-20 h-8 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-center text-xs font-bold tabular-nums"
                                  />
                                </div>
                              )}
                              <div>
                                <input
                                  type="text"
                                  maxLength={220}
                                  value={bidNote}
                                  onChange={(e) => setBidNote(e.target.value)}
                                  placeholder="مثال: صامل والمعاينة اليوم أو النقل علي"
                                  className="w-full h-9 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/75 focus:outline-none focus:border-[#C79A54]"
                                />
                              </div>
                            </div>
                          )}

                          {bidError && (
                            <p
                              role="alert"
                              className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
                            >
                              {bidError}
                            </p>
                          )}
                        </form>
                      )}

                      {currentUser && isPublished && (
                        <button
                          type="button"
                          onClick={focusDirectMessageForm}
                          className="w-full min-h-[40px] px-3 rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-[#C79A54] text-[12px] font-semibold text-[var(--color-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <MessageSquare size={15} className="text-[#C79A54]" aria-hidden="true" />
                          <span>أرغب بالتواصل المباشر مع المربي</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Owner Info + Management Controls inside Open Bid Card */}
                  {isOwner && (
                    <div className="space-y-2.5 pt-3 border-t border-[var(--color-border)]">
                      <p className="rounded-xl border border-[#C79A54]/25 bg-[#C79A54]/[0.06] px-3 py-2 text-[11px] text-[var(--color-muted)] leading-relaxed">
                        أنت صاحب الإعلان — ستصلك السومات الجديدة فوراً هنا ويمكنك قبول أو رفض أي سومة من القائمة أعلاه.
                      </p>

                      <div className="flex flex-wrap gap-2">
                        {onEditListing && (
                          <button
                            type="button"
                            onClick={() => onEditListing(listing)}
                            className="flex-1 min-w-[120px] min-h-[44px] px-3.5 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>تعديل الإعلان</span>
                          </button>
                        )}
                        {isPublished && (
                          <button
                            type="button"
                            disabled={markingSold}
                            onClick={handleConfirmMarkSold}
                            className="flex-1 min-w-[120px] min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 text-[var(--color-ink)] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>{markingSold ? 'جاري التحديث...' : 'تحديد كمباع'}</span>
                          </button>
                        )}
                      </div>

                      {!listing.isFeatured &&
                        (listing.status === 'Published' || listing.status === 'Pending') && (
                          <div className="pt-2 border-t border-[var(--color-border)] text-xs space-y-2">
                            {listing.featuredRequested ? (
                              <span className="text-[#8C6635] dark:text-[#E6C891] font-bold inline-flex items-center gap-1.5">
                                <Sparkles size={14} className="text-[#C79A54] shrink-0" aria-hidden="true" />
                                <span>طلب تمييز الإعلان مسجل — أكمل الحوالة من لوحة حسابي</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={requestingFeature}
                                onClick={handleRequestFeatured}
                                className="w-full min-h-[40px] px-3 rounded-xl border border-[#C79A54]/45 bg-[#C79A54]/10 hover:bg-[#C79A54]/18 text-xs font-bold text-[#8C6635] dark:text-[#E6C891] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                              >
                                <Sparkles size={13} className="text-[#C79A54]" aria-hidden="true" />
                                <span>
                                  {requestingFeature
                                    ? 'جاري الطلب...'
                                    : `تمييز وتثبيت الإعلان (${formatPriceSar(
                                        commissionSettings?.featuredWeeklyPriceSar ?? 35
                                      )})`}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                    </div>
                  )}

                  {highestBid && highestBid > 0 && (
                    <div className="pt-2 border-t border-[var(--color-border)]/70 flex items-center justify-between text-[11px] text-[var(--color-muted)]">
                      <span>السعر الاسترشادي للمربي</span>
                      <span className="font-semibold tabular-nums">
                        {formatPriceSar(listing.priceAmount)}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="text-[13px] font-medium text-[var(--color-muted)] mb-1">
                    السعر المطلوب للرأس (بالحد)
                  </div>

                  <div className="inline-flex items-baseline justify-center gap-1.5 mb-4">
                    <span className="font-display text-[32px] sm:text-[34px] font-semibold leading-none tracking-tight text-[#8C6635] dark:text-[#C79A54] tabular-nums">
                      {formatPriceSar(listing.priceAmount).replace(/\s*ر\.س\s*$/, '')}
                    </span>
                    <span className="text-[13px] font-medium text-[#8C6635] dark:text-[#C79A54]">ر.س</span>
                  </div>

                  {totalHerdValue !== null && (
                    <div className="mb-4 border-t border-[#e5e7eb] dark:border-[var(--color-border)] pt-3 flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-medium text-[var(--color-muted)]">
                        إجمالي قيمة القطيع ({listing.quantity} رأس)
                      </span>
                      <strong className="font-display font-semibold text-[var(--color-ink)] tabular-nums">
                        {formatPriceSar(totalHerdValue)}
                      </strong>
                    </div>
                  )}

                  {/* Owner Management Controls */}
                  {isOwner && (
                    <div className="space-y-2.5 text-start pt-2 border-t border-[var(--color-border)]">
                      <div className="flex flex-wrap gap-2 pt-2">
                        {onEditListing && (
                          <button
                            type="button"
                            onClick={() => onEditListing(listing)}
                            className="flex-1 min-w-[120px] min-h-[44px] px-3.5 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>تعديل الإعلان</span>
                          </button>
                        )}
                        {isOwner && isPublished && (
                          <button
                            type="button"
                            disabled={markingSold}
                            onClick={handleConfirmMarkSold}
                            className="flex-1 min-w-[120px] min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 text-[var(--color-ink)] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>{markingSold ? 'جاري التحديث...' : 'تحديد كمباع'}</span>
                          </button>
                        )}
                      </div>

                      {!listing.isFeatured &&
                        (listing.status === 'Published' || listing.status === 'Pending') && (
                          <div className="pt-2 border-t border-[var(--color-border)] text-xs space-y-2">
                            {listing.featuredRequested ? (
                              <span className="text-[#8C6635] dark:text-[#E6C891] font-bold inline-flex items-center gap-1.5">
                                <Sparkles size={14} className="text-[#C79A54] shrink-0" aria-hidden="true" />
                                <span>طلب تمييز الإعلان مسجل — أكمل الحوالة من لوحة حسابي</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={requestingFeature}
                                onClick={handleRequestFeatured}
                                className="w-full min-h-[40px] px-3 rounded-xl border border-[#C79A54]/45 bg-[#C79A54]/10 hover:bg-[#C79A54]/18 text-xs font-bold text-[#8C6635] dark:text-[#E6C891] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                              >
                                <Sparkles size={13} className="text-[#C79A54]" aria-hidden="true" />
                                <span>
                                  {requestingFeature
                                    ? 'جاري الطلب...'
                                    : `تمييز وتثبيت الإعلان (${formatPriceSar(
                                        commissionSettings?.featuredWeeklyPriceSar ?? 35
                                      )})`}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                    </div>
                  )}

                  {/* Buyer / Visitor Primary CTA inside Price Card */}
                  {!isOwner && (
                    <div>
                      {!currentUser && (
                        <button
                          type="button"
                          onClick={() => onRequireAuth?.('login')}
                          className="w-full min-h-[44px] px-4 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <LogIn size={18} aria-hidden="true" />
                          <span>سجّل دخولك للتواصل وإتمام الشراء</span>
                        </button>
                      )}

                      {currentUser && !isOwner && (
                        <div className="space-y-2.5">
                          {!isPublished ? (
                            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 text-xs font-semibold text-[var(--color-muted)]">
                              التواصل المباشر متاح فقط للإعلانات المنشورة.
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={focusDirectMessageForm}
                              className="w-full min-h-[44px] px-4 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                            >
                              <MessageSquare size={18} aria-hidden="true" />
                              <span>أرغب بالشراء والتواصل مع المربي</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 4. Seller Card (Munaqiya Style: Circular Gold Avatar + Chips + Direct Chat/WA/Call) */}
            {seller && (
              <div className="listing-detail-card rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] p-5 sm:p-6">

                <button
                  type="button"
                  onClick={() => onOpenSellerProfile(seller.userId)}
                  className="w-full text-start flex items-center gap-3.5 pb-4 mb-4 border-b border-dashed border-[#C79A54]/25 cursor-pointer group"
                >
                  <div className="w-12 h-12 rounded-full border border-[#C79A54]/50 bg-white dark:bg-transparent text-[#8C6635] dark:text-[#C79A54] text-lg font-semibold flex items-center justify-center shrink-0">
                    {sellerInitials || <UserIcon size={24} aria-hidden="true" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-[16px] font-semibold text-[var(--color-ink)] group-hover:text-[#8C6635] dark:group-hover:text-[#C79A54] transition-colors mb-1">
                      <span className="truncate">{seller.displayName}</span>
                      {isSellerVerified(seller) && <VerifiedSellerBadge variant="badge" />}
                    </div>

                    <p className="text-[13px] text-[var(--color-muted)]">
                      <span className="text-[#8C6635] dark:text-[#C79A54]">{seller.totalSales} بيعة مكتملة</span>
                      <span aria-hidden="true"> · </span>
                      خبرة {seller.yearsExperience} سنوات · {seller.city}
                    </p>
                  </div>

                  <span className="text-[var(--color-muted)] opacity-65 shrink-0">
                    {isEn ? <ChevronRight size={18} aria-hidden="true" /> : <ChevronLeft size={18} aria-hidden="true" />}
                  </span>
                </button>

                {/* Contact Actions Stack inside Seller Card */}
                {!isOwner && (
                  <div className="flex flex-col gap-2.5">
                    {!currentUser ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onRequireAuth?.('login')}
                          className="w-full min-h-[44px] rounded-[10px] border border-[#C79A54] bg-white dark:bg-transparent hover:bg-[#C79A54]/8 text-[#8C6635] dark:text-[#C79A54] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <MessageSquare size={16} aria-hidden="true" />
                          <span>مراسلة البائع</span>
                        </button>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => onRequireAuth?.('login')}
                            className="min-h-[44px] px-2.5 rounded-[10px] bg-white dark:bg-[#25D366]/10 border border-[#25D366]/50 text-[#15803D] dark:text-[#25D366] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#F0FDF4] dark:hover:bg-[#25D366]/18 transition-colors"
                          >
                            <MessageSquare size={15} aria-hidden="true" />
                            <span>واتساب مباشر</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequireAuth?.('login')}
                            className="min-h-[44px] px-2.5 rounded-[10px] bg-white dark:bg-transparent border border-[#C79A54] text-[#8C6635] dark:text-[#C79A54] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#C79A54]/8 transition-colors"
                          >
                            <Phone size={15} aria-hidden="true" />
                            <span>اتصال مباشر</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Direct Message Composer Toggle & Form */}
                        <button
                          type="button"
                          onClick={() => setMessageOpen((prev) => !prev)}
                          className="w-full min-h-[44px] rounded-[10px] border border-[#C79A54] bg-white dark:bg-transparent hover:bg-[#C79A54]/8 text-[#8C6635] dark:text-[#C79A54] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <MessageSquare size={16} aria-hidden="true" />
                          <span>{messageOpen ? 'إخفاء نموذج المراسلة' : 'مراسلة البائع'}</span>
                        </button>

                        {messageOpen && (
                          <form
                            onSubmit={handleSendMessage}
                            className="rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-canvas)] p-3 space-y-2.5"
                          >
                            <label
                              htmlFor="direct-msg"
                              className="block text-xs font-bold text-[var(--color-ink)]"
                            >
                              رسالة مباشرة إلى {seller.displayName}
                            </label>
                            <textarea
                              ref={directMsgRef}
                              id="direct-msg"
                              rows={2}
                              value={messageText}
                              onChange={(e) => {
                                setMessageText(e.target.value);
                                if (msgError) setMsgError('');
                              }}
                              className="w-full p-2.5 rounded-lg border border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] text-xs sm:text-sm text-[var(--color-ink)] focus:outline-none focus:border-[#C79A54]"
                            />
                            <button
                              type="submit"
                              disabled={sendingMsg}
                              className="w-full min-h-[40px] rounded-lg bg-[#4E3B29] hover:bg-[#3F2F20] dark:bg-[#C79A54] dark:hover:bg-[#D4AA68] text-white dark:text-[#1A140D] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                            >
                              <MessageSquare size={14} aria-hidden="true" />
                              <span>{sendingMsg ? 'جاري الإرسال...' : 'إرسال رسالة للبائع'}</span>
                            </button>
                            {msgError && (
                              <p
                                role="alert"
                                className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
                              >
                                {msgError}
                              </p>
                            )}
                            {msgSuccess && (
                              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                تم إرسال رسالتك بنجاح. تابع الرد من تبويب «المحادثات» في حسابي.
                              </p>
                            )}
                          </form>
                        )}

                        {/* WhatsApp + Direct Call 2-Column Grid */}
                        {!isPublished ? (
                          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 text-center text-xs text-[var(--color-muted)]">
                            بيانات الاتصال المباشر متاحة فقط للإعلانات المنشورة.
                          </div>
                        ) : seller.contactAvailable === false ? (
                          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 text-center text-xs text-[var(--color-muted)]">
                            فضّل البائع التواصل عبر رسائل المنصة الداخلية أعلاه.
                          </div>
                        ) : !revealedContact ? (
                          <>
                            <button
                              type="button"
                              disabled={revealingContact}
                              onClick={handleRevealContact}
                              className="w-full min-h-[44px] rounded-[10px] border border-[#C79A54] bg-white dark:bg-transparent hover:bg-[#C79A54]/8 text-[var(--color-ink)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                            >
                              <Phone size={15} className="text-[#C79A54]" aria-hidden="true" />
                              <span>
                                {revealingContact
                                  ? 'جاري التحقق وإظهار الرقم...'
                                  : 'إظهار رقم البائع والواتساب'}
                              </span>
                            </button>
                            {contactError && (
                              <p
                                role="alert"
                                className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
                              >
                                {contactError}
                              </p>
                            )}
                          </>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-2.5">
                              {contactLinks.whatsappHref && (
                                <a
                                  href={contactLinks.whatsappHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`مراسلة البائع ${seller.displayName} عبر واتساب`}
                                  className="min-h-[44px] px-2.5 rounded-xl bg-[#25D366]/14 border border-[#25D366]/40 text-[#15803D] dark:text-[#25D366] text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#25D366]/20 transition-colors"
                                >
                                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
                                    <path d="M12.04 2a9.93 9.93 0 0 0-8.5 15.05L2 22l5.1-1.34A9.93 9.93 0 1 0 12.04 2Zm5.78 14.08c-.24.68-1.4 1.3-1.94 1.38-.5.07-1.13.1-1.82-.12-.42-.14-.96-.32-1.65-.62-2.9-1.25-4.79-4.18-4.93-4.37-.14-.2-1.18-1.57-1.18-3 0-1.42.74-2.12 1-2.41.27-.29.58-.36.77-.36h.56c.18 0 .42-.07.66.5.24.58.82 2 .9 2.14.07.14.12.31.02.5-.1.2-.15.32-.29.49-.15.17-.3.38-.44.51-.14.15-.3.3-.13.59.17.29.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.15.46.12.63-.07.17-.2.72-.84.91-1.13.2-.29.39-.24.65-.15.27.1 1.68.8 1.97.94.29.15.48.22.55.34.07.12.07.7-.17 1.38Z" />
                                  </svg>
                                  <span>واتساب مباشر</span>
                                </a>
                              )}

                              {contactLinks.phoneDisplay && (
                                <button
                                  type="button"
                                  onClick={() => setShowPhone((p) => !p)}
                                  aria-expanded={showPhone}
                                  className="min-h-[44px] px-2.5 rounded-[10px] bg-white dark:bg-transparent border border-[#C79A54] text-[#8C6635] dark:text-[#C79A54] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#C79A54]/8 transition-colors"
                                >
                                  <Phone size={15} aria-hidden="true" />
                                  <span>{showPhone ? 'إخفاء الرقم' : 'اتصال مباشر'}</span>
                                </button>
                              )}
                            </div>

                            {showPhone && contactLinks.phoneDisplay && (
                              <div className="rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[#2A1F15] p-3 text-center">
                                <a
                                  href={contactLinks.telHref || '#'}
                                  dir="ltr"
                                  className="block text-lg font-black text-[var(--color-ink)] tracking-wider tabular-nums hover:text-[#8C6635] dark:hover:text-[#E6C891]"
                                >
                                  {contactLinks.phoneDisplay}
                                </a>
                                <button
                                  type="button"
                                  onClick={handleCopyPhone}
                                  className="text-[11px] text-[#8C6635] dark:text-[#E6C891] font-bold mt-1 hover:underline cursor-pointer"
                                >
                                  {copiedPhone ? 'تم النسخ ✓' : 'نسخ الرقم'}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 5. Disclaimer Card (إخلاء مسؤولية — وسيط تقني فقط) */}
            <div className="listing-detail-card rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] px-5 py-4 text-[13px] leading-6 text-[var(--color-muted)]">
              <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#8C6635] dark:text-[#C79A54] mb-1">
                <ShieldAlert size={15} className="text-[#C79A54]" aria-hidden="true" />
                <span>إخلاء مسؤولية (وسيط تقني فقط)</span>
              </div>
              <p>
                منصة «مِرباح» وسيط تقني للعرض والتواصل فقط، ولا تضمن صحة البيانات المدخلة أو سلامة الحلال المعروض، ولا تتدخل في الدفع أو القبض المالي.{' '}
                <strong className="text-[var(--color-ink)]">
                  يلزم المشتري المعاينة على الطبيعة قبل دفع أو تحويل أي مبالغ مالية للبائع.
                </strong>
              </p>
            </div>
          </aside>
        </div>

        {/* Related Listings */}
        {relatedListings.length > 0 && (
          <section
            aria-labelledby="related-listings-heading"
            className="mt-10 pt-8 border-t border-[var(--color-border)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <h2
                  id="related-listings-heading"
                  className="font-display text-[19px] font-semibold text-[var(--color-ink)]"
                >
                  إعلانات مشابهة قد تهمك
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[var(--color-muted)]">
                  إعلانات متاحة من نفس السلالة أو التصنيف للمقارنة والشراء المباشر
                </p>
              </div>
              <button
                type="button"
                onClick={onBack}
                className="text-xs sm:text-sm font-bold text-[#7A582B] dark:text-[#E6C891] hover:underline cursor-pointer self-start sm:self-auto"
              >
                تصفح جميع الإعلانات
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {relatedListings.map((item) => (
                <ListingCard
                  key={item.id}
                  listing={item}
                  variant="showcase"
                  currentUserId={currentUser?.id ?? null}
                  category={allCategories.find((c) => c.id === item.categoryId)}
                  breed={allBreeds.find((b) => b.id === item.breedId)}
                  subCategory={allCategories.find((c) => c.id === item.subCategoryId)}
                  region={allRegions.find((r) => r.id === item.regionId)}
                  seller={allSellers.find((s) => s.userId === item.sellerId)}
                  isFavorite={favoriteIds.includes(item.id)}
                  isLiked={likedListingIds.includes(item.id)}
                  onSelect={onSelectListing}
                  onSelectSeller={onOpenSellerProfile}
                  onToggleFavorite={onToggleFavorite}
                  onToggleLike={onToggleLike}
                />
              ))}
            </div>
          </section>
        )}

        {/* Mobile Bottom Sticky CTA Bar (Munaqiya .bottom-sticky-cta Style) */}
        {!isOwner && isPublished && (
          <div
            className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#e5e7eb] dark:border-[var(--color-border)] bg-white/95 dark:bg-[#140F0B]/95 backdrop-blur-md px-4 py-3"
            style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
            aria-label="إجراءات التواصل السريعة"
          >
            <div className="flex items-center gap-2.5 max-w-[600px] mx-auto">
              {!currentUser ? (
                <button
                  type="button"
                  onClick={() => onRequireAuth?.('login')}
                  className="flex-1 min-h-[44px] px-4 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <LogIn size={16} aria-hidden="true" />
                  <span>{isOpenBid ? 'سجّل للمزايدة' : 'سجّل للمشاركة'}</span>
                  <span className="opacity-45" aria-hidden="true">·</span>
                  <span className="font-black tabular-nums">{formatPriceSar(displayHeadPrice)}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      actionPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      if (isOpenBid) {
                        window.setTimeout(() => {
                          bidInputRef.current?.focus();
                        }, 220);
                      } else {
                        focusDirectMessageForm();
                      }
                    }}
                    className="flex-1 min-h-[44px] px-4 rounded-[10px] bg-[#C79A54] hover:bg-[#B8893F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {isOpenBid ? (
                      <>
                        <Gavel size={16} aria-hidden="true" />
                        <span>سُم الآن — {formatPriceSar(displayHeadPrice)}</span>
                      </>
                    ) : (
                      <>
                        <MessageSquare size={16} aria-hidden="true" />
                        <span>تواصل للشراء — {formatPriceSar(listing.priceAmount)}</span>
                      </>
                    )}
                  </button>

                  {contactLinks.telHref ? (
                    <a
                      href={contactLinks.telHref}
                      aria-label="اتصال هاتفي بالبائع"
                      className="w-11 h-11 rounded-[10px] border border-[#C79A54] bg-white text-[#8C6635] dark:bg-transparent dark:text-[#E6C891] flex items-center justify-center shrink-0"
                    >
                      <Phone size={18} aria-hidden="true" />
                    </a>
                  ) : seller?.contactAvailable !== false && !revealedContact ? (
                    <button
                      type="button"
                      disabled={revealingContact}
                      onClick={handleRevealContact}
                      aria-label="إظهار رقم البائع"
                      className="w-11 h-11 rounded-[10px] border border-[#C79A54] bg-white text-[#8C6635] dark:bg-transparent dark:text-[#E6C891] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <Phone size={18} aria-hidden="true" />
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        )}

        {/* Report Modal */}
        <Modal
          open={showReportModal}
          onClose={() => setShowReportModal(false)}
          title="إبلاغ عن مخالفة"
          subtitle="يتم مراجعة البلاغات من قِبل فريق الإشراف للحفاظ على جودة ومصداقية السوق."
          size="md"
        >
          {reportSent ? (
            <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/45 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              تم استلام بلاغك بنجاح وسيتم مراجعته من قِبل المشرفين.
            </div>
          ) : (
            <form onSubmit={handleReportSubmit} className="space-y-4">
              {reportError && (
                <p
                  role="alert"
                  className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
                >
                  {reportError}
                </p>
              )}
              <div>
                <label
                  htmlFor="rep-reason"
                  className="block text-xs font-medium text-[var(--color-muted)] mb-1"
                >
                  سبب البلاغ
                </label>
                <select
                  id="rep-reason"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-ink)]"
                >
                  <option value="بيانات غير مطابقة">بيانات أو صور غير مطابقة</option>
                  <option value="سعر وهمي أو مضلل">سعر وهمي أو مضلل</option>
                  <option value="إعلان مكرر">إعلان مكرر</option>
                  <option value="مخالفة لشروط السوق">مخالفة لشروط السوق</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="rep-details"
                  className="block text-xs font-medium text-[var(--color-muted)] mb-1"
                >
                  تفاصيل إضافية
                </label>
                <textarea
                  id="rep-details"
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="يرجى توضيح سبب الإبلاغ بالتفصيل..."
                  className="w-full p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/75"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 rounded-lg border border-[var(--color-border)] text-sm text-[var(--color-muted)] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
                >
                  إرسال البلاغ
                </button>
              </div>
            </form>
          )}
        </Modal>

        {/* Fullscreen Accessible Lightbox Modal for Photo Inspection */}
        <ImageLightbox
          open={lightboxOpen && activeMedia?.kind === 'image'}
          images={images}
          currentIndex={activeImageIndex}
          title={listing.title}
          onClose={() => setLightboxOpen(false)}
          onChangeIndex={(nextImgIdx) => {
            const targetUrl = images[nextImgIdx]?.url;
            const mappedIdx = galleryItems.findIndex(
              (g) => g.kind === 'image' && g.url === targetUrl
            );
            setActiveMediaIdx(mappedIdx >= 0 ? mappedIdx : nextImgIdx);
          }}
          returnFocusRef={zoomBtnRef}
        />

        <MarkSoldModal
          open={markSoldOpen}
          onClose={() => setMarkSoldOpen(false)}
          listing={listing}
          commissionSettings={commissionSettings}
          commissionEligibility={commissionEligibility}
          onSoldComplete={async () => {
            await onRefreshData?.();
          }}
          onTransferSubmitted={async () => {
            await onRefreshData?.();
          }}
          onNotify={onNotify}
        />

        {localToast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-5 left-4 right-4 sm:right-auto sm:left-5 z-50 bg-[#4E3B29] text-white dark:bg-[#C79A54] dark:text-[#1A140D] px-5 py-3 rounded-xl shadow-lg text-sm font-medium border border-[var(--color-border)]/50 text-center sm:text-right"
          >
            {localToast}
          </div>
        )}
      </div>
    </section>
  );
}
