import { useEffect, useRef, useState } from 'react';
import {
  BadgePercent,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Crown,
  Globe,
  Heart,
  LayoutGrid,
  LogOut,
  MessageCircle,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  ThumbsUp,
  TrendingUp,
  User as UserIcon,
  UserCircle,
  UserRound,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type { AppNotification, User } from '../types/marketplace';
import { formatRelativeArabicTime } from '../lib/format';
import { LANGUAGE_OPTIONS, useI18n } from '../lib/i18n';
import { useSiteCustomization } from '../lib/site-customization-context';
import type { DirectoryFilters } from '../lib/listing-search';
import { getRoleAwareNavItems } from '../lib/marketplace-helpers';
import type { AuthMode, DashboardTab, PageView } from '../lib/router';
import { OCCASION_BY_SLUG, type OccasionSlug } from '../lib/occasions';
import {
  SAUDI_CATEGORY_TREE,
  getSaudiCategoryText,
} from '../lib/saudi-categories';
import { MedallionLivestockIcon } from './HomeCategoriesSection';

const ALL_MAIN_CATEGORY_IDS = new Set([
  'cat_sheep',
  'cat_goats',
  'cat_camels',
  'cat_cattle',
  'cat_breeding',
]);

export type { PageView };

interface HeaderProps {
  currentPage: PageView;
  activeDashboardTab?: DashboardTab | null;
  activeListingFilters?: Partial<DirectoryFilters>;
  onNavigate: (
    page: PageView,
    options?: {
      authMode?: AuthMode;
      dashboardTab?: DashboardTab;
      hash?: string;
      listingFilters?: Partial<DirectoryFilters>;
      occasionSlug?: OccasionSlug | null;
    }
  ) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  notifications: AppNotification[];
  onOpenNotification: (notification: AppNotification) => void;
  onMarkAllNotificationsRead: () => void;
  unreadMessagesCount?: number;
  currentUser: User | null;
  onLogout: () => void;
}

function getUserInitials(name: string | undefined): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 1);
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`;
}

type EditorialMegaMenuKey = 'listings' | 'breeders' | 'services' | 'about';
type MegaMenuKey = 'categories' | EditorialMegaMenuKey;

interface EditorialTile {
  key: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  page: PageView;
  hash?: string;
  dashboardTab?: DashboardTab;
  listingFilters?: Partial<DirectoryFilters>;
  occasionSlug?: OccasionSlug | null;
}

interface MegaRow {
  key: string;
  titleAr: string;
  titleEn: string;
  descAr?: string;
  descEn?: string;
  page: PageView;
  hash?: string;
  dashboardTab?: DashboardTab;
  listingFilters?: Partial<DirectoryFilters>;
  occasionSlug?: OccasionSlug | null;
}

interface MegaColumn {
  key: string;
  titleAr: string;
  titleEn: string;
  rows: MegaRow[];
}

interface EditorialMenuConfig {
  key: MegaMenuKey;
  id: string;
  labelAr: string;
  labelEn: string;
  primaryPage: PageView;
  asideTagAr: string;
  asideTagEn: string;
  asideTitleAr: string;
  asideTitleEn: string;
  asideBodyAr: string;
  asideBodyEn: string;
  asideCtaAr: string;
  asideCtaEn: string;
  asideTarget: {
    page: PageView;
    hash?: string;
    listingFilters?: Partial<DirectoryFilters>;
  };
  tiles: EditorialTile[];
  primaryColumnTitleAr?: string;
  primaryColumnTitleEn?: string;
  secondaryColumnTitleAr?: string;
  secondaryColumnTitleEn?: string;
  secondaryTiles?: EditorialTile[];
}

const MEGA_MENUS: Record<EditorialMegaMenuKey, EditorialMenuConfig> = {
  listings: {
    key: 'listings',
    id: 'drop-listings',
    labelAr: 'الإعلانات',
    labelEn: 'Listings',
    primaryPage: 'listings',
    asideTagAr: 'السوق المباشر',
    asideTagEn: 'Marketplace',
    asideTitleAr: 'إعلانات المواشي',
    asideTitleEn: 'Livestock Listings',
    asideBodyAr: 'تصفح الإعلانات حسب الغرض أو الموسم.',
    asideBodyEn: 'Filter listings by purpose or season.',
    asideCtaAr: 'جميع الإعلانات',
    asideCtaEn: 'All Listings',
    asideTarget: { page: 'listings' },
    tiles: [
      {
        key: 'all-listings',
        titleAr: 'جميع الإعلانات المتاحة',
        titleEn: 'All Active Listings',
        descAr: 'كافة الإعلانات المنشورة',
        descEn: 'All active listings',
        page: 'listings',
      },
      {
        key: 'slaughter-purpose',
        titleAr: 'ذبائح وهرفي للولائم',
        titleEn: 'Slaughter & Feasts',
        descAr: 'جاهزة للذبح والعزائم',
        descEn: 'Ready for feasts',
        page: 'listings',
        listingFilters: { subCategoryId: 'sub_slaughter' },
      },
      {
        key: 'breeding-purpose',
        titleAr: 'مواشي للتربية والإنتاج',
        titleEn: 'Breeding & Herd Stock',
        descAr: 'دفيع ومتابيع وإناث',
        descEn: 'Breeding & herd stock',
        page: 'listings',
        listingFilters: { subCategoryId: 'sub_breeding' },
      },
      {
        key: 'show-purpose',
        titleAr: 'فحول وإعلانات الصنف',
        titleEn: 'Show & Pedigree Sires',
        descAr: 'فحول صنف ومزاين',
        descEn: 'Pedigree sires',
        page: 'listings',
        listingFilters: { subCategoryId: 'sub_show' },
      },
    ],
    primaryColumnTitleAr: 'حسب الغرض',
    primaryColumnTitleEn: 'Browse by Purpose',
    secondaryColumnTitleAr: 'المناسبات والمواسم',
    secondaryColumnTitleEn: 'Occasions & Seasons',
    secondaryTiles: [
      {
        key: 'verified-listings-shortcut',
        titleAr: 'إعلانات المربين الموثقين',
        titleEn: 'Verified Breeder Listings',
        descAr: 'مراحات موثقة',
        descEn: 'Verified ranches only',
        page: 'listings',
        listingFilters: { verifiedOnly: true },
      },
      {
        key: 'breeds-prices-shortcut',
        titleAr: 'دليل السلالات والأسعار',
        titleEn: 'Breeds & Price Index',
        descAr: 'مقارنة السلالات',
        descEn: 'Compare breeds & prices',
        page: 'breeds',
      },
      {
        key: 'post-listing-shortcut',
        titleAr: 'نشر إعلان ماشية جديد',
        titleEn: 'Post a New Listing',
        descAr: 'اعرض حلالك الآن',
        descEn: 'Publish your livestock',
        page: 'add',
      },
    ],
  },
  breeders: {
    key: 'breeders',
    id: 'drop-breeders',
    labelAr: 'المربون',
    labelEn: 'Breeders',
    primaryPage: 'breeders',
    asideTagAr: 'المراحات السعودية',
    asideTagEn: 'Saudi Ranches',
    asideTitleAr: 'المربون الموثقون',
    asideTitleEn: 'Verified Breeders',
    asideBodyAr: 'تقييمات المشترين وتخصصات السلالات.',
    asideBodyEn: 'Ratings and breed specialties by region.',
    asideCtaAr: 'دليل المربين',
    asideCtaEn: 'Breeders Directory',
    asideTarget: { page: 'breeders' },
    primaryColumnTitleAr: 'المربون والمراحات',
    primaryColumnTitleEn: 'Breeders & Ranches',
    tiles: [
      {
        key: 'breeders-dir',
        titleAr: 'دليل المربين الكامل',
        titleEn: 'All Breeders Directory',
        descAr: 'المراحات المعتمدة',
        descEn: 'Browse ranch profiles',
        page: 'breeders',
      },
      {
        key: 'breeders-verified',
        titleAr: 'إعلانات المربين الموثقين',
        titleEn: 'Verified Ranch Listings',
        descAr: 'الحسابات الموثقة فقط',
        descEn: 'Verified breeders only',
        page: 'listings',
        listingFilters: { verifiedOnly: true },
      },
      {
        key: 'breeder-verify-request',
        titleAr: 'توثيق حساب المراح',
        titleEn: 'Verify Your Ranch',
        descAr: 'شارة المربي الموثق',
        descEn: 'Verified breeder badge',
        page: 'dashboard',
        dashboardTab: 'profile',
      },
    ],
    secondaryColumnTitleAr: 'تخصصات السلالات',
    secondaryColumnTitleEn: 'Breed Specialties',
    secondaryTiles: [
      {
        key: 'breeders-naimi',
        titleAr: 'مربو النعيمي والنجدي',
        titleEn: 'Naimi & Najdi Breeders',
        descAr: 'سلالات الأغنام الأصيلة',
        descEn: 'Purebred sheep listings',
        page: 'listings',
        listingFilters: { categoryId: 'cat_sheep' },
      },
      {
        key: 'breeders-goats',
        titleAr: 'مربو الماعز العارضي',
        titleEn: 'Ardhi Goat Breeders',
        descAr: 'العارضي والشامي والحجازي',
        descEn: 'Ardhi & Shami goats',
        page: 'listings',
        listingFilters: { categoryId: 'cat_goats', breedId: 'brd_ardhi' },
      },
      {
        key: 'breeders-camels',
        titleAr: 'مراحات الإبل والأبقار',
        titleEn: 'Camel & Cattle Ranches',
        descAr: 'مغاتير ومجاهيم وحيران',
        descEn: 'Camels & cattle stock',
        page: 'listings',
        listingFilters: { categoryId: 'cat_camels' },
      },
    ],
  },
  services: {
    key: 'services',
    id: 'drop-services',
    labelAr: 'أدواتنا',
    labelEn: 'Our Tools',
    primaryPage: 'services',
    asideTagAr: 'الأدوات والخدمات',
    asideTagEn: 'Tools & Services',
    asideTitleAr: 'الحاسبات والخدمات',
    asideTitleEn: 'Smart Calculators',
    asideBodyAr: 'تقدير الأوزان والولائم والنقل والأعلاف.',
    asideBodyEn: 'Weights, feasts, transport, and feed.',
    asideCtaAr: 'مركز الأدوات',
    asideCtaEn: 'All Tools',
    asideTarget: { page: 'services' },
    primaryColumnTitleAr: 'حاسبات التقدير',
    primaryColumnTitleEn: 'Estimators',
    tiles: [
      {
        key: 'feast',
        titleAr: 'حاسبة الولائم الذكية',
        titleEn: 'Feast Calculator',
        descAr: 'عدد الذبائح للضيوف',
        descEn: 'Estimate feast heads',
        page: 'feast',
      },
      {
        key: 'weights',
        titleAr: 'حاسبة الوزن والتصافي',
        titleEn: 'Weight & Yield',
        descAr: 'الوزن وصافي الذبيحة',
        descEn: 'Live weight & yield',
        page: 'weights',
      },
      {
        key: 'gestation',
        titleAr: 'حاسبة الحمل والولادة',
        titleEn: 'Gestation Calculator',
        descAr: 'موعد الولادة المتوقع',
        descEn: 'Expected due date',
        page: 'gestation',
      },
    ],
    secondaryColumnTitleAr: 'النقل والأعلاف والرسوم',
    secondaryColumnTitleEn: 'Transport, Feed & Fees',
    secondaryTiles: [
      {
        key: 'transport',
        titleAr: 'حاسبة تكلفة النقل',
        titleEn: 'Transport Estimator',
        descAr: 'الشحن بين المناطق',
        descEn: 'Inter-region transport',
        page: 'transport',
      },
      {
        key: 'feed',
        titleAr: 'مخطط الأعلاف والقطيع',
        titleEn: 'Herd & Feed Planner',
        descAr: 'ميزانية الشعير والبرسيم',
        descEn: 'Feed & monthly budget',
        page: 'feed',
      },
      {
        key: 'commission-calc',
        titleAr: 'حاسبة وسداد الرسوم',
        titleEn: 'Fee & IBAN Payment',
        descAr: 'حساب العمولة والسداد',
        descEn: 'Platform fees & transfers',
        page: 'commission',
      },
    ],
  },
  about: {
    key: 'about',
    id: 'drop-about',
    labelAr: 'من نحن',
    labelEn: 'About Us',
    primaryPage: 'about',
    asideTagAr: 'عن مِرباح',
    asideTagEn: 'Platform',
    asideTitleAr: 'منصة مِرباح السعودية',
    asideTitleEn: 'Mirbah Marketplace',
    asideBodyAr: 'آلية البيع الآمن والدعم وضوابط النشر.',
    asideBodyEn: 'Safe trading, help center, and policies.',
    asideCtaAr: 'عن مِرباح',
    asideCtaEn: 'About Mirbah',
    asideTarget: { page: 'about' },
    primaryColumnTitleAr: 'عن المنصة وآلية السوق',
    primaryColumnTitleEn: 'Platform & Workflow',
    tiles: [
      {
        key: 'about-page',
        titleAr: 'عن مِرباح',
        titleEn: 'About Mirbah',
        descAr: 'رؤيتنا ومعاييرنا',
        descEn: 'Our mission',
        page: 'about',
      },
      {
        key: 'how',
        titleAr: 'كيف يعمل السوق؟',
        titleEn: 'How It Works',
        descAr: '4 خطوات للشراء الآمن',
        descEn: '4-step safe trading',
        page: 'how',
      },
      {
        key: 'contact-link',
        titleAr: 'تواصل معنا',
        titleEn: 'Contact Support',
        descAr: 'الدعم المباشر',
        descEn: 'Direct support',
        page: 'contact',
      },
    ],
    secondaryColumnTitleAr: 'الدعم وضوابط النشر',
    secondaryColumnTitleEn: 'Support & Guidelines',
    secondaryTiles: [
      {
        key: 'help',
        titleAr: 'مركز المساعدة والأسئلة',
        titleEn: 'Help Center & FAQ',
        descAr: 'إجابات الاستفسارات',
        descEn: 'Buyer & seller Q&A',
        page: 'help',
      },
      {
        key: 'rules',
        titleAr: 'شروط النشر والسياسات',
        titleEn: 'Listing Rules & Policies',
        descAr: 'معايير قبول الإعلانات',
        descEn: 'Publishing rules',
        page: 'rules',
      },
      {
        key: 'privacy',
        titleAr: 'سياسة الخصوصية',
        titleEn: 'Privacy Policy',
        descAr: 'حماية البيانات',
        descEn: 'Data protection',
        page: 'privacy',
      },
    ],
  },
};

function tileToRow(tile: EditorialTile): MegaRow {
  return {
    key: tile.key,
    titleAr: tile.titleAr,
    titleEn: tile.titleEn,
    descAr: tile.descAr,
    descEn: tile.descEn,
    page: tile.page,
    hash: tile.hash,
    dashboardTab: tile.dashboardTab,
    listingFilters: tile.listingFilters,
    occasionSlug: tile.occasionSlug,
  };
}

function occasionRow(slug: OccasionSlug): MegaRow {
  const occasion = OCCASION_BY_SLUG[slug];
  return {
    key: `occ-${slug}`,
    titleAr: occasion.navLabelAr,
    titleEn: occasion.navLabelEn,
    descAr: occasion.navDescAr,
    descEn: occasion.navDescEn,
    page: 'occasions',
    occasionSlug: slug,
  };
}

function columnsForMenu(menu: EditorialMenuConfig): MegaColumn[] {
  if (menu.key === 'listings') {
    return [
      {
        key: 'purpose',
        titleAr: menu.primaryColumnTitleAr || 'حسب الغرض',
        titleEn: menu.primaryColumnTitleEn || 'Browse by Purpose',
        rows: menu.tiles.map(tileToRow),
      },
      {
        key: 'seasons',
        titleAr: menu.secondaryColumnTitleAr || 'المناسبات والمواسم',
        titleEn: menu.secondaryColumnTitleEn || 'Occasions & Seasons',
        rows: [
          occasionRow('ramadan-eid'),
          occasionRow('aqiqa'),
          occasionRow('hospitality'),
          {
            key: 'all-occasions',
            titleAr: 'جميع المناسبات والمواسم',
            titleEn: 'All Occasions & Seasons',
            page: 'occasions',
            occasionSlug: null,
          },
        ],
      },
      {
        key: 'quick-links',
        titleAr: 'تصفح سريع',
        titleEn: 'Quick Discovery',
        rows: (menu.secondaryTiles || []).map(tileToRow),
      },
    ];
  }

  if (menu.key === 'services') {
    return [
      {
        key: 'estimators',
        titleAr: menu.primaryColumnTitleAr || 'حاسبات التقدير',
        titleEn: menu.primaryColumnTitleEn || 'Estimators',
        rows: menu.tiles.map(tileToRow),
      },
      {
        key: 'logistics',
        titleAr: menu.secondaryColumnTitleAr || 'النقل والأعلاف والرسوم',
        titleEn: menu.secondaryColumnTitleEn || 'Transport, Feed & Fees',
        rows: (menu.secondaryTiles || []).map(tileToRow),
      },
      {
        key: 'support',
        titleAr: 'الأسعار والخدمات',
        titleEn: 'Prices & Support',
        rows: [
          {
            key: 'breeds-guide-link',
            titleAr: 'مؤشر الأسعار الموسمي',
            titleEn: 'Seasonal Price Index',
            page: 'breeds',
          },
          {
            key: 'services-hub',
            titleAr: 'طلب خدمات مساندة',
            titleEn: 'Request Support Services',
            page: 'services',
            hash: 'service-request',
          },
          {
            key: 'pricing-link',
            titleAr: 'باقات وامتيازات المنصة',
            titleEn: 'Privileges & Plans',
            page: 'pricing',
          },
        ],
      },
    ];
  }

  const columns: MegaColumn[] = [];
  if (menu.tiles.length > 0) {
    columns.push({
      key: 'primary',
      titleAr: menu.primaryColumnTitleAr || 'الحاسبات والأدوات الذكية',
      titleEn: menu.primaryColumnTitleEn || 'Smart Calculators & Tools',
      rows: menu.tiles.map(tileToRow),
    });
  }
  if (menu.secondaryTiles && menu.secondaryTiles.length > 0) {
    columns.push({
      key: 'secondary',
      titleAr: menu.secondaryColumnTitleAr || '',
      titleEn: menu.secondaryColumnTitleEn || '',
      rows: menu.secondaryTiles.map(tileToRow),
    });
  }
  return columns;
}

export function Header({
  currentPage,
  activeDashboardTab,
  activeListingFilters,
  onNavigate,
  theme,
  onToggleTheme,
  notifications,
  onOpenNotification,
  onMarkAllNotificationsRead,
  unreadMessagesCount = 0,
  currentUser,
  onLogout,
}: HeaderProps) {
  const { lang, dir, setLanguage, t } = useI18n();
  const { config: siteConfig } = useSiteCustomization();
  const isEn = lang === 'en';

  const [openMenu, setOpenMenu] = useState<MegaMenuKey | null>(null);
  const [mobileCategoriesOpen, setMobileCategoriesOpen] = useState(false);
  const [mobileExpandedCategoryId, setMobileExpandedCategoryId] = useState<string | null>(null);
  const [mobileExpandedMenu, setMobileExpandedMenu] = useState<MegaMenuKey | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const accountContainerRef = useRef<HTMLDivElement | null>(null);
  const langContainerRef = useRef<HTMLDivElement | null>(null);
  const menuPinnedRef = useRef(false);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');

  const unreadCount = notifications.filter((n) => !n.read).length;
  const roleNavItems = getRoleAwareNavItems(currentUser?.role ?? null);
  const hasAdminNav = roleNavItems.some((item) => item.page === 'admin');
  const userInitials = getUserInitials(currentUser?.name);

  const formatRoleLabel = (role: User['role']) => {
    if (role === 'admin') return t.roleAdmin;
    return t.roleMemberShort;
  };

  const userTierLabel =
    currentUser?.role === 'admin'
      ? isEn
        ? 'Admin'
        : 'مشرف'
      : t.tierBaseLabel;

  const accountMenuItems: Array<{
    key: string;
    label: string;
    dashboardTab: DashboardTab;
    page?: PageView;
    icon: typeof UserIcon;
    iconColorClass: string;
    iconBoxClass?: string;
    badge?: number;
  }> = currentUser
    ? [
        {
          key: 'profile',
          label: t.menuProfile,
          dashboardTab: 'profile',
          icon: UserCircle,
          iconColorClass: 'text-[#6E6254] dark:text-[#C9BFB2]',
        },
        {
          key: 'command',
          label: t.menuCommandCenter,
          dashboardTab: 'command',
          icon: Crown,
          iconColorClass: 'text-[#B0883E] dark:text-[#D4AA68]',
        },
        {
          key: 'my-listings',
          label: t.menuSellerDashboard,
          dashboardTab: 'my-listings',
          icon: Store,
          iconColorClass: 'text-[#16A34A] dark:text-emerald-400',
        },
        {
          key: 'analytics',
          label: t.menuReports,
          dashboardTab: 'analytics',
          icon: TrendingUp,
          iconColorClass: 'text-[#0284C7] dark:text-sky-400',
          iconBoxClass: 'bg-[#E0F2FE] dark:bg-sky-950/60 border border-[#BAE6FD] dark:border-sky-800/60',
        },
        {
          key: 'subscription',
          label: `${t.menuSubscriptionShort} (${userTierLabel})`,
          dashboardTab: 'subscription',
          icon: Crown,
          iconColorClass: 'text-[#B0883E] dark:text-[#D4AA68]',
        },
        ...(hasAdminNav
          ? [
              {
                key: 'admin',
                label: isEn ? 'Admin Control Portal' : 'لوحة الإدارة',
                dashboardTab: 'admin' as DashboardTab,
                page: 'admin' as PageView,
                icon: ShieldCheck,
                iconColorClass: 'text-[#16A34A] dark:text-emerald-400',
              },
            ]
          : []),
      ]
    : [];

  const cancelHoverClose = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const dismissDesktopMenu = () => {
    cancelHoverClose();
    menuPinnedRef.current = false;
    setOpenMenu(null);
  };

  const closeAll = () => {
    dismissDesktopMenu();
    setMobileCategoriesOpen(false);
    setMobileExpandedCategoryId(null);
    setMobileExpandedMenu(null);
    setMobileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setAccountOpen(false);
    setLangOpen(false);
  };

  const handleNav = (
    page: PageView,
    options?: {
      authMode?: AuthMode;
      dashboardTab?: DashboardTab;
      hash?: string;
      listingFilters?: Partial<DirectoryFilters>;
      occasionSlug?: OccasionSlug | null;
    }
  ) => {
    if (page === 'dashboard' && !currentUser) {
      onNavigate('login', { authMode: 'login' });
      closeAll();
      return;
    }
    onNavigate(page, options);
    closeAll();
  };

  useEffect(() => {
    if (!currentUser) {
      setNotifOpen(false);
      setAccountOpen(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (searchOpen) {
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    const handleDocumentPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (headerRef.current && !headerRef.current.contains(target)) {
        menuPinnedRef.current = false;
        setOpenMenu(null);
        setMobileOpen(false);
        setSearchOpen(false);
        setNotifOpen(false);
        setAccountOpen(false);
        setLangOpen(false);
        return;
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (accountContainerRef.current && !accountContainerRef.current.contains(target)) {
        setAccountOpen(false);
      }
      if (langContainerRef.current && !langContainerRef.current.contains(target)) {
        setLangOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAll();
      }
    };

    const handleResize = () => {
      if (window.innerWidth > 1080) {
        setMobileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleDocumentPointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      cancelHoverClose();
      document.removeEventListener('mousedown', handleDocumentPointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const hasCategoryFilter = Boolean(
    activeListingFilters?.categoryId || activeListingFilters?.breedId
  );

  const isMenuActive = (key: MegaMenuKey) => {
    if (key === 'categories') {
      return (currentPage === 'listings' && hasCategoryFilter) || currentPage === 'breeds';
    }
    if (key === 'listings') {
      return (
        (currentPage === 'listings' && !hasCategoryFilter) ||
        currentPage === 'detail' ||
        currentPage === 'occasions'
      );
    }
    if (key === 'breeders') {
      return currentPage === 'breeders' || currentPage === 'seller';
    }
    if (key === 'services') {
      return (
        currentPage === 'services' ||
        currentPage === 'commission' ||
        currentPage === 'weights' ||
        currentPage === 'gestation' ||
        currentPage === 'feast' ||
        currentPage === 'transport' ||
        currentPage === 'feed'
      );
    }
    if (key === 'about') {
      return (
        currentPage === 'about' ||
        currentPage === 'how' ||
        currentPage === 'help' ||
        currentPage === 'rules' ||
        currentPage === 'privacy' ||
        currentPage === 'terms'
      );
    }
    return false;
  };

  const desktopCategories = SAUDI_CATEGORY_TREE.filter((cat) =>
    ALL_MAIN_CATEGORY_IDS.has(cat.id)
  );

  const DirArrow = isEn ? ChevronRight : ChevronLeft;

  const handleDesktopMenuHover = (key: MegaMenuKey) => {
    cancelHoverClose();
    if (typeof window !== 'undefined' && window.innerWidth > 1080) {
      if (menuPinnedRef.current && openMenu === key) return;
      menuPinnedRef.current = false;
      setOpenMenu(key);
      setNotifOpen(false);
      setAccountOpen(false);
      setLangOpen(false);
    }
  };

  const scheduleHoverClose = (key?: MegaMenuKey) => {
    if (menuPinnedRef.current) return;
    cancelHoverClose();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setOpenMenu((prev) => {
        if (!key || prev === key) return null;
        return prev;
      });
      hoverCloseTimerRef.current = null;
    }, 180);
  };

  const handleTriggerKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    key: MegaMenuKey,
    menuId: string
  ) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      cancelHoverClose();
      menuPinnedRef.current = true;
      setOpenMenu(key);
      window.requestAnimationFrame(() => {
        const panel = document.getElementById(menuId);
        const firstFocusable = panel?.querySelector<HTMLElement>(
          '.souq-ref-row, .souq-mega-cta, button'
        );
        firstFocusable?.focus();
      });
    } else if (event.key === 'Escape') {
      dismissDesktopMenu();
    }
  };

  const handleDesktopMenuClick = (menu: EditorialMenuConfig) => {
    if (lastPointerTypeRef.current === 'touch') {
      cancelHoverClose();
      if (openMenu !== menu.key) {
        menuPinnedRef.current = true;
        setOpenMenu(menu.key);
        setNotifOpen(false);
        setAccountOpen(false);
        setLangOpen(false);
        return;
      }
    }
    handleNav(menu.primaryPage);
  };

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    handleNav('listings', {
      listingFilters: trimmed ? { q: trimmed } : undefined,
    });
    setSearchQuery('');
  };

  const renderMegaMenu = (menu: EditorialMenuConfig) => {
    const isOpen = openMenu === menu.key;
    const isActive = isMenuActive(menu.key);
    const columns = columnsForMenu(menu);
    return (
      <div
        key={menu.key}
        className={`souq-nav-item ${isOpen ? 'open' : ''}`}
        onPointerEnter={(e) => {
          lastPointerTypeRef.current = e.pointerType || 'mouse';
          if (e.pointerType !== 'touch') {
            handleDesktopMenuHover(menu.key);
          }
        }}
        onMouseEnter={() => handleDesktopMenuHover(menu.key)}
        onMouseLeave={() => scheduleHoverClose(menu.key)}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={menu.id}
          aria-current={currentPage === menu.primaryPage ? 'page' : undefined}
          onPointerDown={(e) => {
            lastPointerTypeRef.current = e.pointerType || 'mouse';
          }}
          onFocus={() => handleDesktopMenuHover(menu.key)}
          onKeyDown={(e) => handleTriggerKeyDown(e, menu.key, menu.id)}
          onClick={() => handleDesktopMenuClick(menu)}
          className={`souq-nav-link ${isActive ? 'active' : ''}`}
        >
          <span>{isEn ? menu.labelEn : menu.labelAr}</span>
          <ChevronDown className="souq-chevron" size={13} aria-hidden="true" />
        </button>

        <div
          className="souq-editorial-menu"
          id={menu.id}
          onMouseEnter={() => handleDesktopMenuHover(menu.key)}
          onMouseLeave={() => scheduleHoverClose(menu.key)}
        >
          <div className="souq-editorial-shell">
            <div className="souq-mega-intro">
              <span className="souq-mega-kicker">
                <span>{isEn ? menu.asideTagEn : menu.asideTagAr}</span>
              </span>
              <h2>{isEn ? menu.asideTitleEn : menu.asideTitleAr}</h2>
              <p>{isEn ? menu.asideBodyEn : menu.asideBodyAr}</p>
              <button
                type="button"
                className="souq-mega-cta"
                onClick={() =>
                  handleNav(menu.asideTarget.page, {
                    hash: menu.asideTarget.hash,
                    listingFilters: menu.asideTarget.listingFilters,
                  })
                }
              >
                <span>{isEn ? menu.asideCtaEn : menu.asideCtaAr}</span>
                <DirArrow size={13} aria-hidden="true" />
              </button>
            </div>

            <div className={`souq-ref-columns cols-${Math.min(columns.length, 3)}`}>
              {columns.map((column) => (
                <div key={column.key} className="souq-ref-col">
                  <h3 className="souq-ref-col-title">
                    {isEn ? column.titleEn : column.titleAr}
                  </h3>
                  <div className="souq-ref-rows">
                    {column.rows.map((row) => (
                      <button
                        key={row.key}
                        type="button"
                        className="souq-ref-row"
                        onClick={() =>
                          handleNav(row.page, {
                            hash: row.hash,
                            dashboardTab: row.dashboardTab,
                            listingFilters: row.listingFilters,
                            occasionSlug: row.occasionSlug,
                          })
                        }
                      >
                        <span className="souq-ref-row-title">
                          {isEn ? row.titleEn : row.titleAr}
                        </span>
                        <DirArrow
                          size={12}
                          className="souq-ref-chevron"
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <header
        ref={headerRef}
        id="header"
        dir={dir}
        className="souq-header"
        onMouseLeave={() => scheduleHoverClose()}
      >
        <div className="souq-header-inner">
          {/* Refined Saudi Heritage Brand Lockup */}
          <button
            type="button"
            className="souq-brand"
            aria-label={isEn ? 'Mirbah - Home' : 'مِرباح - الرئيسية'}
            onClick={() => handleNav('home')}
          >
            <span className="souq-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" className="w-[18px] h-[18px]">
                <path
                  d="M12 2.75 19.75 8.5 16.75 20.25H7.25L4.25 8.5 12 2.75Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <path
                  d="M8.5 13.75 12 8.25l3.5 5.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="15.25" r="1.25" fill="currentColor" />
              </svg>
            </span>
            <span className="souq-brand-copy">
              <span className="souq-brand-title">
                {isEn ? t.brandName : siteConfig.brand.nameAr || t.brandName}
              </span>
            </span>
          </button>

          <span className="souq-brand-divider" aria-hidden="true" />

          {/* Organized Saudi Marketplace Navigation */}
          <nav className="souq-desktop-nav" aria-label={t.navAriaLabel}>
            {/* 1. الرئيسية */}
            <button
              type="button"
              onClick={() => handleNav('home')}
              aria-current={currentPage === 'home' ? 'page' : undefined}
              className={`souq-nav-link ${currentPage === 'home' ? 'active' : ''}`}
            >
              {t.navHome}
            </button>

            {/* 2. الفئات — جميع الأقسام الخمسة مع السلالات والأوصاف */}
            <div
              className={`souq-nav-item ${openMenu === 'categories' ? 'open' : ''}`}
              onPointerEnter={(e) => {
                lastPointerTypeRef.current = e.pointerType || 'mouse';
                if (e.pointerType !== 'touch') {
                  handleDesktopMenuHover('categories');
                }
              }}
              onMouseEnter={() => handleDesktopMenuHover('categories')}
              onMouseLeave={() => scheduleHoverClose('categories')}
            >
              <button
                type="button"
                id="allCategoriesToggle"
                aria-expanded={openMenu === 'categories'}
                aria-controls="drop-categories"
                onPointerDown={(e) => {
                  lastPointerTypeRef.current = e.pointerType || 'mouse';
                }}
                onFocus={() => handleDesktopMenuHover('categories')}
                onKeyDown={(e) => handleTriggerKeyDown(e, 'categories', 'drop-categories')}
                onClick={() => {
                  cancelHoverClose();
                  setNotifOpen(false);
                  setAccountOpen(false);
                  setLangOpen(false);
                  setSearchOpen(false);
                  setOpenMenu((prev) => {
                    const next = prev === 'categories' && menuPinnedRef.current ? null : 'categories';
                    menuPinnedRef.current = next === 'categories';
                    return next;
                  });
                }}
                className={`souq-nav-link ${openMenu === 'categories' || isMenuActive('categories') ? 'active' : ''}`}
              >
                <span>{t.navCategories}</span>
                <ChevronDown className="souq-chevron" size={13} aria-hidden="true" />
              </button>

              <div
                className="souq-editorial-menu"
                id="drop-categories"
                onMouseEnter={() => handleDesktopMenuHover('categories')}
                onMouseLeave={() => scheduleHoverClose('categories')}
              >
                <div className="souq-editorial-shell">
                  <div className="souq-mega-intro">
                    <span className="souq-mega-kicker">
                      <span>{t.navCategories}</span>
                    </span>
                    <h2>{isEn ? 'Livestock Categories' : 'أقسام المواشي'}</h2>
                    <p>
                      {isEn
                        ? 'Choose a category or breed directly.'
                        : 'اختر الفئة أو السلالة للتصفح المباشر.'}
                    </p>
                    <button
                      type="button"
                      className="souq-mega-cta"
                      onClick={() => handleNav('listings')}
                    >
                      <span>{isEn ? 'All Livestock' : 'جميع المواشي'}</span>
                      <DirArrow size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="souq-mega-secondary-link"
                      onClick={() => handleNav('breeds')}
                    >
                      <span>{isEn ? 'Breeds & Prices' : 'دليل السلالات والأسعار'}</span>
                      <DirArrow size={12} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="souq-ref-columns cols-5">
                    {desktopCategories.map((cat) => {
                      const catText = getSaudiCategoryText(cat, lang);
                      return (
                        <div key={cat.id} className="souq-ref-col">
                          <button
                            type="button"
                            className="souq-ref-col-title souq-ref-col-title--icon"
                            onClick={() =>
                              handleNav('listings', { listingFilters: cat.filterPatch })
                            }
                          >
                            <MedallionLivestockIcon
                              kind={cat.emblem}
                              className="w-4 h-4 shrink-0 text-[var(--nav-gold)]"
                            />
                            <span>{catText.name}</span>
                          </button>
                          <div className="souq-ref-rows">
                            {cat.subBranches
                              .filter((sub) => !sub.isViewAll)
                              .map((sub) => (
                                <button
                                  key={sub.id}
                                  type="button"
                                  className="souq-ref-row"
                                  onClick={() =>
                                    handleNav('listings', { listingFilters: sub.filterPatch })
                                  }
                                >
                                  <span className="souq-ref-row-title">
                                    {isEn ? sub.nameEn : sub.nameAr}
                                  </span>
                                  <DirArrow
                                    size={12}
                                    className="souq-ref-chevron"
                                    aria-hidden="true"
                                  />
                                </button>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. الإعلانات */}
            {renderMegaMenu(MEGA_MENUS.listings)}

            {/* 4. المربون */}
            {renderMegaMenu(MEGA_MENUS.breeders)}

            {/* 5. أدواتنا */}
            {renderMegaMenu(MEGA_MENUS.services)}

            {/* 6. امتيازاتنا */}
            <button
              type="button"
              onClick={() => handleNav('pricing')}
              aria-current={currentPage === 'pricing' ? 'page' : undefined}
              className={`souq-nav-link ${currentPage === 'pricing' ? 'active' : ''}`}
            >
              {t.navPricing}
            </button>

            {/* 7. من نحن */}
            {renderMegaMenu(MEGA_MENUS.about)}

            {/* 8. تواصل معنا */}
            <button
              type="button"
              onClick={() => handleNav('contact')}
              aria-current={currentPage === 'contact' ? 'page' : undefined}
              className={`souq-nav-link ${currentPage === 'contact' ? 'active' : ''}`}
            >
              {t.navContact}
            </button>
          </nav>

          {/* End Utility Controls & Auth Actions */}
          <div className="souq-actions">
            <div className="souq-utility-group">
              <button
                type="button"
                id="searchToggle"
                className={`souq-icon-btn ${searchOpen ? 'is-active' : ''}`}
                aria-label={isEn ? 'Search' : 'البحث'}
                title={isEn ? 'Search' : 'البحث'}
                aria-expanded={searchOpen}
                aria-controls="searchOverlay"
                onClick={() => {
                  dismissDesktopMenu();
                  setMobileOpen(false);
                  setNotifOpen(false);
                  setAccountOpen(false);
                  setLangOpen(false);
                  setSearchOpen((prev) => !prev);
                }}
              >
                <Search size={16} strokeWidth={1.9} aria-hidden="true" />
              </button>

              {/* Globe + Active Language + Chevron */}
              <div className="relative" ref={langContainerRef}>
                <button
                  type="button"
                  id="languageToggle"
                  className={`souq-lang-trigger ${langOpen ? 'is-active' : ''}`}
                  aria-label={t.langMenuLabel}
                  title={t.langMenuLabel}
                  aria-expanded={langOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    dismissDesktopMenu();
                    setSearchOpen(false);
                    setNotifOpen(false);
                    setAccountOpen(false);
                    setLangOpen((prev) => !prev);
                  }}
                >
                  <Globe size={15} strokeWidth={1.9} className="souq-lang-globe" aria-hidden="true" />
                  <span className="souq-language">{isEn ? 'EN' : 'ع'}</span>
                  <ChevronDown
                    size={12}
                    strokeWidth={2}
                    className={`souq-lang-chevron transition-transform duration-150 ${langOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {langOpen && (
                  <div
                    role="menu"
                    aria-label={t.langMenuLabel}
                    className="header-dropdown-enter absolute end-0 top-full mt-2 w-40 rounded-xl bg-[var(--nav-surface)] border border-[var(--nav-border)] shadow-[0_18px_40px_rgba(61,46,32,0.18)] p-1.5 z-50 space-y-0.5 text-[var(--nav-text)]"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const active = lang === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setLanguage(opt.code);
                            setLangOpen(false);
                          }}
                          className={`w-full text-start px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--nav-hover)] text-[var(--nav-gold)] font-bold'
                              : 'hover:bg-[var(--nav-hover)]'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {active && <Check size={14} aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                id="themeToggle"
                className="souq-icon-btn"
                aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
                title={theme === 'dark' ? t.themeLight : t.themeDark}
                aria-pressed={theme === 'dark'}
                onClick={onToggleTheme}
              >
                {theme === 'dark' ? (
                  <Sun size={16} strokeWidth={1.9} aria-hidden="true" />
                ) : (
                  <Moon size={16} strokeWidth={1.9} aria-hidden="true" />
                )}
              </button>
            </div>

            <span className="souq-separator" aria-hidden="true" />

            {currentUser ? (
              <>
                <div className="relative" ref={notifContainerRef}>
                  <button
                    type="button"
                    onClick={() => {
                      dismissDesktopMenu();
                      setSearchOpen(false);
                      setAccountOpen(false);
                      setLangOpen(false);
                      setNotifOpen((prev) => !prev);
                    }}
                    aria-label={`${t.notificationsTitle}${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
                    aria-expanded={notifOpen}
                    aria-haspopup="true"
                    className={`souq-icon-btn ${notifOpen ? 'is-active' : ''}`}
                  >
                    {unreadCount > 0 ? (
                      <BellRing size={16} strokeWidth={1.85} style={{ color: 'var(--nav-gold)' }} aria-hidden="true" />
                    ) : (
                      <Bell size={16} strokeWidth={1.85} aria-hidden="true" />
                    )}
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--nav-gold)] text-[#1A140D] text-[10px] font-extrabold tabular-nums flex items-center justify-center ring-2 ring-[var(--nav-head)]">
                        {unreadCount > 99 ? '+99' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div
                      role="region"
                      aria-label={t.notificationsTitle}
                      className="header-dropdown-enter fixed inset-x-3 top-[82px] w-auto sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-[380px] max-w-[calc(100vw-1.5rem)] bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-[0_20px_48px_-12px_rgba(61,46,32,0.28)] overflow-hidden z-50 text-[var(--color-ink)]"
                    >
                      <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between gap-2">
                        <span className="font-display text-sm sm:text-base font-extrabold text-[var(--color-ink)]">
                          {t.notificationsTitle}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={onMarkAllNotificationsRead}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-green-ink)] hover:underline cursor-pointer"
                          >
                            <CheckCheck size={14} aria-hidden="true" />
                            <span>{t.markAllRead}</span>
                          </button>
                        )}
                      </div>

                      <div className="max-h-[65vh] sm:max-h-[400px] overflow-y-auto divide-y divide-[var(--color-border)]/70 p-1">
                        {notifications.length === 0 ? (
                          <div className="p-8 text-center space-y-2">
                            <Bell
                              size={28}
                              className="mx-auto text-[var(--color-muted)]/70"
                              aria-hidden="true"
                            />
                            <p className="text-sm font-medium text-[var(--color-muted)]">
                              {t.notificationsEmpty}
                            </p>
                          </div>
                        ) : (
                          notifications.slice(0, 10).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                onOpenNotification(item);
                                setNotifOpen(false);
                              }}
                              className={`w-full text-start rounded-xl p-3 transition-colors flex items-start gap-3 cursor-pointer ${
                                item.read
                                  ? 'bg-[var(--color-surface)] hover:bg-[var(--color-cream)]/50'
                                  : 'bg-[var(--color-cream)]/85 hover:bg-[var(--color-cream)]'
                              }`}
                            >
                              <div className="w-9 h-9 rounded-full bg-[var(--color-cream)] border border-[var(--color-border)] flex items-center justify-center mt-0.5 shrink-0">
                                {item.type === 'listing_approved' ||
                                item.type === 'commission_approved' ? (
                                  <CheckCircle2
                                    size={16}
                                    className="text-[var(--color-green-ink)]"
                                    aria-hidden="true"
                                  />
                                ) : item.type === 'featured_approved' ? (
                                  <Sparkles
                                    size={16}
                                    className="text-[var(--color-gold)]"
                                    aria-hidden="true"
                                  />
                                ) : item.type === 'commission_due' ||
                                  item.type === 'commission_submitted' ? (
                                  <BadgePercent
                                    size={16}
                                    className="text-[var(--color-green-ink)]"
                                    aria-hidden="true"
                                  />
                                ) : item.type === 'listing_rejected' ||
                                  item.type === 'commission_rejected' ? (
                                  <XCircle
                                    size={16}
                                    className="text-red-700 dark:text-red-400"
                                    aria-hidden="true"
                                  />
                                ) : item.type === 'seller_verified' ? (
                                  <ShieldCheck
                                    size={16}
                                    className="text-[var(--color-green-ink)]"
                                    aria-hidden="true"
                                  />
                                ) : item.type === 'seller_verification_rejected' ? (
                                  <ShieldAlert
                                    size={16}
                                    className="text-red-700 dark:text-red-400"
                                    aria-hidden="true"
                                  />
                                ) : item.type === 'new_comment' ||
                                  item.type === 'comment_reply' ? (
                                  <MessageCircle
                                    size={16}
                                    className="text-[var(--color-green-ink)]"
                                    aria-hidden="true"
                                  />
                                ) : item.type === 'listing_liked' ? (
                                  <ThumbsUp
                                    size={16}
                                    className="text-[var(--color-gold)]"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <MessageSquare
                                    size={16}
                                    className="text-[var(--color-gold)]"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-[13px] font-bold text-[var(--color-ink)] line-clamp-1">
                                    {item.title}
                                  </p>
                                  {!item.read && (
                                    <span className="px-1.5 py-0.5 rounded bg-[var(--color-gold-soft)] text-[var(--color-ink)] text-[10px] font-bold shrink-0">
                                      {t.newBadge}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[var(--color-muted)] mt-0.5 line-clamp-2 leading-5">
                                  {item.body}
                                </p>
                                <p className="text-[11px] text-[var(--color-muted)]/80 mt-1 tabular-nums">
                                  {formatRelativeArabicTime(item.createdAt, undefined, lang)}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>

                      <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)]">
                        <button
                          type="button"
                          onClick={() => handleNav('dashboard', { dashboardTab: 'notifications' })}
                          className="w-full px-4 py-3 text-center text-xs sm:text-sm font-bold text-[var(--color-green-ink)] hover:bg-[var(--color-cream)]/60 transition-colors cursor-pointer"
                        >
                          {t.viewAllNotifications}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative souq-login-wrap" ref={accountContainerRef}>
                  <button
                    type="button"
                    onClick={() => {
                      dismissDesktopMenu();
                      setSearchOpen(false);
                      setNotifOpen(false);
                      setLangOpen(false);
                      setAccountOpen((prev) => !prev);
                    }}
                    aria-label={`${t.myAccount}: ${currentUser.name}`}
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                    title={`${currentUser.name} — ${formatRoleLabel(currentUser.role)}`}
                    className="souq-login souq-avatar-trigger"
                  >
                    <span
                      aria-hidden="true"
                      className="w-6 h-6 rounded-full bg-[#F7F1DF] dark:bg-[#2F2619] border border-[#E6D6AE] dark:border-[#C79A54]/40 flex items-center justify-center text-[11px] font-extrabold text-[#9A7426] dark:text-[#E4D1AB] shrink-0"
                    >
                      {userInitials || <UserIcon size={13} />}
                    </span>
                    <span className="text-[12.5px] font-bold truncate max-w-[82px]">
                      {currentUser.name.trim().split(/\s+/)[0] || currentUser.name}
                    </span>
                    <ChevronDown
                      size={13}
                      strokeWidth={2.2}
                      className={`shrink-0 opacity-70 transition-transform duration-150 ${
                        accountOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span className="sr-only">
                      <span>{t.myAccount}</span>
                    </span>
                  </button>

                  {accountOpen && (
                    <div
                      role="menu"
                      aria-label={t.myAccount}
                      className="header-dropdown-enter absolute end-0 top-full mt-2.5 w-[264px] sm:w-[276px] rounded-2xl bg-[var(--color-surface)] border border-[#EAE3D5] dark:border-[var(--color-border)] shadow-[0_18px_44px_-14px_rgba(61,46,32,0.18)] overflow-hidden z-50 text-[var(--color-ink)]"
                    >
                      <div className="px-4 pt-4 pb-3.5 border-b border-[#EFEAE0] dark:border-[var(--color-border)] flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="text-[15px] font-extrabold text-[var(--color-ink)] truncate leading-tight">
                            {currentUser.name}
                          </p>
                          <span className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EBF3FB] dark:bg-sky-950/50 border border-[#C6DDF4] dark:border-sky-800/60 text-[#2B6CB0] dark:text-sky-300">
                            {formatRoleLabel(currentUser.role)}
                          </span>
                        </div>

                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-bold bg-[#F7F1DF] dark:bg-[#2F2619] border border-[#E6D6AE] dark:border-[#C79A54]/40 text-[#9A7426] dark:text-[#E4D1AB] shrink-0">
                          <Crown size={13} className="shrink-0" aria-hidden="true" />
                          <span>{userTierLabel}</span>
                        </span>
                      </div>

                      <div className="p-2 space-y-1">
                        {accountMenuItems.map((item) => {
                          const Icon = item.icon;
                          const isAdminEntry = item.key === 'admin';
                          const active = isAdminEntry
                            ? currentPage === 'admin' ||
                              (currentPage === 'dashboard' && activeDashboardTab === 'admin')
                            : currentPage === 'dashboard' &&
                              (activeDashboardTab === item.dashboardTab ||
                                (!activeDashboardTab && item.key === 'profile'));
                          return (
                            <button
                              key={item.key}
                              type="button"
                              role="menuitem"
                              onClick={() =>
                                isAdminEntry
                                  ? handleNav('admin')
                                  : handleNav('dashboard', { dashboardTab: item.dashboardTab })
                              }
                              className={`w-full text-start px-3 py-2.5 rounded-xl text-[14px] flex items-center gap-3 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#FAF7F2] dark:bg-[var(--color-cream)] text-[var(--color-ink)] font-bold'
                                  : isAdminEntry
                                  ? 'mt-1 border-t border-[#EFEAE0] dark:border-[var(--color-border)] pt-2.5 text-[var(--color-green-ink)] font-bold hover:bg-[#FAF7F2] dark:hover:bg-[var(--color-cream)]/70'
                                  : 'text-[var(--color-ink)]/90 font-medium hover:bg-[#FAF7F2] dark:hover:bg-[var(--color-cream)]/70'
                              }`}
                            >
                              {item.iconBoxClass ? (
                                <span
                                  className={`w-5 h-5 rounded-md inline-flex items-center justify-center shrink-0 ${item.iconBoxClass}`}
                                  aria-hidden="true"
                                >
                                  <Icon size={13} className={item.iconColorClass} />
                                </span>
                              ) : (
                                <Icon
                                  size={17}
                                  className={`${item.iconColorClass} shrink-0`}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="flex-1 truncate">{item.label}</span>
                              {typeof item.badge === 'number' && item.badge > 0 && (
                                <span className="px-1.5 py-0.5 rounded-md bg-[var(--color-gold-soft)] text-[var(--color-ink)] text-[11px] font-bold tabular-nums shrink-0">
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="p-2 border-t border-[#EFEAE0] dark:border-[var(--color-border)]">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onLogout();
                            closeAll();
                          }}
                          className="w-full text-start px-3 py-2.5 rounded-xl text-[14px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-3 transition-colors cursor-pointer"
                        >
                          <LogOut size={17} className="shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
                          <span>{t.menuLogout}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="souq-post"
                  onClick={() => handleNav('add')}
                >
                  <Plus size={14} strokeWidth={2.5} className="souq-post-plus" aria-hidden="true" />
                  <span>{t.addListing}</span>
                </button>
              </>
            ) : (
              <>
                <div className="souq-login-wrap">
                  <button
                    type="button"
                    className="souq-login"
                    onClick={() => handleNav('login', { authMode: 'login' })}
                  >
                    <UserRound size={14} strokeWidth={1.9} className="souq-login-icon" aria-hidden="true" />
                    <span>{t.signIn}</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="souq-post"
                  onClick={() => handleNav('add')}
                >
                  <Plus size={14} strokeWidth={2.5} className="souq-post-plus" aria-hidden="true" />
                  <span>{t.addListing}</span>
                </button>
              </>
            )}

            <button
              type="button"
              id="mobileToggle"
              className="souq-icon-btn souq-mobile-toggle"
              aria-label={mobileOpen ? t.mobileMenuClose : t.mobileMenuOpen}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => {
                dismissDesktopMenu();
                setSearchOpen(false);
                setNotifOpen(false);
                setAccountOpen(false);
                setLangOpen(false);
                setMobileOpen((prev) => !prev);
              }}
            >
              {mobileOpen ? (
                <X size={18} aria-hidden="true" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Search Overlay */}
        <div className={`souq-search-overlay ${searchOpen ? 'open' : ''}`} id="searchOverlay">
          <form className="souq-search-form" onSubmit={handleSearchSubmit}>
            <input
              ref={searchInputRef}
              name="q"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={isEn ? 'Search for a listing' : 'ابحث عن إعلان'}
              placeholder={
                isEn
                  ? 'Search by breed, city, or listing...'
                  : 'ابحث عن سلالة أو مدينة أو إعلان...'
              }
              required
            />
            <button type="submit">{isEn ? 'Search' : 'بحث'}</button>
          </form>
        </div>

        {/* Mobile Drawer Backdrop */}
        {mobileOpen && (
          <div
            aria-hidden="true"
            className="souq-mobile-backdrop"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Mobile Drawer Panel (Zero horizontal overflow, structured Categories & Unified Submenus) */}
        <nav
          id="mobile-nav-drawer"
          className={`souq-mobile-panel ${mobileOpen ? 'open' : ''}`}
          aria-label={isEn ? 'Mobile navigation' : 'القائمة على الجوال'}
        >
          <button
            type="button"
            className={`souq-mobile-link ${currentPage === 'home' ? 'is-active' : ''}`}
            onClick={() => handleNav('home')}
          >
            {t.navHome}
          </button>

          {/* Mobile "الفئات" Cascading Accordion */}
          <div className="souq-mobile-details">
            <div className={`souq-mobile-summary ${isMenuActive('categories') ? 'is-active' : ''}`}>
              <button
                type="button"
                onClick={() => setMobileCategoriesOpen((prev) => !prev)}
                className="flex-1 text-start bg-transparent border-0 text-inherit font-inherit cursor-pointer"
              >
                {t.navCategories}
              </button>
              <button
                type="button"
                aria-expanded={mobileCategoriesOpen}
                aria-label={isEn ? 'Toggle Categories' : 'عرض الفئات'}
                onClick={() => setMobileCategoriesOpen((prev) => !prev)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg hover:bg-[var(--nav-hover)] cursor-pointer shrink-0"
              >
                <ChevronDown
                  size={14}
                  className={`transition-transform duration-150 ${mobileCategoriesOpen ? 'rotate-180 text-[var(--nav-gold)]' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {mobileCategoriesOpen && (
              <div className="py-1 divide-y divide-[var(--nav-border)]">
                <button
                  type="button"
                  onClick={() => handleNav('listings')}
                  className="w-full flex items-center justify-between px-2 py-2 text-xs font-semibold text-[var(--color-green-ink)] hover:bg-[var(--nav-hover)] rounded-lg transition-colors cursor-pointer"
                >
                  <span>{t.navAllLivestock}</span>
                  <DirArrow size={14} aria-hidden="true" />
                </button>

                {SAUDI_CATEGORY_TREE.map((cat) => {
                  const catExpanded = mobileExpandedCategoryId === cat.id;
                  const catText = getSaudiCategoryText(cat, lang);
                  return (
                    <div key={`mob-cat-${cat.id}`} className="py-0.5">
                      <button
                        type="button"
                        aria-expanded={catExpanded}
                        onClick={() =>
                          setMobileExpandedCategoryId((prev) => (prev === cat.id ? null : cat.id))
                        }
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-start rounded-lg transition-colors cursor-pointer ${
                          catExpanded
                            ? 'bg-[#C79A54]/12 border border-[#C79A54]/45'
                            : 'hover:bg-[var(--nav-hover)] border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2 flex-1 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                              catExpanded
                                ? 'bg-[#C79A54]/15 border-[#C79A54]/50 text-[#9A7440] dark:text-[var(--nav-gold)]'
                                : 'bg-[var(--nav-panel)] border-[var(--nav-border)] text-[#7A582B] dark:text-[var(--nav-gold)]'
                            }`}
                            aria-hidden="true"
                          >
                            <MedallionLivestockIcon kind={cat.emblem} className="w-4 h-4" />
                          </span>
                          <span
                            className={`text-[13px] font-semibold truncate ${
                              catExpanded
                                ? 'text-[#7A582B] dark:text-[var(--nav-gold)]'
                                : 'text-[var(--nav-text)]'
                            }`}
                          >
                            {catText.name}
                          </span>
                        </span>
                        <ChevronDown
                          size={14}
                          className={`shrink-0 transition-transform duration-150 ${
                            catExpanded ? 'rotate-180 text-[var(--nav-gold)]' : 'text-[var(--nav-muted)]'
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {catExpanded && (
                        <div className="ps-2 pt-1.5 pb-1 grid grid-cols-2 gap-1.5 souq-cat-panel-animate">
                          {cat.subBranches.map((sub) => (
                            <button
                              key={`mob-sub-${sub.id}`}
                              type="button"
                              onClick={() => handleNav('listings', { listingFilters: sub.filterPatch })}
                              className="w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg border border-[var(--nav-border)] bg-[var(--nav-panel)] hover:border-[#C79A54]/55 text-start transition-colors cursor-pointer"
                            >
                              <span className="text-[12px] font-semibold text-[var(--nav-text)] truncate">
                                {isEn ? sub.nameEn : sub.nameAr}
                              </span>
                              <DirArrow
                                size={11}
                                className="text-[var(--nav-muted)] shrink-0"
                                aria-hidden="true"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {(['listings', 'breeders', 'services'] as EditorialMegaMenuKey[]).map((menuKey) => {
            const menu = MEGA_MENUS[menuKey];
            const isExpanded = mobileExpandedMenu === menu.key;
            const columns = columnsForMenu(menu);

            return (
              <div key={menu.key} className="souq-mobile-details">
                <div className={`souq-mobile-summary ${isMenuActive(menu.key) ? 'is-active' : ''}`}>
                  <button
                    type="button"
                    onClick={() => handleNav(menu.primaryPage)}
                    className="flex-1 text-start bg-transparent border-0 text-inherit font-inherit cursor-pointer"
                  >
                    {isEn ? menu.labelEn : menu.labelAr}
                  </button>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={
                      isEn
                        ? `Toggle ${menu.labelEn} submenu`
                        : `عرض القائمة الفرعية لـ ${menu.labelAr}`
                    }
                    onClick={() =>
                      setMobileExpandedMenu((prev) => (prev === menu.key ? null : menu.key))
                    }
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg hover:bg-[var(--nav-hover)] cursor-pointer shrink-0"
                  >
                    <ChevronDown
                      size={14}
                      className={`transition-transform duration-150 ${isExpanded ? 'rotate-180 text-[var(--nav-gold)]' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                {isExpanded && (
                  <div className="souq-mobile-sub-groups souq-cat-panel-animate">
                    {columns.map((column) => (
                      <div key={`mob-col-${menu.key}-${column.key}`} className="souq-mobile-sub-group">
                        <p className="souq-mobile-sub-heading">
                          {isEn ? column.titleEn : column.titleAr}
                        </p>
                        <div className="souq-mobile-sub">
                          {column.rows.map((row) => (
                            <button
                              key={`mob-row-${row.key}`}
                              type="button"
                              onClick={() =>
                                handleNav(row.page, {
                                  hash: row.hash,
                                  dashboardTab: row.dashboardTab,
                                  listingFilters: row.listingFilters,
                                  occasionSlug: row.occasionSlug,
                                })
                              }
                            >
                              {isEn ? row.titleEn : row.titleAr}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            className={`souq-mobile-link ${currentPage === 'pricing' ? 'is-active' : ''}`}
            onClick={() => handleNav('pricing')}
          >
            {t.navPricing}
          </button>

          {(() => {
            const menu = MEGA_MENUS.about;
            const isExpanded = mobileExpandedMenu === 'about';
            const columns = columnsForMenu(menu);
            return (
              <div className="souq-mobile-details">
                <div className={`souq-mobile-summary ${isMenuActive('about') ? 'is-active' : ''}`}>
                  <button
                    type="button"
                    onClick={() => handleNav('about')}
                    className="flex-1 text-start bg-transparent border-0 text-inherit font-inherit cursor-pointer"
                  >
                    {t.navAbout}
                  </button>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={isEn ? 'Toggle About submenu' : 'عرض القائمة الفرعية لمن نحن'}
                    onClick={() =>
                      setMobileExpandedMenu((prev) => (prev === 'about' ? null : 'about'))
                    }
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg hover:bg-[var(--nav-hover)] cursor-pointer shrink-0"
                  >
                    <ChevronDown
                      size={14}
                      className={`transition-transform duration-150 ${isExpanded ? 'rotate-180 text-[var(--nav-gold)]' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                {isExpanded && (
                  <div className="souq-mobile-sub-groups souq-cat-panel-animate">
                    {columns.map((column) => (
                      <div key={`mob-col-about-${column.key}`} className="souq-mobile-sub-group">
                        <p className="souq-mobile-sub-heading">
                          {isEn ? column.titleEn : column.titleAr}
                        </p>
                        <div className="souq-mobile-sub">
                          {column.rows.map((row) => (
                            <button
                              key={`mob-row-${row.key}`}
                              type="button"
                              onClick={() =>
                                handleNav(row.page, {
                                  hash: row.hash,
                                  dashboardTab: row.dashboardTab,
                                  listingFilters: row.listingFilters,
                                  occasionSlug: row.occasionSlug,
                                })
                              }
                            >
                              {isEn ? row.titleEn : row.titleAr}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          <button
            type="button"
            className={`souq-mobile-link ${currentPage === 'contact' ? 'is-active' : ''}`}
            onClick={() => handleNav('contact')}
          >
            {t.navContact}
          </button>

          {currentUser && (
            <div className="mt-4 pt-3 border-t border-[var(--nav-border)]">
              <p className="px-2 pb-2 text-[11px] font-bold text-[var(--nav-muted)]">
                {t.myAccount}
              </p>
              <div className="space-y-1">
                {accountMenuItems.map((item) => {
                  const Icon = item.icon;
                  const isAdminEntry = item.key === 'admin';
                  const active = isAdminEntry
                    ? currentPage === 'admin' ||
                      (currentPage === 'dashboard' && activeDashboardTab === 'admin')
                    : currentPage === 'dashboard' && activeDashboardTab === item.dashboardTab;
                  return (
                    <button
                      key={`mob-${item.key}`}
                      type="button"
                      onClick={() =>
                        isAdminEntry
                          ? handleNav('admin')
                          : handleNav('dashboard', { dashboardTab: item.dashboardTab })
                      }
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--nav-hover)] text-[var(--nav-ink)] font-bold'
                          : isAdminEntry
                          ? 'text-[var(--color-green-ink)] font-bold hover:bg-[var(--nav-hover)]'
                          : 'text-[var(--nav-text)] font-medium hover:bg-[var(--nav-hover)]'
                      }`}
                    >
                      <Icon size={17} className={`${item.iconColorClass} shrink-0`} aria-hidden="true" />
                      <span className="flex-1 text-start">{item.label}</span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--nav-gold)]/20 text-[var(--nav-gold)] text-[11px] font-bold tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="souq-mobile-actions">
            {!currentUser && (
              <button
                type="button"
                className="souq-mobile-login"
                onClick={() => handleNav('login', { authMode: 'login' })}
              >
                <UserRound size={16} strokeWidth={1.9} className="souq-login-icon" aria-hidden="true" />
                <span>{t.signIn}</span>
              </button>
            )}
            <button
              type="button"
              className="souq-post"
              onClick={() => handleNav('add')}
            >
              <Plus size={16} strokeWidth={2.5} className="souq-post-plus" aria-hidden="true" />
              <span>{t.addListing}</span>
            </button>
          </div>

          {currentUser && (
            <div className="mt-4 pt-3 border-t border-[var(--nav-border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-full bg-[#F7F1DF] dark:bg-[#2F2619] border border-[#E6D6AE] dark:border-[#C79A54]/40 text-[#9A7426] dark:text-[#E4D1AB] text-xs font-extrabold flex items-center justify-center shrink-0">
                  {userInitials || <UserIcon size={15} />}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--nav-text)] truncate">
                    {currentUser.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EBF3FB] dark:bg-sky-950/50 border border-[#C6DDF4] dark:border-sky-800/60 text-[#2B6CB0] dark:text-sky-300">
                      {formatRoleLabel(currentUser.role)}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F7F1DF] dark:bg-[#2F2619] border border-[#E6D6AE] dark:border-[#C79A54]/40 text-[#9A7426] dark:text-[#E4D1AB]">
                      <Crown size={10} aria-hidden="true" />
                      <span>{userTierLabel}</span>
                    </span>
                    <span className="sr-only">{t.memberBadge}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  closeAll();
                }}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500/20 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <LogOut size={14} aria-hidden="true" />
                <span>{t.menuLogout}</span>
              </button>
            </div>
          )}
        </nav>
      </header>
    </>
  );
}
