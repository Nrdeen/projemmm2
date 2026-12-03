import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  History,
  ImagePlus,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Minus,
  MoreVertical,
  Paperclip,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatPriceSar } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { PageView } from '../lib/router';
import type {
  AiAttachmentMeta,
  AiChatHistoryItem,
  AiConversationSummary,
  AiFeedbackValue,
  AiListingCard,
  AiMarketStats,
  AiPageContext,
  AiUsageSnapshot,
} from '../types/marketplace';
import { SafeImage } from './SafeImage';
import { AiCameraModal } from './ai/AiCameraModal';
import { AiConversationDrawer } from './ai/AiConversationDrawer';
import { SafeMarkdown } from './ai/SafeMarkdown';
import { formatDurationMmSs, useAiVoice, type AiVoiceLangSetting } from './ai/useAiVoice';

const AI_CHAT_ICON_SRC = '/assets/aistudio/Glossy_Gold_Chat_Badge_21f70cf7.png';
const AI_CHAT_ICON_FALLBACK = '/assets/ai-chat-icon.png';
const AI_SETTINGS_STORAGE_KEY = 'mirbah_ai_settings_v1';
const AI_WELCOME_TOOLTIP_KEY = 'mirbah_ai_welcome_tooltip_v1';

function readWelcomeTooltipSeen(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return sessionStorage.getItem(AI_WELCOME_TOOLTIP_KEY) === '1';
  } catch {
    return false;
  }
}

function markWelcomeTooltipSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(AI_WELCOME_TOOLTIP_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

interface AiWidgetSettings {
  autoRead: boolean;
  voiceLang: AiVoiceLangSetting;
}

function readSavedSettings(): AiWidgetSettings {
  if (typeof window === 'undefined') return { autoRead: false, voiceLang: 'auto' };
  try {
    const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return { autoRead: false, voiceLang: 'auto' };
    const parsed = JSON.parse(raw) as Partial<AiWidgetSettings>;
    return {
      autoRead: Boolean(parsed.autoRead),
      voiceLang:
        parsed.voiceLang === 'ar-SA' || parsed.voiceLang === 'en-US'
          ? parsed.voiceLang
          : 'auto',
    };
  } catch {
    return { autoRead: false, voiceLang: 'auto' };
  }
}

interface ChatMessageItem {
  id: string;
  serverId?: string;
  role: 'user' | 'assistant';
  content: string;
  attachments?: AiAttachmentMeta[];
  cards?: AiListingCard[];
  stats?: AiMarketStats | null;
  suggestedFollowUps?: string[];
  feedback?: AiFeedbackValue;
  isError?: boolean;
  isStreaming?: boolean;
  interrupted?: boolean;
  retryPrompt?: string;
  retryAttachmentIds?: string[];
}

interface PendingAttachmentItem {
  meta: AiAttachmentMeta;
  localPreviewUrl?: string;
}

interface AiAssistantWidgetProps {
  onSelectListing: (listingId: string) => void;
  onNavigate?: (page: PageView) => void;
  userId?: string | null;
  offsetForBottomBar?: boolean | 'nav' | 'detail';
  pageContext?: AiPageContext | null;
}

function getStorageKey(userId?: string | null) {
  return `mirbah_ai_state_v2:${userId || 'guest'}`;
}

function readSavedWidgetState(userId?: string | null): {
  conversationId: string | null;
  draft: string;
} {
  if (typeof window === 'undefined') return { conversationId: null, draft: '' };
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return { conversationId: null, draft: '' };
    const parsed = JSON.parse(raw) as { conversationId?: string | null; draft?: string };
    return {
      conversationId: typeof parsed.conversationId === 'string' ? parsed.conversationId : null,
      draft: typeof parsed.draft === 'string' ? parsed.draft : '',
    };
  } catch {
    return { conversationId: null, draft: '' };
  }
}

function AiAssistantIcon({
  className = 'w-10 h-10',
  alt = '',
  animated = false,
}: {
  className?: string;
  alt?: string;
  animated?: boolean;
}) {
  const [src, setSrc] = useState(AI_CHAT_ICON_SRC);

  return (
    <span
      className={`ai-icon-badge relative inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden ${className}`}
    >
      <img
        src={src}
        alt={alt}
        aria-hidden={alt === ''}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => {
          if (src !== AI_CHAT_ICON_FALLBACK) {
            setSrc(AI_CHAT_ICON_FALLBACK);
          }
        }}
        className="w-full h-full object-cover scale-[1.02] select-none"
      />
      {animated && (
        <>
          {/* Glossy diagonal metallic-gold reflection sweep */}
          <span
            aria-hidden="true"
            className="ai-icon-sheen pointer-events-none absolute -inset-y-4 w-1/2 bg-[linear-gradient(115deg,transparent_15%,rgba(255,246,219,0.34)_48%,rgba(230,200,145,0.18)_58%,transparent_85%)]"
          />
          {/* Sequential warm gold pulse aligned to the three dots inside the speech bubble */}
          <span
            aria-hidden="true"
            className="ai-icon-dot ai-icon-dot-1 pointer-events-none absolute rounded-full bg-[radial-gradient(circle,#FCE9B5_0%,#C79A54_68%,#8C6229_100%)]"
            style={{ left: '37.05%', top: '48.53%', width: '9.4%', height: '9.4%' }}
          />
          <span
            aria-hidden="true"
            className="ai-icon-dot ai-icon-dot-2 pointer-events-none absolute rounded-full bg-[radial-gradient(circle,#FCE9B5_0%,#C79A54_68%,#8C6229_100%)]"
            style={{ left: '49.9%', top: '48.53%', width: '9.4%', height: '9.4%' }}
          />
          <span
            aria-hidden="true"
            className="ai-icon-dot ai-icon-dot-3 pointer-events-none absolute rounded-full bg-[radial-gradient(circle,#FCE9B5_0%,#C79A54_68%,#8C6229_100%)]"
            style={{ left: '62.75%', top: '48.53%', width: '9.4%', height: '9.4%' }}
          />
          {/* Twinkling highlight synced over the 4-point gold star */}
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="ai-icon-sparkle pointer-events-none absolute text-[#FFF6DC] drop-shadow-[0_0_6px_rgba(252,233,181,0.9)]"
            style={{ left: '74.17%', top: '33.48%', width: '24%', height: '24%' }}
            fill="currentColor"
          >
            <path d="M12 2L14 9.5L21.5 11.5L14 13.5L12 21L10 13.5L2.5 11.5L10 9.5L12 2Z" />
          </svg>
        </>
      )}
    </span>
  );
}

function HeaderTooltip({
  label,
  alignEnd = false,
  className = '',
  children,
}: {
  label: string;
  alignEnd?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`ai-tooltip-trigger relative inline-flex ${className}`}>
      {children}
      <span
        role="tooltip"
        aria-hidden="true"
        className={`ai-tooltip-bubble absolute top-full mt-2 z-50 whitespace-nowrap rounded-lg border border-[#E7E2DB]/45 bg-[#3D2E20] px-2.5 py-1 text-[11px] font-semibold text-[#FBFAF8] shadow-[0_8px_20px_-6px_rgba(0,0,0,0.45)] ${
          alignEnd ? 'end-0' : 'left-1/2 -translate-x-1/2'
        }`}
      >
        {label}
      </span>
    </div>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AiAssistantWidget({
  onSelectListing,
  onNavigate,
  userId,
  offsetForBottomBar = false,
  pageContext = null,
}: AiAssistantWidgetProps) {
  const { dir, isEn } = useI18n();
  const isRtl = dir === 'rtl';
  const CardChevron = isRtl ? ChevronLeft : ChevronRight;
  const ListingArrow = isRtl ? ArrowLeft : ArrowRight;

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [conversationId, setConversationId] = useState<string | null>(
    () => readSavedWidgetState(userId).conversationId
  );
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState(() => readSavedWidgetState(userId).draft);
  const [sending, setSending] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachmentItem[]>([]);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showQuickPrompts, setShowQuickPrompts] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiWidgetSettings>(() => readSavedSettings());
  const [maxMessageLength, setMaxMessageLength] = useState(600);
  const [maxAttachmentsPerMessage, setMaxAttachmentsPerMessage] = useState(4);
  const [maxImageBytes, setMaxImageBytes] = useState(5 * 1024 * 1024);
  const [maxPdfBytes, setMaxPdfBytes] = useState(10 * 1024 * 1024);
  const [serverSttEnabled, setServerSttEnabled] = useState(false);
  const [serverTtsEnabled, setServerTtsEnabled] = useState(false);

  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [assistantMode, setAssistantMode] = useState<'gemini' | 'fallback' | 'unconfigured' | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [welcomeTooltipVisible, setWelcomeTooltipVisible] = useState(false);
  const [welcomeTooltipPaused, setWelcomeTooltipPaused] = useState(false);
  const [mobileViewportHeight, setMobileViewportHeight] = useState<number | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [isDesktopMd, setIsDesktopMd] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const isNearBottomRef = useRef(true);
  const lastOwnerScopeRef = useRef<string>(userId || 'guest');
  const restoredConvIdRef = useRef<string | null>(null);

  const appendTranscriptToInput = useCallback(
    (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      setInput((prev) => {
        const next = prev.trim() ? `${prev.trim()} ${clean}` : clean;
        return next.slice(0, maxMessageLength);
      });
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    },
    [maxMessageLength]
  );

  const voice = useAiVoice({
    isEn,
    voiceLang: aiSettings.voiceLang,
    serverSttEnabled,
    serverTtsEnabled,
    onTranscript: appendTranscriptToInput,
  });

  useEffect(() => {
    try {
      localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(aiSettings));
    } catch {
      // ignore storage errors
    }
  }, [aiSettings]);

  // Persist active conversation & draft per owner scope (only when scope matches)
  useEffect(() => {
    const scope = userId || 'guest';
    if (lastOwnerScopeRef.current !== scope) return;
    try {
      localStorage.setItem(
        getStorageKey(userId),
        JSON.stringify({
          conversationId,
          draft: input,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [userId, conversationId, input]);

  // Reset & isolate state cleanly whenever user identity changes
  useEffect(() => {
    const scope = userId || 'guest';
    if (lastOwnerScopeRef.current === scope) return;
    lastOwnerScopeRef.current = scope;

    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    voice.cancelRecording();
    voice.stopSpeaking();

    setSending(false);
    setMessages([]);
    setPendingAttachments((prev) => {
      prev.forEach((p) => {
        if (p.localPreviewUrl) URL.revokeObjectURL(p.localPreviewUrl);
      });
      return [];
    });
    setHistoryOpen(false);
    setComposerNotice(null);

    const saved = readSavedWidgetState(userId);
    restoredConvIdRef.current = null;
    setConversationId(saved.conversationId);
    setInput(saved.draft);
  }, [userId, voice]);

  const fetchStatus = useCallback(async () => {
    try {
      const status = await api.getAiStatus();
      setEnabled(status.enabled);
      setAssistantMode(status.mode);
      setStatusError(false);
      setMaxMessageLength(status.maxMessageLength || 600);
      setUsage(status.usage);
      if (status.limits) {
        setMaxAttachmentsPerMessage(status.limits.maxAttachmentsPerMessage);
        setMaxImageBytes(status.limits.maxImageBytes);
        setMaxPdfBytes(status.limits.maxPdfBytes);
      }
      if (status.features) {
        setServerSttEnabled(Boolean(status.features.stt));
        setServerTtsEnabled(Boolean(status.features.tts));
      }
    } catch {
      setStatusError(true);
    }
  }, []);

  // Check real assistant availability on mount and manage once-per-session welcome tooltip
  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const dismissWelcomeTooltip = useCallback(() => {
    markWelcomeTooltipSeen();
    setWelcomeTooltipVisible(false);
    setWelcomeTooltipPaused(false);
  }, []);

  const openAssistantFromLauncher = useCallback(() => {
    markWelcomeTooltipSeen();
    setWelcomeTooltipVisible(false);
    setWelcomeTooltipPaused(false);
    setMinimized(false);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (open) {
      markWelcomeTooltipSeen();
      setWelcomeTooltipVisible(false);
      return;
    }
    if (readWelcomeTooltipSeen()) return;
    const showTimer = window.setTimeout(() => {
      if (readWelcomeTooltipSeen()) return;
      markWelcomeTooltipSeen();
      setWelcomeTooltipVisible(true);
    }, 3200);
    return () => window.clearTimeout(showTimer);
  }, [enabled, open]);

  useEffect(() => {
    if (!welcomeTooltipVisible || welcomeTooltipPaused || open) return;
    const hideTimer = window.setTimeout(() => {
      setWelcomeTooltipVisible(false);
    }, 9000);
    return () => window.clearTimeout(hideTimer);
  }, [welcomeTooltipVisible, welcomeTooltipPaused, open]);

  useEffect(() => {
    if (!welcomeTooltipVisible || open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismissWelcomeTooltip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [welcomeTooltipVisible, open, dismissWelcomeTooltip]);

  const loadConversations = useCallback(async (q?: string) => {
    setConversationsLoading(true);
    try {
      const res = await api.getAiConversations(q);
      setConversations(res.conversations || []);
    } catch {
      // Keep existing list on transient error
    } finally {
      setConversationsLoading(false);
    }
  }, []);

  const restoreConversation = useCallback(
    async (id: string) => {
      restoredConvIdRef.current = id;
      try {
        const res = await api.getAiConversation(id);
        const conv = res.conversation;
        setConversationId(conv.id);
        setMessages(
          conv.messages.map((m) => ({
            id: m.id,
            serverId: m.id,
            role: m.role,
            content: m.content,
            attachments: m.attachments,
            cards: m.cards,
            stats: m.stats ?? null,
            suggestedFollowUps: m.suggestedFollowUps,
            feedback: m.feedback ?? null,
            interrupted: m.interrupted,
          }))
        );
      } catch (err: unknown) {
        const status = Number((err as any)?.status || 0);
        if (status === 404) {
          restoredConvIdRef.current = null;
          setConversationId(null);
        }
      }
    },
    []
  );

  // When opening, sync status and restore saved conversation if empty
  useEffect(() => {
    if (!open || minimized) return;
    void fetchStatus();
    if (conversationId && messages.length === 0 && restoredConvIdRef.current !== conversationId) {
      void restoreConversation(conversationId);
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open, minimized, userId, conversationId, messages.length, fetchStatus, restoreConversation]);

  // Load history list when drawer is open or search changes
  useEffect(() => {
    if (!open || !historyOpen) return;
    const handle = window.setTimeout(() => {
      void loadConversations(historySearch);
    }, 160);
    return () => window.clearTimeout(handle);
  }, [open, historyOpen, historySearch, loadConversations]);

  // Smart auto-scroll
  const handleBodyScroll = () => {
    const el = bodyRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && messages.length > 0);
  };

  useEffect(() => {
    if (!open || minimized || messages.length === 0) return;
    if (isNearBottomRef.current) {
      listEndRef.current?.scrollIntoView({ behavior: sending ? 'auto' : 'smooth', block: 'end' });
    }
  }, [messages, open, minimized, sending]);

  // Escape handling
  useEffect(() => {
    if (!open || minimized) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (cameraOpen) {
          setCameraOpen(false);
          return;
        }
        if (historyOpen) {
          setHistoryOpen(false);
          return;
        }
        if (attachMenuOpen) {
          setAttachMenuOpen(false);
          return;
        }
        if (headerMenuOpen) {
          setHeaderMenuOpen(false);
          return;
        }
        if (showQuickPrompts) {
          setShowQuickPrompts(false);
          return;
        }
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, minimized, cameraOpen, historyOpen, attachMenuOpen, headerMenuOpen, showQuickPrompts]);

  // Lock page scroll on mobile while open
  useEffect(() => {
    if (!open || minimized || window.innerWidth >= 768) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, minimized]);

  // Sync height with mobile soft keyboard
  useEffect(() => {
    if (!open || minimized || window.innerWidth >= 768 || !window.visualViewport) {
      setMobileViewportHeight(null);
      return;
    }
    const vv = window.visualViewport;
    const syncHeight = () => {
      setMobileViewportHeight(vv.height);
    };
    syncHeight();
    vv.addEventListener('resize', syncHeight);
    return () => {
      vv.removeEventListener('resize', syncHeight);
      setMobileViewportHeight(null);
    };
  }, [open, minimized]);

  // Track desktop breakpoint (md) for adaptive expanded sidebar layout
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktopMd(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Auto-resize composer cleanly and show scrollbar only when content actually overflows
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 112);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 112 ? 'auto' : 'hidden';
  }, [input, open, minimized, expanded]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;
    setComposerNotice(null);
    setAttachMenuOpen(false);

    if (pendingAttachments.length + fileArray.length > maxAttachmentsPerMessage) {
      setComposerNotice(
        isEn
          ? `Maximum ${maxAttachmentsPerMessage} attachments per message.`
          : `الحد الأقصى ${maxAttachmentsPerMessage} مرفقات في الرسالة الواحدة.`
      );
      return;
    }

    setUploadingAttachment(true);
    try {
      for (const file of fileArray) {
        const mime = file.type.toLowerCase();
        const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const isImage =
          mime === 'image/jpeg' ||
          mime === 'image/png' ||
          mime === 'image/webp' ||
          /\.(jpe?g|png|webp)$/i.test(file.name);

        if (!isPdf && !isImage) {
          setComposerNotice(
            isEn
              ? `Unsupported file "${file.name}". Allowed: JPEG, PNG, WebP, or PDF.`
              : `نوع الملف "${file.name}" غير مدعوم. المسموح: JPEG أو PNG أو WebP أو PDF.`
          );
          continue;
        }

        const maxAllowed = isPdf ? maxPdfBytes : maxImageBytes;
        if (file.size > maxAllowed) {
          setComposerNotice(
            isEn
              ? `File "${file.name}" exceeds the ${Math.round(maxAllowed / (1024 * 1024))}MB limit.`
              : `حجم الملف "${file.name}" يتجاوز الحد المسموح (${Math.round(maxAllowed / (1024 * 1024))} ميجابايت).`
          );
          continue;
        }

        const res = await api.uploadAiAttachment(file);
        const localPreviewUrl =
          res.attachment.kind === 'image' ? URL.createObjectURL(file) : undefined;
        setPendingAttachments((prev) => [
          ...prev,
          { meta: res.attachment, localPreviewUrl },
        ]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setComposerNotice(
        msg ||
          (isEn ? 'Failed to upload attachment.' : 'تعذر رفع المرفق، حاول مرة أخرى.')
      );
    } finally {
      setUploadingAttachment(false);
    }
  };

  const removePendingAttachment = async (attachmentId: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((p) => p.meta.id === attachmentId);
      if (target?.localPreviewUrl) {
        URL.revokeObjectURL(target.localPreviewUrl);
      }
      return prev.filter((p) => p.meta.id !== attachmentId);
    });
    try {
      await api.deleteAiAttachment(attachmentId);
    } catch {
      // Ignore deletion errors for ephemeral files
    }
  };

  const stopGeneration = () => {
    abortControllerRef.current?.abort();
  };

  const sendMessage = async (
    rawText: string,
    options?: { regenerate?: boolean; overrideAttachmentIds?: string[] }
  ) => {
    const trimmed = rawText.trim();
    const attachmentIds = options?.overrideAttachmentIds
      ? options.overrideAttachmentIds
      : pendingAttachments.map((p) => p.meta.id);
    const attachedMetas = options?.overrideAttachmentIds
      ? []
      : pendingAttachments.map((p) => p.meta);

    if ((!trimmed && attachmentIds.length === 0) || sending || uploadingAttachment) return;

    const isRegenerate = Boolean(options?.regenerate);
    const userDisplayText = trimmed || (isEn ? 'Analyze attached file(s)' : 'تحليل المرفقات');
    const streamingMsgId = `ai_stream_${Date.now()}`;
    const userMsgId = `usr_${Date.now()}`;

    const history: AiChatHistoryItem[] = (
      isRegenerate
        ? messages.slice(0, Math.max(0, messages.length - 1))
        : messages
    )
      .filter((m) => !m.isError)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    isNearBottomRef.current = true;
    setShowScrollBottom(false);
    setComposerNotice(null);
    setShowQuickPrompts(false);
    setAttachMenuOpen(false);

    if (isRegenerate) {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        const base = last && last.role === 'assistant' ? prev.slice(0, -1) : prev;
        return [
          ...base,
          {
            id: streamingMsgId,
            role: 'assistant',
            content: '',
            isStreaming: true,
          },
        ];
      });
    } else {
      const userMsg: ChatMessageItem = {
        id: userMsgId,
        role: 'user',
        content: userDisplayText,
        attachments: attachedMetas.length > 0 ? attachedMetas : undefined,
      };
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: streamingMsgId,
          role: 'assistant',
          content: '',
          isStreaming: true,
        },
      ]);
      setInput('');
      setPendingAttachments((prev) => {
        prev.forEach((p) => {
          if (p.localPreviewUrl) URL.revokeObjectURL(p.localPreviewUrl);
        });
        return [];
      });
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setSending(true);

    try {
      const res = await api.streamAiChat(
        {
          message: trimmed,
          history,
          conversationId,
          attachmentIds,
          pageContext: pageContext
            ? { ...pageContext, locale: isEn ? 'en' : 'ar' }
            : { locale: isEn ? 'en' : 'ar' },
          locale: isEn ? 'en' : 'ar',
          regenerate: isRegenerate,
        },
        {
          signal: controller.signal,
          onMeta: (meta) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === streamingMsgId
                  ? {
                      ...m,
                      cards: meta.cards ?? m.cards,
                      stats: meta.stats !== undefined ? meta.stats : m.stats,
                    }
                  : m
              )
            );
          },
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === streamingMsgId ? { ...m, content: `${m.content}${chunk}` } : m
              )
            );
          },
        }
      );

      setUsage(res.usage);
      if (res.conversationId) {
        setConversationId(res.conversationId);
      }
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === userMsgId && res.userMessageId) {
            return {
              ...m,
              serverId: res.userMessageId,
              attachments: res.attachments || m.attachments,
            };
          }
          if (m.id === streamingMsgId) {
            return {
              ...m,
              serverId: res.assistantMessageId,
              content: res.reply,
              cards: res.cards,
              stats: res.stats ?? null,
              suggestedFollowUps: res.suggestedFollowUps,
              isStreaming: false,
              interrupted: res.interrupted,
            };
          }
          return m;
        })
      );
      if (aiSettings.autoRead && !res.interrupted && res.reply.trim()) {
        void voice.toggleSpeak(streamingMsgId, res.reply);
      }
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingMsgId
              ? {
                  ...m,
                  content:
                    m.content ||
                    (isEn ? 'Generation stopped.' : 'تم إيقاف الرد.'),
                  isStreaming: false,
                  interrupted: true,
                }
              : m
          )
        );
      } else {
        const msgText =
          err instanceof Error && err.message
            ? err.message
            : isEn
            ? 'Unable to respond right now. Please try again in a moment.'
            : 'تعذر الحصول على رد الآن، يرجى المحاولة بعد لحظات.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingMsgId
              ? {
                  ...m,
                  content: msgText,
                  isStreaming: false,
                  isError: true,
                  retryPrompt: trimmed,
                  retryAttachmentIds: attachmentIds.length ? attachmentIds : undefined,
                }
              : m
          )
        );
      }
    } finally {
      abortControllerRef.current = null;
      setSending(false);
    }
  };

  const handleRegenerate = () => {
    if (sending) return;
    let lastUserMsg: ChatMessageItem | undefined;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        lastUserMsg = messages[i];
        break;
      }
    }
    if (!lastUserMsg) return;
    void sendMessage(lastUserMsg.content, {
      regenerate: true,
      overrideAttachmentIds: lastUserMsg.attachments?.map((a) => a.id),
    });
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = content;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '0';
        ta.style.width = '1px';
        ta.style.height = '1px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus({ preventScroll: true });
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedId(msgId);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === msgId ? null : cur));
      }, 1800);
    }
  };

  const handleFeedback = async (msg: ChatMessageItem, nextVal: 'up' | 'down') => {
    const toggled: AiFeedbackValue = msg.feedback === nextVal ? null : nextVal;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: toggled } : m))
    );
    const targetMsgId = msg.serverId || msg.id;
    if (conversationId && targetMsgId) {
      try {
        await api.sendAiFeedback(conversationId, targetMsgId, toggled);
      } catch {
        // Keep optimistic UI feedback even if server record missed
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleComposerChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setInput(val);
    if (val === '/') {
      setShowQuickPrompts(true);
    } else if (showQuickPrompts && !val.startsWith('/')) {
      setShowQuickPrompts(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length > 0) {
      e.preventDefault();
      void handleUploadFiles(files);
    }
  };

  const handleCardClick = (listingId: string) => {
    onSelectListing(listingId);
    if (window.innerWidth < 768) {
      setOpen(false);
    }
  };

  const handleRouteAction = (target: PageView, fallbackPrompt: string) => {
    if (onNavigate) {
      onNavigate(target);
      setOpen(false);
      return;
    }
    void sendMessage(fallbackPrompt);
  };

  const handleNewConversation = () => {
    abortControllerRef.current?.abort();
    voice.cancelRecording();
    voice.stopSpeaking();
    setSending(false);
    restoredConvIdRef.current = null;
    setConversationId(null);
    setMessages([]);
    setInput('');
    setPendingAttachments((prev) => {
      prev.forEach((p) => {
        if (p.localPreviewUrl) URL.revokeObjectURL(p.localPreviewUrl);
      });
      return [];
    });
    setShowQuickPrompts(false);
    setComposerNotice(null);
    setHistoryOpen(false);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
  };

  const handleMinimize = () => {
    setMinimized(true);
    setHeaderMenuOpen(false);
    setAttachMenuOpen(false);
  };

  const handleRestoreFromMinimized = () => {
    setMinimized(false);
    setOpen(true);
  };

  const closeAssistant = () => {
    setMinimized(false);
    setOpen(false);
    setHeaderMenuOpen(false);
    setAttachMenuOpen(false);
    window.setTimeout(() => {
      launcherRef.current?.focus();
    }, 240);
  };

  const openCamera = () => {
    setAttachMenuOpen(false);
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    ) {
      setCameraOpen(true);
    } else {
      cameraInputRef.current?.click();
    }
  };

  if (!enabled) return null;

  const isQuotaExhausted = usage !== null && usage.remainingToday <= 0;
  const availabilityState: 'ready' | 'thinking' | 'unavailable' = sending
    ? 'thinking'
    : !enabled || assistantMode === 'unconfigured' || statusError || isQuotaExhausted
    ? 'unavailable'
    : 'ready';

  const brandTitle = isEn ? 'Mirbah Assistant' : 'مساعد مِرباح';
  const brandSubtitle =
    availabilityState === 'thinking'
      ? isEn
        ? 'Analyzing & searching...'
        : 'جاري البحث والتحليل...'
      : availabilityState === 'unavailable'
      ? isQuotaExhausted
        ? isEn
          ? 'Daily limit reached'
          : 'تم بلوغ الحد اليومي'
        : isEn
        ? 'Temporarily unavailable'
        : 'غير متاح حالياً'
      : isEn
      ? 'Available to help'
      : 'متاح لمساعدتك';

  const quickSuggestionChips = isEn
    ? [
        {
          key: 'post',
          label: 'How do I post a listing?',
          onClick: () =>
            void sendMessage(
              'Help me draft a clear livestock listing with breed, age, weight, price, and confirmation steps before publishing.'
            ),
        },
        {
          key: 'prices',
          label: "Today's market prices",
          onClick: () => void sendMessage('كم أسعار النعيمي والحري والنجدي الحالية؟'),
        },
        {
          key: 'compare',
          label: 'Compare breeds',
          onClick: () => void sendMessage('قارن لي بين النعيمي والحري والنجدي للذبح والتربية'),
        },
        {
          key: 'search',
          label: 'Naimi listings in Riyadh',
          onClick: () => void sendMessage('أبي إعلانات نعيمي بالرياض متوفرة حالياً'),
        },
        {
          key: 'camels',
          label: 'Camels, cattle & sires',
          onClick: () => void sendMessage('وش الإعلانات المتوفرة حالياً للإبل والفحول والأبقار؟'),
        },
        {
          key: 'feast',
          label: 'Feast budget calculator',
          onClick: () => handleRouteAction('feast', 'كيف أقدر عدد الذبائح للوليمة؟'),
        },
      ]
    : [
        {
          key: 'post',
          label: 'كيف أضيف إعلاني؟',
          onClick: () =>
            void sendMessage('ساعدني في صياغة إعلان مواشي جديد في مِرباح مع مراجعة التفاصيل قبل النشر'),
        },
        {
          key: 'prices',
          label: 'أسعار السوق اليوم',
          onClick: () => void sendMessage('كم أسعار النعيمي والحري والنجدي الحالية؟'),
        },
        {
          key: 'compare',
          label: 'مقارنة السلالات',
          onClick: () => void sendMessage('قارن لي بين النعيمي والحري والنجدي للذبح والتربية'),
        },
        {
          key: 'search',
          label: 'إعلانات النعيمي',
          onClick: () => void sendMessage('أبي إعلانات نعيمي بالرياض متوفرة حالياً'),
        },
        {
          key: 'camels',
          label: 'إبل وفحول وأبقار',
          onClick: () => void sendMessage('وش الإعلانات المتوفرة حالياً للإبل والفحول والأبقار؟'),
        },
        {
          key: 'feast',
          label: 'حاسبة الولائم',
          onClick: () => handleRouteAction('feast', 'كيف أقدر عدد الذبائح للوليمة؟'),
        },
      ];

  const promptShortcuts = isEn
    ? [
        { label: 'Naimi listings in Riyadh', prompt: 'أبي نعيمي بالرياض' },
        { label: 'Harri & Najdi prices', prompt: 'كم أسعار الحري والنجدي؟' },
        {
          label: 'Open add listing page',
          action: () => handleRouteAction('add', 'كيف أضيف إعلان جديد في مِرباح؟'),
        },
        {
          label: 'Feast budget calculator',
          action: () => handleRouteAction('feast', 'كيف أقدر عدد الذبائح للوليمة؟'),
        },
      ]
    : [
        { label: 'إعلانات النعيمي في الرياض', prompt: 'أبي نعيمي بالرياض' },
        { label: 'أسعار الحري والنجدي اليوم', prompt: 'كم أسعار الحري والنجدي؟' },
        {
          label: 'الانتقال لصفحة إضافة إعلان',
          action: () => handleRouteAction('add', 'كيف أضيف إعلان جديد في مِرباح؟'),
        },
        {
          label: 'حاسبة ميزانية الولائم والذبائح',
          action: () => handleRouteAction('feast', 'كيف أقدر عدد الذبائح للوليمة؟'),
        },
      ];

  const showCharCounter = input.length >= Math.floor(maxMessageLength * 0.7);
  const bottomLauncherOffset =
    offsetForBottomBar === 'detail'
      ? 'bottom-[calc(4.85rem+env(safe-area-inset-bottom))] lg:bottom-6'
      : offsetForBottomBar
      ? 'bottom-[calc(4.85rem+env(safe-area-inset-bottom))] md:bottom-6'
      : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))] sm:bottom-6';

  const lastAssistantIndex = messages.reduce(
    (lastIdx, m, idx) => (m.role === 'assistant' ? idx : lastIdx),
    -1
  );
  const useExpandedSidebar = expanded && isDesktopMd;

  return (
    <MotionConfig reducedMotion="user">
      {/* Minimized Floating Pill */}
      <AnimatePresence>
        {open && minimized && (
          <motion.div
            key="ai-minimized-pill"
            dir={dir}
            data-testid="ai-minimized-pill"
            initial={{ opacity: 0, y: 14, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className={`fixed right-4 sm:right-6 z-40 flex items-center gap-2 rounded-full bg-[#3D2E20] text-white border border-[#C79A54]/45 shadow-[0_12px_30px_rgba(61,46,32,0.35)] px-3 py-1.5 ${bottomLauncherOffset}`}
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleRestoreFromMinimized}
              data-testid="ai-minimized-restore"
              className="flex items-center gap-2 text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54]"
            >
              <AiAssistantIcon animated className="w-7 h-7 shrink-0" />
              <span className="max-w-[140px] truncate">{brandTitle}</span>
              {sending && (
                <Loader2 size={13} className="animate-spin text-[#E4D1AB]" aria-hidden="true" />
              )}
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={closeAssistant}
              aria-label={isEn ? 'Close assistant' : 'إغلاق المساعد'}
              className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X size={13} aria-hidden="true" />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating AI Assistant Launcher Button & Once-Per-Session Welcome Tooltip */}
      <AnimatePresence>
        {!open && (
          <motion.div
            key="ai-floating-launcher-wrap"
            dir={dir}
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.86 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className={`fixed right-4 sm:right-6 z-40 ${bottomLauncherOffset}`}
          >
            <AnimatePresence>
              {welcomeTooltipVisible && (
                <motion.div
                  key="ai-welcome-tooltip"
                  role="region"
                  aria-label={isEn ? 'Assistant welcome tip' : 'رسالة ترحيب مساعد مرباح الذكي'}
                  data-testid="ai-welcome-tooltip"
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  style={{ transformOrigin: 'bottom right' }}
                  onMouseEnter={() => setWelcomeTooltipPaused(true)}
                  onMouseLeave={() => setWelcomeTooltipPaused(false)}
                  onFocusCapture={() => setWelcomeTooltipPaused(true)}
                  onBlurCapture={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setWelcomeTooltipPaused(false);
                    }
                  }}
                  className="absolute bottom-full right-0 mb-3 w-[min(272px,calc(100vw-2rem))] rounded-2xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] text-[#1A140D] dark:text-[#F5EFE4] shadow-[0_16px_38px_-10px_rgba(61,46,32,0.22)] dark:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.65)]"
                >
                  <div className="flex items-start gap-2.5 p-3">
                    <button
                      type="button"
                      onClick={openAssistantFromLauncher}
                      className="flex-1 min-w-0 text-start cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54] rounded-lg"
                    >
                      <p className="font-display text-[13px] font-extrabold text-[#1A140D] dark:text-[#F5EFE4] leading-snug">
                        {isEn ? 'Mirbah Smart Assistant' : 'مساعد مرباح الذكي'}
                      </p>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#5C5348] dark:text-[#CBBCA4]">
                        {isEn
                          ? 'How can I help? Ask about breeds, prices, or listings.'
                          : 'كيف أقدر أساعدك؟ اسألني عن السلالات والأسعار والإعلانات.'}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={dismissWelcomeTooltip}
                      aria-label={isEn ? 'Dismiss tip' : 'إغلاق التلميح'}
                      data-testid="ai-welcome-tooltip-dismiss"
                      className="w-6 h-6 rounded-lg text-[#5C5348] dark:text-[#CBBCA4] hover:text-[#1A140D] dark:hover:text-[#F5EFE4] hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-[5px] right-[20px] h-2.5 w-2.5 rotate-45 border-b border-r border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810]"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              ref={launcherRef}
              type="button"
              onClick={openAssistantFromLauncher}
              whileTap={{ scale: 0.96 }}
              aria-label={
                isEn
                  ? 'Mirbah Smart Assistant — How can I help you?'
                  : 'مساعد مرباح الذكي — كيف أقدر أساعدك؟'
              }
              aria-haspopup="dialog"
              aria-expanded={open}
              title={isEn ? 'Mirbah Smart Assistant' : 'مساعد مرباح الذكي'}
              data-testid="ai-assistant-launcher"
              className="ai-launcher-shell group cursor-pointer focus-visible:outline-none"
            >
              {/* Pill backdrop revealed smoothly toward the left on hover/focus (leaves icon with ONLY ONE gold circle) */}
              <span aria-hidden="true" className="ai-launcher-pill-bg" />

              {/* Circular icon with ambient golden halo, pulse ring, and floating breath */}
              <span className="relative z-10 flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full">
                <span
                  aria-hidden="true"
                  className="ai-launcher-ring pointer-events-none absolute inset-0 rounded-full border-[1.5px] border-[#C79A54]/70"
                />
                <span
                  aria-hidden="true"
                  className="ai-launcher-halo pointer-events-none absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(199,154,84,0.52)_0%,rgba(61,46,32,0.24)_46%,rgba(61,46,32,0)_72%)]"
                />
                <span className="ai-launcher-breathe relative z-10 flex h-[52px] w-[52px] items-center justify-center">
                  <AiAssistantIcon animated className="h-[52px] w-[52px] drop-shadow-[0_8px_18px_rgba(61,46,32,0.34)]" />
                </span>
              </span>

              {/* Smooth leftward pill text reveal on hover */}
              <span className="ai-launcher-label-wrap">
                <span className="ai-launcher-label-inner">
                  <span className="ai-launcher-label-copy flex flex-col justify-center text-start leading-tight">
                    <span className="font-display text-[13px] font-extrabold text-white">
                      {isEn ? 'Mirbah Smart Assistant' : 'مساعد مرباح الذكي'}
                    </span>
                    <span className="text-[11px] font-medium text-[#E4D1AB]">
                      {isEn ? 'How can I help you?' : 'كيف أقدر أساعدك؟'}
                    </span>
                  </span>
                </span>
              </span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Assistant Full-Height Side Drawer */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && !minimized && (
              <>
                <motion.div
                  key="ai-dialog-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="fixed inset-0 z-[110] bg-black/35 backdrop-blur-[1.5px]"
                  onClick={closeAssistant}
                  aria-hidden="true"
                />

                <motion.section
                  key="ai-assistant-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-label={brandTitle}
                  data-testid="ai-assistant-dialog"
                  dir={dir}
                  tabIndex={-1}
                  initial={{ opacity: 0, x: 48 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 48 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.85 }}
                  style={{
                    ...(!isDesktopMd && mobileViewportHeight
                      ? { height: `${mobileViewportHeight}px` }
                      : {}),
                  }}
                  className={`fixed inset-y-0 right-0 z-[111] flex flex-col h-dvh bg-[#FBFAF8] dark:bg-[#16100A] text-[#1A140D] dark:text-[#F5EFE4] shadow-[-16px_0_48px_-12px_rgba(26,20,13,0.28)] md:border-s md:border-[#E7E2DB] dark:md:border-[#3E2E1E] overflow-hidden focus:outline-none transition-[width,max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                    expanded
                      ? 'w-full md:w-[min(860px,calc(100vw-3rem))] md:max-w-[calc(100vw-3rem)]'
                      : 'w-full sm:w-[430px] md:w-[450px] md:max-w-[calc(100vw-2rem)]'
                  }`}
                >
                  {/* Saudi Heritage Espresso & Gold Branded Header */}
                  <header
                    data-testid="ai-assistant-header"
                    className="relative shrink-0 bg-gradient-to-b from-[#3D2E20] to-[#312418] dark:from-[#261C12] dark:to-[#1C140C] border-b border-[#C79A54]/35 px-4 sm:px-5 pt-[max(0.8rem,env(safe-area-inset-top))] pb-3 md:py-0 md:h-[68px] flex items-center text-white"
                  >
                    <div className="flex w-full items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <AiAssistantIcon animated className="w-10 h-10 shrink-0" />
                        <div className="min-w-0">
                          <h2 className="font-display text-[15.5px] font-extrabold text-white leading-tight truncate">
                            {brandTitle}
                          </h2>
                          <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-medium text-[#E6C891] leading-snug truncate">
                            <span
                              aria-hidden="true"
                              data-testid="ai-availability-indicator"
                              className="relative inline-flex h-2 w-2 shrink-0 items-center justify-center"
                            >
                              {availabilityState !== 'unavailable' && (
                                <span
                                  className={`ai-status-pulse absolute inset-0 rounded-full ${
                                    availabilityState === 'thinking'
                                      ? 'bg-[#E6C891]'
                                      : 'bg-emerald-400'
                                  }`}
                                />
                              )}
                              <span
                                className={`relative h-1.5 w-1.5 rounded-full ${
                                  availabilityState === 'thinking'
                                    ? 'bg-[#E6C891]'
                                    : availabilityState === 'unavailable'
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400'
                                }`}
                              />
                            </span>
                            <span className="truncate">{brandSubtitle}</span>
                          </p>
                        </div>
                      </div>

                      {/* Header Controls: History, Settings, Expand, New, Minimize, Circular Close */}
                      <div className="flex items-center gap-1 shrink-0">
                        <HeaderTooltip label={isEn ? 'Conversation history' : 'سجل المحادثات'}>
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.07 }}
                            whileTap={{ scale: 0.92 }}
                            onClick={() => {
                              setHistoryOpen((prev) => !prev);
                              setHeaderMenuOpen(false);
                            }}
                            aria-label={isEn ? 'Conversation history' : 'سجل المحادثات'}
                            aria-pressed={historyOpen}
                            data-testid="ai-header-history"
                            className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54] ${
                              historyOpen
                                ? 'bg-white/20 text-[#E4D1AB]'
                                : 'text-white/85 hover:text-white hover:bg-white/12'
                            }`}
                          >
                            <History size={16} strokeWidth={1.85} aria-hidden="true" />
                          </motion.button>
                        </HeaderTooltip>

                        <HeaderTooltip
                          label={
                            expanded
                              ? isEn
                                ? 'Standard width'
                                : 'العرض الافتراضي'
                              : isEn
                              ? 'Expand width'
                              : 'توسيع العرض'
                          }
                        >
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.07 }}
                            whileTap={{ scale: 0.92 }}
                            onClick={() => setExpanded((prev) => !prev)}
                            aria-label={
                              expanded
                                ? isEn
                                  ? 'Exit expanded width'
                                  : 'إنهاء التوسيع'
                                : isEn
                                ? 'Expand assistant'
                                : 'تكبير النافذة'
                            }
                            data-testid="ai-header-expand"
                            className="hidden md:flex w-8 h-8 rounded-full text-white/85 hover:text-white hover:bg-white/12 items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                          >
                            {expanded ? (
                              <Minimize2 size={15} strokeWidth={1.9} aria-hidden="true" />
                            ) : (
                              <Maximize2 size={15} strokeWidth={1.9} aria-hidden="true" />
                            )}
                          </motion.button>
                        </HeaderTooltip>

                        <HeaderTooltip label={isEn ? 'New conversation' : 'محادثة جديدة'}>
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.07 }}
                            whileTap={{ scale: 0.92 }}
                            onClick={handleNewConversation}
                            disabled={sending && messages.length === 0}
                            aria-label={isEn ? 'New conversation' : 'محادثة جديدة'}
                            data-testid="ai-header-new"
                            className="hidden sm:flex w-8 h-8 rounded-full text-white/85 hover:text-white hover:bg-white/12 disabled:opacity-40 items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                          >
                            <SquarePen size={16} strokeWidth={1.85} aria-hidden="true" />
                          </motion.button>
                        </HeaderTooltip>

                        {/* Compact Overflow Menu for Smaller Screens */}
                        <div className="relative sm:hidden">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => setHeaderMenuOpen((prev) => !prev)}
                            aria-label={isEn ? 'More options' : 'خيارات إضافية'}
                            data-testid="ai-header-more"
                            className="w-8 h-8 rounded-full text-white/85 hover:text-white hover:bg-white/12 flex items-center justify-center cursor-pointer"
                          >
                            <MoreVertical size={17} aria-hidden="true" />
                          </motion.button>

                          <AnimatePresence>
                            {headerMenuOpen && (
                              <motion.div
                                initial={{ opacity: 0, y: -4, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                                className="absolute end-0 top-full mt-1.5 w-44 rounded-xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] text-[#1A140D] dark:text-[#F5EFE4] shadow-xl overflow-hidden z-40"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setHistoryOpen((prev) => !prev);
                                    setHeaderMenuOpen(false);
                                  }}
                                  className="w-full px-3 py-2.5 text-xs font-semibold flex items-center gap-2 hover:bg-[#FAF5EB] dark:hover:bg-[#2C2015] cursor-pointer"
                                >
                                  <History size={14} className="text-[#7A582B] dark:text-[#E6C891]" aria-hidden="true" />
                                  <span>{isEn ? 'Conversation history' : 'سجل المحادثات'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleNewConversation}
                                  className="w-full px-3 py-2.5 text-xs font-semibold flex items-center gap-2 hover:bg-[#FAF5EB] dark:hover:bg-[#2C2015] border-t border-[#E7E2DB]/70 dark:border-[#3E2E1E] cursor-pointer"
                                >
                                  <SquarePen size={14} className="text-[#7A582B] dark:text-[#E6C891]" aria-hidden="true" />
                                  <span>{isEn ? 'New conversation' : 'محادثة جديدة'}</span>
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <HeaderTooltip label={isEn ? 'Minimize' : 'تصغير'}>
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.07 }}
                            whileTap={{ scale: 0.92 }}
                            onClick={handleMinimize}
                            aria-label={isEn ? 'Minimize assistant' : 'تصغير المساعد'}
                            data-testid="ai-header-minimize"
                            className="w-8 h-8 rounded-full text-white/85 hover:text-white hover:bg-white/12 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                          >
                            <Minus size={17} strokeWidth={1.9} aria-hidden="true" />
                          </motion.button>
                        </HeaderTooltip>

                        <HeaderTooltip label={isEn ? 'Close' : 'إغلاق'} alignEnd>
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.07 }}
                            whileTap={{ scale: 0.92 }}
                            onClick={closeAssistant}
                            aria-label={isEn ? 'Close assistant' : 'إغلاق المساعد'}
                            data-testid="ai-header-close"
                            className="ms-0.5 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                          >
                            <X size={17} strokeWidth={2} aria-hidden="true" />
                          </motion.button>
                        </HeaderTooltip>
                      </div>
                    </div>
                  </header>

                  {/* Main Workspace: Optional Collapsible History Sidebar (Expanded Desktop) + Chat Column */}
                  <div className="relative flex-1 min-h-0 flex overflow-hidden">
                    {useExpandedSidebar && (
                      <AiConversationDrawer
                        variant="sidebar"
                        open={historyOpen}
                        isEn={isEn}
                        conversations={conversations}
                        loading={conversationsLoading}
                        activeConversationId={conversationId}
                        searchQuery={historySearch}
                        onSearchChange={setHistorySearch}
                        onSelect={(id) => void restoreConversation(id)}
                        onNewConversation={handleNewConversation}
                        onRename={async (id, title) => {
                          const res = await api.renameAiConversation(id, title);
                          setConversations((prev) =>
                            prev.map((c) => (c.id === id ? res.conversation : c))
                          );
                        }}
                        onDelete={async (id) => {
                          await api.deleteAiConversation(id);
                          setConversations((prev) => prev.filter((c) => c.id !== id));
                          if (conversationId === id) {
                            handleNewConversation();
                          }
                        }}
                        onClose={() => setHistoryOpen(false)}
                      />
                    )}

                    {/* Main Chat Column (Scrollable Body + Fixed Composer) */}
                    <div className="relative flex-1 min-w-0 min-h-0 flex flex-col">
                      <div className="relative flex-1 min-h-0 flex flex-col">
                        {/* Scrollable Chat / Welcome Body */}
                        <div
                        ref={bodyRef}
                        onScroll={handleBodyScroll}
                        data-testid="ai-assistant-body"
                        className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden souq-thin-scrollbar ${
                          expanded ? 'px-5 pt-5 pb-4 md:px-8 md:pt-6 md:pb-5' : 'px-4 pt-5 pb-4 sm:px-5'
                        }`}
                        aria-live="polite"
                      >
                        {messages.length === 0 ? (
                          <div
                            className={`mx-auto flex min-h-full w-full flex-col justify-between gap-5 ${
                              expanded ? 'max-w-[760px]' : ''
                            }`}
                          >
                            {/* Elevated Welcome Card */}
                            <motion.div
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                              data-testid="ai-welcome-bubble"
                              className="w-full rounded-2xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] p-4 sm:p-5 text-[13.5px] leading-[1.75] text-[#3D2E20] dark:text-[#E8DFD1] shadow-[0_8px_24px_-14px_rgba(61,46,32,0.14)]"
                            >
                              <div className="flex items-center gap-3 pb-3 mb-3 border-b border-[#E7E2DB]/80 dark:border-[#3E2E1E]">
                                <AiAssistantIcon animated className="w-10 h-10 shrink-0" />
                                <div className="min-w-0">
                                  <p className="font-display text-[15px] font-extrabold text-[#7A582B] dark:text-[#E6C891] leading-snug">
                                    {isEn ? 'Welcome to Mirbah 👋' : 'حيّاك الله في مِرباح 👋'}
                                  </p>
                                  <p className="text-[11.5px] font-medium text-[#5C5348] dark:text-[#CBBCA4]">
                                    {isEn
                                      ? 'Your smart livestock market advisor'
                                      : 'مستشارك الذكي لأسواق المواشي والسلالات'}
                                  </p>
                                </div>
                              </div>
                              {isEn ? (
                                <>
                                  <p>
                                    I&apos;m Mirbah Smart Assistant — I can help you with livestock breeds, today&apos;s market prices, verified listings, and drafting your ad from live marketplace data.
                                  </p>
                                  <p className="mt-1.5 font-bold text-[#1A140D] dark:text-[#F5EFE4]">
                                    Go ahead and ask your question.
                                  </p>
                                </>
                              ) : (
                                <>
                                  <p>
                                    أنا مساعد مِرباح الذكي، أجاوبك عن المواشي والسلالات، وأسعار السوق اليوم، والإعلانات الموثقة، وصياغة إعلانك، من بيانات السوق الفعلية.
                                  </p>
                                  <p className="mt-1.5 font-bold text-[#1A140D] dark:text-[#F5EFE4]">
                                    تفضل بسؤالك أو اختر من الاقتراحات بالأسفل.
                                  </p>
                                </>
                              )}
                            </motion.div>

                            {/* Quick Suggestion Cards */}
                            <div className="mt-auto space-y-2.5 pt-2">
                              <p className="px-0.5 text-[11.5px] font-bold text-[#5C5348] dark:text-[#CBBCA4]">
                                {isEn ? 'Suggested starters' : 'ابدأ بسؤال سريع'}
                              </p>
                              <div
                                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                                role="group"
                                aria-label={isEn ? 'Quick assistant suggestions' : 'اقتراحات سريعة'}
                                data-testid="ai-quick-actions-grid"
                              >
                                {quickSuggestionChips.map(({ key, label, onClick }, chipIdx) => (
                                  <motion.button
                                    key={key}
                                    type="button"
                                    disabled={sending}
                                    onClick={onClick}
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{
                                      duration: 0.22,
                                      delay: 0.08 + chipIdx * 0.035,
                                      ease: [0.16, 1, 0.3, 1],
                                    }}
                                    whileHover={{ y: -1.5 }}
                                    whileTap={{ scale: 0.98 }}
                                    data-testid={`ai-quick-card-${key}`}
                                    className="group flex items-center justify-between gap-2 rounded-xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] hover:border-[#C79A54] hover:bg-[#FAF5EB] dark:hover:border-[#C79A54]/70 dark:hover:bg-[#2C2015] px-3.5 py-2.5 text-start text-[12.5px] font-semibold text-[#1A140D] dark:text-[#F5EFE4] shadow-[0_2px_10px_-6px_rgba(61,46,32,0.12)] transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                                  >
                                    <span className="min-w-0 leading-snug">{label}</span>
                                    <ListingArrow
                                      size={14}
                                      aria-hidden="true"
                                      className="shrink-0 text-[#7A582B] dark:text-[#E6C891] opacity-70 group-hover:opacity-100 transition-opacity"
                                    />
                                  </motion.button>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={
                              expanded
                                ? 'mx-auto w-full max-w-[760px] space-y-4 pb-1'
                                : 'space-y-3.5'
                            }
                          >
                          {messages.map((msg, idx) => {
                            const isLastAssistant = idx === lastAssistantIndex;
                            const isSpeakingThis = voice.playingMessageId === msg.id;
                            const isLoadingSpeechThis = voice.ttsLoadingId === msg.id;

                            return (
                              <motion.div
                                key={msg.id}
                                initial={{ opacity: 0, y: 10, scale: 0.985 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                                className="space-y-2"
                              >
                                {msg.role === 'user' ? (
                                  <div className="flex flex-col items-end gap-1.5">
                                    {msg.attachments && msg.attachments.length > 0 && (
                                      <div className="flex flex-wrap justify-end gap-1.5 max-w-[85%]">
                                        {msg.attachments.map((att) =>
                                          att.kind === 'image' ? (
                                            <div
                                              key={att.id}
                                              className="w-20 h-20 rounded-xl overflow-hidden border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810]"
                                            >
                                              <img
                                                src={att.url}
                                                alt={att.name}
                                                className="w-full h-full object-cover"
                                              />
                                            </div>
                                          ) : (
                                            <div
                                              key={att.id}
                                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] px-2.5 py-1.5 text-[11px] font-semibold text-[#1A140D] dark:text-[#F5EFE4]"
                                            >
                                              <FileText size={13} className="text-[#7A582B] dark:text-[#E6C891]" aria-hidden="true" />
                                              <span className="max-w-[140px] truncate">{att.name}</span>
                                            </div>
                                          )
                                        )}
                                      </div>
                                    )}

                                    <div className="max-w-[85%] rounded-2xl rounded-ee-md bg-[#3D2E20] dark:bg-[#6D4E2B] dark:border dark:border-[#C79A54]/25 px-4 py-2.5 text-[13.5px] text-white whitespace-pre-wrap leading-relaxed break-words [overflow-wrap:anywhere] shadow-[0_6px_16px_-8px_rgba(61,46,32,0.35)]">
                                      {msg.content}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    <div className="flex items-start gap-2.5">
                                      <AiAssistantIcon
                                        animated={Boolean(msg.isStreaming)}
                                        className="w-8 h-8 shrink-0 mt-0.5"
                                      />
                                      <div
                                        className={`flex-1 min-w-0 rounded-2xl rounded-es-md px-4 py-2.5 text-[13.5px] leading-relaxed break-words [overflow-wrap:anywhere] ${
                                          msg.isError
                                            ? 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-100 border border-red-200 dark:border-red-800/70'
                                            : 'bg-white dark:bg-[#211810] border border-[#E7E2DB] dark:border-[#3E2E1E] text-[#1A140D] dark:text-[#F5EFE4] shadow-[0_4px_14px_-8px_rgba(61,46,32,0.08)]'
                                        }`}
                                      >
                                        {msg.isStreaming && !msg.content ? (
                                          <div
                                            data-testid="ai-thinking-indicator"
                                            className="flex items-center gap-2.5 py-0.5"
                                            aria-label={isEn ? 'Thinking' : 'جاري التفكير'}
                                          >
                                            <span className="flex items-center gap-1" aria-hidden="true">
                                              <span
                                                className="ai-thinking-dot h-2 w-2 rounded-full bg-[#7A582B] dark:bg-[#E6C891]"
                                                style={{ animationDelay: '0ms' }}
                                              />
                                              <span
                                                className="ai-thinking-dot h-2 w-2 rounded-full bg-[#7A582B]/75 dark:bg-[#E6C891]/80"
                                                style={{ animationDelay: '160ms' }}
                                              />
                                              <span
                                                className="ai-thinking-dot h-2 w-2 rounded-full bg-[#7A582B] dark:bg-[#E6C891]"
                                                style={{ animationDelay: '320ms' }}
                                              />
                                            </span>
                                            <span className="ai-thinking-shimmer text-[12px] font-semibold text-[#7A582B] dark:text-[#E6C891]">
                                              {isEn ? 'Searching & analyzing...' : 'جاري البحث والتحليل...'}
                                            </span>
                                          </div>
                                        ) : msg.isError ? (
                                          <p className="whitespace-pre-wrap">{msg.content}</p>
                                        ) : (
                                          <div>
                                            <SafeMarkdown content={msg.content} />
                                            {msg.isStreaming && (
                                              <span
                                                aria-hidden="true"
                                                className="inline-block w-1.5 h-3.5 ms-1 align-middle bg-[#7A582B] dark:bg-[#E6C891] animate-pulse"
                                              />
                                            )}
                                          </div>
                                        )}

                                        {msg.interrupted && !msg.isError && (
                                          <p className="mt-1.5 text-[10.5px] font-medium text-[#5C5348] dark:text-[#CBBCA4]">
                                            {isEn ? 'Stopped by user' : 'تم إيقاف التوليد'}
                                          </p>
                                        )}

                                        {msg.isError && msg.retryPrompt !== undefined && (
                                          <div className="mt-2">
                                            <motion.button
                                              type="button"
                                              whileTap={{ scale: 0.96 }}
                                              disabled={sending}
                                              onClick={() =>
                                                void sendMessage(msg.retryPrompt!, {
                                                  overrideAttachmentIds: msg.retryAttachmentIds,
                                                })
                                              }
                                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#241A11] border border-red-200 dark:border-red-800 text-xs font-semibold text-red-800 dark:text-red-200 hover:bg-red-100/70 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                            >
                                              <RotateCcw size={12} aria-hidden="true" />
                                              <span>{isEn ? 'Try again' : 'إعادة المحاولة'}</span>
                                            </motion.button>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {/* Real Marketplace Stats Summary Card */}
                                    {msg.stats && msg.stats.count > 0 && (
                                      <motion.div
                                        initial={{ opacity: 0, y: 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                                        data-testid="ai-market-stats-card"
                                        className="ms-10 rounded-xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-[#F7F3EC] dark:bg-[#211810] p-2.5 text-xs"
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-1.5">
                                          <span className="font-display font-bold text-[#1A140D] dark:text-[#F5EFE4] flex items-center gap-1.5">
                                            <TrendingUp size={13} className="text-[#7A582B] dark:text-[#E6C891]" aria-hidden="true" />
                                            <span>
                                              {isEn ? 'Live Market Stats' : 'إحصائيات السوق الفعلية'}
                                              {msg.stats.breedName ? ` · ${msg.stats.breedName}` : ''}
                                              {msg.stats.regionName ? ` (${msg.stats.regionName})` : ''}
                                            </span>
                                          </span>
                                          <span className="text-[11px] font-semibold text-[#5C5348] dark:text-[#E6C891]">
                                            {isEn ? `${msg.stats.count} listings` : `${msg.stats.count} إعلان`}
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-1.5 text-center">
                                          <div className="rounded-lg bg-white dark:bg-[#16100A] px-2 py-1 border border-[#E7E2DB]/80 dark:border-[#3E2E1E]">
                                            <span className="block text-[10px] text-[#5C5348] dark:text-[#CBBCA4]">
                                              {isEn ? 'Min' : 'الأدنى'}
                                            </span>
                                            <span className="font-bold text-[#1A140D] dark:text-[#E6C891] tabular-nums">
                                              {formatPriceSar(msg.stats.minPrice)}
                                            </span>
                                          </div>
                                          <div className="rounded-lg bg-white dark:bg-[#16100A] px-2 py-1 border border-[#E7E2DB]/80 dark:border-[#3E2E1E]">
                                            <span className="block text-[10px] text-[#5C5348] dark:text-[#CBBCA4]">
                                              {isEn ? 'Avg' : 'المتوسط'}
                                            </span>
                                            <span className="font-bold text-[#1A140D] dark:text-[#E6C891] tabular-nums">
                                              {formatPriceSar(msg.stats.avgPrice)}
                                            </span>
                                          </div>
                                          <div className="rounded-lg bg-white dark:bg-[#16100A] px-2 py-1 border border-[#E7E2DB]/80 dark:border-[#3E2E1E]">
                                            <span className="block text-[10px] text-[#5C5348] dark:text-[#CBBCA4]">
                                              {isEn ? 'Max' : 'الأعلى'}
                                            </span>
                                            <span className="font-bold text-[#1A140D] dark:text-[#E6C891] tabular-nums">
                                              {formatPriceSar(msg.stats.maxPrice)}
                                            </span>
                                          </div>
                                        </div>
                                      </motion.div>
                                    )}

                                    {/* Real Marketplace Listing Cards */}
                                    {msg.cards && msg.cards.length > 0 && (
                                      <div className="space-y-2 ps-10" data-testid="ai-listing-cards">
                                        {msg.cards.map((card, cardIndex) => {
                                          const metaParts = [card.categoryName, card.breedName, card.city]
                                            .filter(Boolean)
                                            .join(' · ');
                                          return (
                                            <motion.button
                                              key={card.id}
                                              type="button"
                                              initial={{ opacity: 0, y: 8 }}
                                              animate={{ opacity: 1, y: 0 }}
                                              transition={{
                                                duration: 0.24,
                                                delay: Math.min(cardIndex * 0.055, 0.25),
                                                ease: [0.16, 1, 0.3, 1],
                                              }}
                                              whileHover={{ y: -1.5 }}
                                              whileTap={{ scale: 0.99 }}
                                              onClick={() => handleCardClick(card.id)}
                                              data-testid={`ai-listing-card-${card.id}`}
                                              className="group w-full flex items-center gap-3 rounded-xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] hover:border-[#C79A54] hover:shadow-[0_10px_22px_-12px_rgba(61,46,32,0.18)] p-2.5 transition-[border-color,box-shadow] duration-200 cursor-pointer text-start focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                                            >
                                              {card.imageUrl && (
                                                <div className="relative h-13 w-13 shrink-0 overflow-hidden rounded-lg bg-[#F7F3EC] dark:bg-[#16100A]">
                                                  <SafeImage
                                                    src={card.imageUrl}
                                                    alt={card.title}
                                                    width={52}
                                                    height={52}
                                                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                                  />
                                                </div>
                                              )}

                                              <div className="flex-1 min-w-0 space-y-0.5">
                                                <div className="flex items-center gap-1">
                                                  <p className="font-display text-[13px] font-bold text-[#1A140D] dark:text-[#F5EFE4] truncate">
                                                    {card.title}
                                                  </p>
                                                  {card.sellerVerified && (
                                                    <ShieldCheck
                                                      size={13}
                                                      className="text-emerald-700 dark:text-emerald-400 shrink-0"
                                                      aria-label={isEn ? 'Verified breeder' : 'مربي موثق'}
                                                    />
                                                  )}
                                                </div>

                                                {metaParts && (
                                                  <p className="text-[11px] text-[#5C5348] dark:text-[#CBBCA4] truncate">
                                                    {metaParts}
                                                  </p>
                                                )}

                                                <p className="text-xs font-extrabold text-[#1A140D] dark:text-[#E6C891] tabular-nums">
                                                  {formatPriceSar(card.priceAmount)}
                                                </p>
                                              </div>

                                              <span className="shrink-0 inline-flex items-center gap-0.5 text-xs font-bold text-[#7A582B] dark:text-[#E6C891] whitespace-nowrap">
                                                <span className="group-hover:underline">
                                                  {isEn ? 'View' : 'عرض'}
                                                </span>
                                                <ListingArrow
                                                  size={12}
                                                  aria-hidden="true"
                                                  className={`transition-transform duration-150 ${
                                                    isRtl
                                                      ? 'group-hover:-translate-x-0.5'
                                                      : 'group-hover:translate-x-0.5'
                                                  }`}
                                                />
                                              </span>
                                            </motion.button>
                                          );
                                        })}
                                      </div>
                                    )}

                                    {/* Assistant Message Action Toolbar */}
                                    {!msg.isStreaming && !msg.isError && msg.content && (
                                      <div className="ps-10 flex items-center gap-1 text-[#5C5348] dark:text-[#CBBCA4]">
                                        <motion.button
                                          type="button"
                                          whileTap={{ scale: 0.92 }}
                                          onClick={() => void handleCopyMessage(msg.id, msg.content)}
                                          aria-label={isEn ? 'Copy response' : 'نسخ الرد'}
                                          title={isEn ? 'Copy' : 'نسخ'}
                                          data-testid={`ai-msg-copy-${msg.id}`}
                                          className="h-7 px-2 rounded-lg hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015] hover:text-[#1A140D] dark:hover:text-[#F5EFE4] inline-flex items-center gap-1 text-[11px] transition-colors cursor-pointer"
                                        >
                                          <AnimatePresence mode="wait" initial={false}>
                                            {copiedId === msg.id ? (
                                              <motion.span
                                                key="copied"
                                                initial={{ opacity: 0, scale: 0.85 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                exit={{ opacity: 0, scale: 0.85 }}
                                                transition={{ duration: 0.14 }}
                                                className="inline-flex items-center gap-1"
                                              >
                                                <Check
                                                  size={12}
                                                  className="text-[#7A582B] dark:text-[#E6C891]"
                                                  aria-hidden="true"
                                                />
                                                <span className="text-[#7A582B] dark:text-[#E6C891] font-semibold">
                                                  {isEn ? 'Copied' : 'تم النسخ'}
                                                </span>
                                              </motion.span>
                                            ) : (
                                              <motion.span
                                                key="copy"
                                                initial={{ opacity: 0, scale: 0.85 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                exit={{ opacity: 0, scale: 0.85 }}
                                                transition={{ duration: 0.14 }}
                                                className="inline-flex items-center"
                                              >
                                                <Copy size={12} aria-hidden="true" />
                                              </motion.span>
                                            )}
                                          </AnimatePresence>
                                        </motion.button>

                                        <motion.button
                                          type="button"
                                          whileTap={{ scale: 0.88 }}
                                          onClick={() => void voice.toggleSpeak(msg.id, msg.content)}
                                          aria-label={
                                            isSpeakingThis
                                              ? isEn
                                                ? 'Stop reading aloud'
                                                : 'إيقاف القراءة'
                                              : isEn
                                              ? 'Read response aloud'
                                              : 'قراءة الرد صوتياً'
                                          }
                                          title={
                                            isSpeakingThis
                                              ? isEn
                                                ? 'Stop'
                                                : 'إيقاف'
                                              : isEn
                                              ? 'Read aloud'
                                              : 'استماع'
                                          }
                                          data-testid={`ai-msg-tts-${msg.id}`}
                                          className={`h-7 w-7 rounded-lg hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015] flex items-center justify-center transition-colors cursor-pointer ${
                                            isSpeakingThis
                                              ? 'text-[#7A582B] dark:text-[#E6C891] bg-[#FAF5EB] dark:bg-[#2C2015]'
                                              : 'hover:text-[#1A140D] dark:hover:text-[#F5EFE4]'
                                          }`}
                                        >
                                          {isLoadingSpeechThis ? (
                                            <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                                          ) : isSpeakingThis ? (
                                            <VolumeX size={13} aria-hidden="true" />
                                          ) : (
                                            <Volume2 size={13} aria-hidden="true" />
                                          )}
                                        </motion.button>

                                        {isLastAssistant && (
                                          <motion.button
                                            type="button"
                                            whileHover={{ rotate: 45 }}
                                            whileTap={{ scale: 0.88, rotate: 180 }}
                                            disabled={sending}
                                            onClick={handleRegenerate}
                                            aria-label={isEn ? 'Regenerate response' : 'إعادة توليد الرد'}
                                            title={isEn ? 'Regenerate' : 'إعادة التوليد'}
                                            data-testid="ai-msg-regenerate"
                                            className="h-7 w-7 rounded-lg hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015] hover:text-[#1A140D] dark:hover:text-[#F5EFE4] disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
                                          >
                                            <RefreshCw size={12} aria-hidden="true" />
                                          </motion.button>
                                        )}

                                        <div className="flex items-center gap-0.5 ms-1">
                                          <motion.button
                                            type="button"
                                            whileTap={{ scale: 0.85 }}
                                            onClick={() => void handleFeedback(msg, 'up')}
                                            aria-label={isEn ? 'Helpful response' : 'رد مفيد'}
                                            aria-pressed={msg.feedback === 'up'}
                                            title={isEn ? 'Like' : 'أعجبني'}
                                            data-testid={`ai-msg-like-${msg.id}`}
                                            className={`h-7 w-7 rounded-lg hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015] flex items-center justify-center transition-colors cursor-pointer ${
                                              msg.feedback === 'up'
                                                ? 'text-[#7A582B] dark:text-[#E6C891] bg-[#FAF5EB] dark:bg-[#2C2015]'
                                                : ''
                                            }`}
                                          >
                                            <ThumbsUp size={12} aria-hidden="true" />
                                          </motion.button>
                                          <motion.button
                                            type="button"
                                            whileTap={{ scale: 0.85 }}
                                            onClick={() => void handleFeedback(msg, 'down')}
                                            aria-label={isEn ? 'Unhelpful response' : 'رد غير مفيد'}
                                            aria-pressed={msg.feedback === 'down'}
                                            title={isEn ? 'Dislike' : 'لم يعجبني'}
                                            data-testid={`ai-msg-dislike-${msg.id}`}
                                            className={`h-7 w-7 rounded-lg hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015] flex items-center justify-center transition-colors cursor-pointer ${
                                              msg.feedback === 'down'
                                                ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30'
                                                : ''
                                            }`}
                                          >
                                            <ThumbsDown size={12} aria-hidden="true" />
                                          </motion.button>
                                        </div>
                                      </div>
                                    )}

                                    {/* Dynamic Follow-up Prompt Buttons */}
                                    {!msg.isStreaming &&
                                      msg.suggestedFollowUps &&
                                      msg.suggestedFollowUps.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 ps-10 pt-0.5">
                                          {msg.suggestedFollowUps.map((promptText) => (
                                            <motion.button
                                              key={promptText}
                                              type="button"
                                              whileHover={{ y: -1 }}
                                              whileTap={{ scale: 0.97 }}
                                              disabled={sending}
                                              onClick={() => void sendMessage(promptText)}
                                              className="min-h-[32px] rounded-lg border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] hover:bg-[#FAF5EB] dark:hover:bg-[#2C2015] hover:border-[#C79A54] px-3 py-1 text-xs font-medium text-[#1A140D] dark:text-[#F5EFE4] transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                              {promptText}
                                            </motion.button>
                                          ))}
                                        </div>
                                      )}
                                  </div>
                                )}
                              </motion.div>
                            );
                          })}

                          <div ref={listEndRef} />
                        </div>
                      )}
                    </div>

                    {/* Smart Scroll-to-Bottom Pill */}
                    <AnimatePresence>
                      {showScrollBottom && (!historyOpen || useExpandedSidebar) && (
                        <motion.button
                          type="button"
                          initial={{ opacity: 0, y: 8, scale: 0.85 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.85 }}
                          transition={{ duration: 0.16 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={() => {
                            isNearBottomRef.current = true;
                            setShowScrollBottom(false);
                            listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                          }}
                          aria-label={isEn ? 'Scroll to latest messages' : 'النزول لآخر الرسائل'}
                          className="absolute bottom-3 end-4 md:end-6 z-10 w-8 h-8 rounded-full bg-white dark:bg-[#211810] border border-[#E7E2DB] dark:border-[#3E2E1E] shadow-md text-[#7A582B] dark:text-[#E6C891] flex items-center justify-center hover:border-[#C79A54] cursor-pointer"
                        >
                          <ArrowDown size={15} aria-hidden="true" />
                        </motion.button>
                      )}
                    </AnimatePresence>

                    {/* Conversation History Overlay Drawer (Default View & Mobile) */}
                    {!useExpandedSidebar && (
                      <AiConversationDrawer
                        variant="overlay"
                        open={historyOpen}
                        isEn={isEn}
                        conversations={conversations}
                        loading={conversationsLoading}
                        activeConversationId={conversationId}
                        searchQuery={historySearch}
                        onSearchChange={setHistorySearch}
                        onSelect={(id) => void restoreConversation(id)}
                        onNewConversation={handleNewConversation}
                        onRename={async (id, title) => {
                          const res = await api.renameAiConversation(id, title);
                          setConversations((prev) =>
                            prev.map((c) => (c.id === id ? res.conversation : c))
                          );
                        }}
                        onDelete={async (id) => {
                          await api.deleteAiConversation(id);
                          setConversations((prev) => prev.filter((c) => c.id !== id));
                          if (conversationId === id) {
                            handleNewConversation();
                          }
                        }}
                        onClose={() => setHistoryOpen(false)}
                      />
                    )}
                      </div>

                    {/* Fixed Bottom Composer & Footer (Full Side Drawer Width) */}
                    <form
                      onSubmit={handleSubmit}
                      data-testid="ai-assistant-footer"
                      className={`relative shrink-0 border-t border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
                        expanded ? 'px-5 md:px-8 md:pb-3.5' : 'px-4 sm:px-5'
                      }`}
                    >
                      <div className={expanded ? 'relative mx-auto w-full max-w-[760px]' : 'relative w-full'}>
                {/* Hidden File Inputs */}
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  data-testid="ai-file-input-image"
                  onChange={(e) => {
                    if (e.target.files) void handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  data-testid="ai-file-input-camera"
                  onChange={(e) => {
                    if (e.target.files) void handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  className="hidden"
                  data-testid="ai-file-input-pdf"
                  onChange={(e) => {
                    if (e.target.files) void handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                {/* Settings & Quick Prompts Popover */}
                <AnimatePresence>
                  {showQuickPrompts && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      data-testid="ai-settings-popover"
                      className="absolute bottom-full inset-x-0 mb-2 rounded-2xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] shadow-xl overflow-hidden z-20"
                    >
                      <div className="px-4 py-2.5 bg-[#FBFAF8] dark:bg-[#1B130C] border-b border-[#E7E2DB] dark:border-[#3E2E1E] space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-extrabold text-[#1A140D] dark:text-[#F5EFE4]">
                            {isEn ? 'Assistant Settings' : 'إعدادات المساعد'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowQuickPrompts(false)}
                            aria-label={isEn ? 'Close settings' : 'إغلاق الإعدادات'}
                            className="w-6 h-6 rounded-lg text-[#5C5348] dark:text-[#CBBCA4] hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </div>

                        {/* Auto-read toggle */}
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold text-[#1A140D] dark:text-[#F5EFE4]">
                            {isEn ? 'Auto-read responses' : 'قراءة الردود تلقائياً'}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={aiSettings.autoRead}
                            data-testid="ai-setting-autoread"
                            onClick={() =>
                              setAiSettings((prev) => ({ ...prev, autoRead: !prev.autoRead }))
                            }
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                              aiSettings.autoRead
                                ? 'bg-[#3D2E20] dark:bg-[#C79A54]'
                                : 'bg-[#E7E2DB] dark:bg-[#3E2E1E]'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                aiSettings.autoRead
                                  ? isRtl
                                    ? '-translate-x-4.5'
                                    : 'translate-x-4.5'
                                  : isRtl
                                  ? '-translate-x-1'
                                  : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>

                        {/* Voice recognition language selector */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1A140D] dark:text-[#F5EFE4]">
                            {isEn ? 'Voice language' : 'لغة الإدخال الصوتي'}
                          </span>
                          <div className="inline-flex rounded-lg border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#16100A] p-0.5 text-[11px] font-semibold">
                            {(
                              [
                                { id: 'auto', label: isEn ? 'Auto' : 'تلقائي', testId: 'ai-setting-voicelang-auto' },
                                { id: 'ar-SA', label: 'العربية', testId: 'ai-setting-voicelang-ar' },
                                { id: 'en-US', label: 'EN', testId: 'ai-setting-voicelang-en' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={opt.testId}
                                aria-pressed={aiSettings.voiceLang === opt.id}
                                onClick={() =>
                                  setAiSettings((prev) => ({ ...prev, voiceLang: opt.id }))
                                }
                                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                  aiSettings.voiceLang === opt.id
                                    ? 'bg-[#3D2E20] text-white dark:bg-[#C79A54] dark:text-[#1A140D]'
                                    : 'text-[#5C5348] dark:text-[#CBBCA4] hover:text-[#1A140D] dark:hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="px-4 pt-2 pb-1 text-[10.5px] font-bold text-[#7A582B] dark:text-[#E6C891]">
                        {isEn ? 'Quick prompts' : 'اختصارات سريعة'}
                      </div>
                      {promptShortcuts.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setShowQuickPrompts(false);
                            if (item.action) {
                              item.action();
                            } else if (item.prompt) {
                              void sendMessage(item.prompt);
                            }
                          }}
                          className="flex w-full items-center justify-between gap-2 px-4 py-2 text-start text-xs font-semibold text-[#1A140D] dark:text-[#F5EFE4] hover:bg-[#FAF5EB] dark:hover:bg-[#2C2015] transition-colors cursor-pointer border-t border-[#E7E2DB]/70 dark:border-[#3E2E1E]"
                        >
                          <span>{item.label}</span>
                          <CardChevron size={14} className="text-[#7A582B] dark:text-[#E6C891] shrink-0" aria-hidden="true" />
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Attachment Picker Popover */}
                <AnimatePresence>
                  {attachMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      data-testid="ai-attach-popover"
                      className="absolute bottom-full end-0 mb-2 w-52 rounded-2xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-white dark:bg-[#211810] shadow-xl overflow-hidden z-20"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAttachMenuOpen(false);
                          imageInputRef.current?.click();
                        }}
                        data-testid="ai-attach-image"
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-[#1A140D] dark:text-[#F5EFE4] hover:bg-[#FAF5EB] dark:hover:bg-[#2C2015] border-b border-[#E7E2DB]/70 dark:border-[#3E2E1E] transition-colors cursor-pointer"
                      >
                        <ImagePlus size={15} className="text-[#7A582B] dark:text-[#E6C891]" aria-hidden="true" />
                        <span>{isEn ? 'Upload image' : 'إرفاق صورة'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={openCamera}
                        data-testid="ai-attach-camera"
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-[#1A140D] dark:text-[#F5EFE4] hover:bg-[#FAF5EB] dark:hover:bg-[#2C2015] border-b border-[#E7E2DB]/70 dark:border-[#3E2E1E] transition-colors cursor-pointer"
                      >
                        <Camera size={15} className="text-[#7A582B] dark:text-[#E6C891]" aria-hidden="true" />
                        <span>{isEn ? 'Take photo' : 'التقاط بالكاميرا'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachMenuOpen(false);
                          pdfInputRef.current?.click();
                        }}
                        data-testid="ai-attach-pdf"
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-[#1A140D] dark:text-[#F5EFE4] hover:bg-[#FAF5EB] dark:hover:bg-[#2C2015] transition-colors cursor-pointer"
                      >
                        <FileText size={15} className="text-[#7A582B] dark:text-[#E6C891]" aria-hidden="true" />
                        <span>{isEn ? 'Upload PDF document' : 'إرفاق ملف PDF'}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Inline Notice / Voice Permission / Upload Error */}
                <AnimatePresence>
                  {(composerNotice || voice.voiceError) && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.16 }}
                      role="alert"
                      data-testid="ai-composer-notice"
                      className="mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200"
                    >
                      <span className="truncate">{voice.voiceError || composerNotice}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setComposerNotice(null);
                          voice.clearVoiceError();
                        }}
                        aria-label={isEn ? 'Dismiss notice' : 'إغلاق التنبيه'}
                        className="shrink-0 hover:opacity-75 cursor-pointer"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Pending Attachment Preview Strip */}
                <AnimatePresence>
                  {pendingAttachments.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.18 }}
                      data-testid="ai-attachment-preview-strip"
                      className="mb-1.5 flex items-center gap-2 overflow-x-auto pb-0.5 souq-thin-scrollbar"
                    >
                      {pendingAttachments.map(({ meta, localPreviewUrl }) => (
                        <motion.div
                          key={meta.id}
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.85 }}
                          transition={{ duration: 0.16 }}
                          data-testid={`ai-pending-attachment-${meta.id}`}
                          className="relative shrink-0 flex items-center gap-2 rounded-xl border border-[#E7E2DB] dark:border-[#3E2E1E] bg-[#FBFAF8] dark:bg-[#16100A] p-1 pe-6"
                        >
                          {meta.kind === 'image' ? (
                            <img
                              src={localPreviewUrl || meta.url}
                              alt={meta.name}
                              className="w-9 h-9 rounded-lg object-cover"
                            />
                          ) : (
                            <span className="w-9 h-9 rounded-lg bg-[#FAF5EB] dark:bg-[#2C2015] text-[#7A582B] dark:text-[#E6C891] flex items-center justify-center">
                              <FileText size={16} aria-hidden="true" />
                            </span>
                          )}
                          <div className="max-w-[110px] min-w-0">
                            <p className="text-[11px] font-semibold text-[#1A140D] dark:text-[#F5EFE4] truncate">
                              {meta.name}
                            </p>
                            <p dir="ltr" className="text-[9.5px] text-[#5C5348] dark:text-[#CBBCA4] text-start tabular-nums">
                              {formatFileSize(meta.sizeBytes)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void removePendingAttachment(meta.id)}
                            aria-label={isEn ? 'Remove attachment' : 'حذف المرفق'}
                            data-testid={`ai-remove-attachment-${meta.id}`}
                            className="absolute top-1 end-1 w-4 h-4 rounded-full bg-[#3D2E20]/85 text-white flex items-center justify-center hover:bg-red-600 transition-colors cursor-pointer"
                          >
                            <X size={10} aria-hidden="true" />
                          </button>
                        </motion.div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Live Voice Recording & Transcribing Strip with Responsive Waveform */}
                <AnimatePresence>
                  {(voice.recording || voice.transcribing) && (
                    <motion.div
                      key="ai-recording-bar"
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      data-testid="ai-recording-bar"
                      className={`mb-1.5 flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs transition-colors duration-200 ${
                        voice.transcribing
                          ? 'border-[#E7E2DB] dark:border-[#3E2E1E] bg-[#FAF5EB] dark:bg-[#1B130C]'
                          : 'border-red-200 dark:border-red-900 bg-red-50/85 dark:bg-red-950/35'
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {voice.transcribing ? (
                          <motion.div
                            key="voice-transcribing"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.15 }}
                            className="flex items-center gap-2 min-w-0"
                          >
                            <Loader2
                              size={14}
                              className="animate-spin text-[#7A582B] dark:text-[#C79A54] shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-[11.5px] font-semibold text-[#1A140D] dark:text-[#F5EFE4] truncate">
                              {isEn ? 'Transcribing speech...' : 'جاري تحويل الصوت لنص...'}
                            </span>
                          </motion.div>
                        ) : (
                          <motion.div
                            key="voice-recording"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.15 }}
                            className="flex items-center gap-2 min-w-0"
                          >
                            <span
                              aria-hidden="true"
                              data-testid="ai-voice-waveform"
                              className="flex items-end gap-[2.5px] h-4 shrink-0"
                            >
                              {[0, 1, 2, 3, 4, 5, 6].map((barIdx) => (
                                <span
                                  key={barIdx}
                                  className="ai-voice-bar w-[2.5px] h-full rounded-full bg-gradient-to-t from-[#3D2E20] to-red-600 dark:to-red-400"
                                  style={{
                                    animationDelay: `${barIdx * 110}ms`,
                                    animationDuration: voice.interimText ? '620ms' : '920ms',
                                  }}
                                />
                              ))}
                            </span>
                            <span className="font-mono font-bold text-red-700 dark:text-red-300 tabular-nums shrink-0">
                              {formatDurationMmSs(voice.durationSeconds)}
                            </span>
                            <span className="text-[11px] text-red-900/80 dark:text-red-200 truncate">
                              {voice.interimText ||
                                (isEn ? 'Listening... speak clearly' : 'جاري الاستماع... تحدث بوضوح')}
                            </span>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {voice.recording && (
                        <div className="flex items-center gap-1 shrink-0">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.94 }}
                            onClick={voice.cancelRecording}
                            aria-label={isEn ? 'Cancel recording' : 'إلغاء التسجيل'}
                            data-testid="ai-recording-cancel"
                            className="h-6 px-2 rounded-md text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors cursor-pointer"
                          >
                            {isEn ? 'Cancel' : 'إلغاء'}
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.94 }}
                            onClick={voice.stopRecording}
                            aria-label={isEn ? 'Done recording' : 'إنهاء التسجيل'}
                            data-testid="ai-recording-stop"
                            className="h-6 px-2 rounded-md bg-[#3D2E20] text-white text-[11px] font-semibold hover:bg-[#2F2418] transition-colors cursor-pointer"
                          >
                            {isEn ? 'Insert' : 'إدراج'}
                          </motion.button>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Capsule Input Row + Prominent Circular Send/Stop Button (Matching Reference Layout with Mirbah Colors) */}
                <div className="flex items-end gap-2">
                  <div
                    data-testid="ai-composer-box"
                    className="flex flex-1 min-w-0 min-h-[46px] items-center gap-1 rounded-[24px] border border-[#E7E2DB] dark:border-[#3E2E1E] bg-[#FBFAF8] dark:bg-[#16100A] px-3 py-1.5 focus-within:bg-white dark:focus-within:bg-[#1B130C] focus-within:border-[#C79A54] focus-within:ring-2 focus-within:ring-[#C79A54]/20 transition-[border-color,background-color,box-shadow] duration-200"
                  >
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={input}
                      maxLength={maxMessageLength}
                      onChange={handleComposerChange}
                      onKeyDown={handleComposerKeyDown}
                      onPaste={handlePaste}
                      placeholder={
                        isEn ? 'Type your question here...' : 'اكتب سؤالك هنا...'
                      }
                      aria-label={
                        isEn ? 'Type your question here' : 'اكتب سؤالك هنا'
                      }
                      data-testid="ai-assistant-input"
                      disabled={sending}
                      style={{ maxHeight: 112 }}
                      className="flex-1 min-w-0 resize-none bg-transparent py-1 px-1 text-[13.5px] text-[#1A140D] dark:text-[#F5EFE4] placeholder:text-[#8A7A63] dark:placeholder:text-[#9A8A74] focus:outline-none leading-snug souq-thin-scrollbar"
                    />

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.9, rotate: -10 }}
                      disabled={sending || uploadingAttachment}
                      onClick={() => {
                        setAttachMenuOpen((prev) => !prev);
                        setShowQuickPrompts(false);
                      }}
                      aria-expanded={attachMenuOpen}
                      aria-label={isEn ? 'Attach image, camera or PDF' : 'إرفاق صورة أو كاميرا أو PDF'}
                      title={isEn ? 'Attach image, camera or PDF' : 'إرفاق صورة أو كاميرا أو PDF'}
                      data-testid="ai-attach-trigger"
                      className={`group/attach w-8 h-8 rounded-full self-end flex items-center justify-center disabled:opacity-40 transition-colors cursor-pointer shrink-0 ${
                        attachMenuOpen
                          ? 'bg-[#FAF5EB] dark:bg-[#2C2015] text-[#7A582B] dark:text-[#E6C891]'
                          : 'text-[#5C5348] dark:text-[#CBBCA4] hover:text-[#3D2E20] dark:hover:text-[#E6C891] hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015]'
                      }`}
                    >
                      {uploadingAttachment ? (
                        <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Paperclip
                          size={15}
                          aria-hidden="true"
                          className="transition-transform duration-150 group-hover/attach:-rotate-12"
                        />
                      )}
                    </motion.button>

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.9 }}
                      disabled={sending || voice.transcribing}
                      onClick={() =>
                        voice.recording ? voice.stopRecording() : void voice.startRecording()
                      }
                      aria-label={
                        voice.recording
                          ? isEn
                            ? 'Stop recording'
                            : 'إيقاف التسجيل'
                          : isEn
                          ? 'Voice input'
                          : 'تسجيل صوتي'
                      }
                      title={
                        voice.recording
                          ? isEn
                            ? 'Stop recording'
                            : 'إيقاف التسجيل'
                          : isEn
                          ? 'Voice input'
                          : 'تسجيل صوتي'
                      }
                      data-testid="ai-mic-button"
                      className={`relative w-8 h-8 rounded-full self-end flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40 ${
                        voice.recording
                          ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 ring-2 ring-red-400/40'
                          : voice.transcribing
                          ? 'bg-[#FAF5EB] dark:bg-[#2C2015] text-[#7A582B] dark:text-[#E6C891]'
                          : 'text-[#5C5348] dark:text-[#CBBCA4] hover:text-[#3D2E20] dark:hover:text-[#E6C891] hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015]'
                      }`}
                    >
                      <Mic size={15} aria-hidden="true" />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => {
                        setShowQuickPrompts((prev) => !prev);
                        setAttachMenuOpen(false);
                      }}
                      aria-expanded={showQuickPrompts}
                      aria-label={isEn ? 'Assistant settings & quick prompts' : 'إعدادات المساعد والخيارات السريعة'}
                      title={isEn ? 'Settings & quick prompts' : 'الإعدادات والخيارات السريعة'}
                      data-testid="ai-settings-trigger"
                      className={`w-8 h-8 rounded-full self-end flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        showQuickPrompts
                          ? 'bg-[#FAF5EB] dark:bg-[#2C2015] text-[#7A582B] dark:text-[#E6C891]'
                          : 'text-[#5C5348] dark:text-[#CBBCA4] hover:text-[#3D2E20] dark:hover:text-[#E6C891] hover:bg-[#F3ECE0] dark:hover:bg-[#2C2015]'
                      }`}
                    >
                      <SlidersHorizontal size={14} aria-hidden="true" />
                    </motion.button>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {sending ? (
                      <motion.button
                        key="stop-btn"
                        type="button"
                        initial={{ opacity: 0, scale: 0.84 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.84 }}
                        transition={{ duration: 0.15 }}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.92 }}
                        onClick={stopGeneration}
                        aria-label={isEn ? 'Stop response' : 'إيقاف الرد'}
                        title={isEn ? 'Stop' : 'إيقاف'}
                        data-testid="ai-assistant-stop"
                        className="w-11 h-11 rounded-full shrink-0 bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                      >
                        <Square size={14} fill="currentColor" aria-hidden="true" />
                      </motion.button>
                    ) : (
                      <motion.button
                        key="send-btn"
                        type="submit"
                        initial={{ opacity: 0, scale: 0.84 }}
                        animate={{
                          opacity: 1,
                          scale: !uploadingAttachment && (input.trim() || pendingAttachments.length > 0) ? 1 : 0.96,
                        }}
                        exit={{ opacity: 0, scale: 0.84 }}
                        transition={{ duration: 0.15 }}
                        whileHover={
                          !uploadingAttachment && (input.trim() || pendingAttachments.length > 0)
                            ? { scale: 1.06 }
                            : undefined
                        }
                        whileTap={
                          !uploadingAttachment && (input.trim() || pendingAttachments.length > 0)
                            ? { scale: 0.92 }
                            : undefined
                        }
                        disabled={
                          uploadingAttachment ||
                          (!input.trim() && pendingAttachments.length === 0)
                        }
                        aria-label={isEn ? 'Send' : 'إرسال'}
                        data-testid="ai-assistant-send"
                        className="w-11 h-11 rounded-full shrink-0 bg-[#3D2E20] hover:bg-[#2F2418] dark:bg-[#C79A54] dark:hover:bg-[#D4AA68] text-white dark:text-[#1A140D] border border-[#E7E2DB]/60 dark:border-transparent shadow-[0_8px_20px_-6px_rgba(61,46,32,0.48)] disabled:border-transparent disabled:shadow-none disabled:bg-[#E7E2DB] disabled:text-[#5C5348] dark:disabled:bg-[#2C2015] dark:disabled:text-[#7A6B58] flex items-center justify-center transition-[background-color,border-color,box-shadow,color] duration-200 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#C79A54]"
                      >
                        <ListingArrow size={18} strokeWidth={2.2} aria-hidden="true" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                <div className="mt-1.5 px-1 flex items-center justify-between gap-2 text-[10px] text-[#5C5348] dark:text-[#CBBCA4] tabular-nums">
                  <span className="truncate">
                    {isEn
                      ? 'Assistant may make mistakes; verify important details.'
                      : 'قد يخطئ المساعد، تحقق من المعلومات المهمة.'}
                  </span>
                  <span className="shrink-0 flex items-center gap-2">
                    {showCharCounter && (
                      <span>
                        {input.length}/{maxMessageLength}
                      </span>
                    )}
                    {usage && (
                      <span>
                        {isEn
                          ? `${usage.remainingToday} / ${usage.dailyLimit}`
                          : `${usage.remainingToday} / ${usage.dailyLimit} رسالة`}
                      </span>
                    )}
                  </span>
                </div>
                      </div>
                    </form>
                  </div>

                {/* Live Camera Capture Overlay */}
                <AiCameraModal
                  open={cameraOpen}
                  isEn={isEn}
                  onClose={() => setCameraOpen(false)}
                  onCapture={(file) => void handleUploadFiles([file])}
                  onFallbackFilePicker={() => cameraInputRef.current?.click()}
                />
              </div>
                </motion.section>
              </>
            )}
          </AnimatePresence>,
          document.body
        )}
    </MotionConfig>
  );
}
