import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Check,
  CheckCircle2,
  ChevronDown,
  CornerDownLeft,
  Flag,
  Link2,
  Loader2,
  LogIn,
  MessageCircle,
  Pencil,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Listing,
  ListingComment,
  ListingCommentThread,
  User,
} from '../types/marketplace';
import { api } from '../lib/api';
import { formatRelativeArabicTime } from '../lib/format';
import { buildListingShareUrl } from '../lib/router';
import { VerifiedSellerBadge } from './VerifiedSellerBadge';

const PAGE_SIZE = 5;
const MAX_COMMENT_CHARS = 600;
const HELPFUL_STORAGE_KEY = 'mirbah_comment_helpful_v1';

type ThreadFilter = 'all' | 'answered' | 'unanswered';
type ThreadSort = 'newest' | 'oldest' | 'most_replies';

const BUYER_QUICK_QUESTIONS: ReadonlyArray<{ label: string; text: string }> = [
  { label: 'المعاينة والفحص', text: 'السلام عليكم، متى يمكن معاينة الحلال على الطبيعة؟' },
  { label: 'التحصين البيطري', text: 'هل الحلال محصّن ومطعم بالكامل، وما تاريخ آخر تحصين؟' },
  { label: 'الوزن والعمر', text: 'كم الأعمار والأوزان التقريبية للحلال المعروض؟' },
  { label: 'الشحن والتوصيل', text: 'هل يتوفر توصيل للمناطق الأخرى، وكم تكلفته تقريباً؟' },
];

const SELLER_QUICK_REPLIES: ReadonlyArray<{ label: string; text: string }> = [
  { label: 'المعاينة متاحة', text: 'حياك الله، المعاينة متاحة ويمكنك التواصل معي عبر الرسائل لتنسيق الموعد.' },
  { label: 'محصّن ومفحوص', text: 'نعم الحلال محصّن بالكامل وصحته ممتازة والبيع على الفحص والمعاينة.' },
  { label: 'التوصيل متاح', text: 'نعم التوصيل متاح حسب الاتفاق، تواصل معي بالرسائل لتحديد الموقع.' },
];

interface ListingCommentsSectionProps {
  listing: Listing;
  currentUser: User | null;
  refreshSignal?: number;
  targetCommentId?: string | null;
  onRequireAuth: () => void;
  onNotify?: (message: string) => void;
}

function getCommentInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'م';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`;
}

function readHelpfulSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(HELPFUL_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveHelpfulSet(next: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HELPFUL_STORAGE_KEY, JSON.stringify([...next].slice(-300)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function renderFormattedBody(text: string) {
  const segments = text.split(/(@[^\s،,.!?؛:()[\]]+)/g);
  return segments.map((part, idx) =>
    part.startsWith('@') && part.length > 1 ? (
      <span key={idx} className="font-semibold text-[var(--color-green-ink)]">
        {part}
      </span>
    ) : (
      <Fragment key={idx}>{part}</Fragment>
    )
  );
}

export function ListingCommentsSection({
  listing,
  currentUser,
  refreshSignal = 0,
  targetCommentId = null,
  onRequireAuth,
  onNotify,
}: ListingCommentsSectionProps) {
  const isPublished = listing.status === 'Published';
  const isListingOwner = Boolean(currentUser && currentUser.id === listing.sellerId);
  const isAdminUser = currentUser?.role === 'admin';

  const [threads, setThreads] = useState<ListingCommentThread[]>([]);
  const [totalThreads, setTotalThreads] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(isPublished);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);

  // Pro UX state: search, filter, sort, helpful votes, copy feedback, expanded replies
  const [filterMode, setFilterMode] = useState<ThreadFilter>('all');
  const [sortMode, setSortMode] = useState<ThreadSort>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [helpfulIds, setHelpfulIds] = useState<Set<string>>(() => readHelpfulSet());
  const [copiedCommentId, setCopiedCommentId] = useState<string | null>(null);
  const [expandedReplyThreads, setExpandedReplyThreads] = useState<Record<string, boolean>>({});

  const scrolledCommentKeyRef = useRef<string | null>(null);
  const autoPageFetchesRef = useRef(0);
  const questionTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Top-level question composer
  const [questionBody, setQuestionBody] = useState('');
  const [submittingQuestion, setSubmittingQuestion] = useState(false);
  const [questionError, setQuestionError] = useState('');

  // Reply composer (open to seller and participants)
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyToAuthor, setReplyToAuthor] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [replyError, setReplyError] = useState('');

  // Inline editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Inline deletion / admin moderation confirm
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [moderationReason, setModerationReason] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  // Inline comment report
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('محتوى مسيء أو غير لائق');
  const [reportDetails, setReportDetails] = useState('');
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportError, setReportError] = useState('');
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  const activeListingIdRef = useRef(listing.id);
  activeListingIdRef.current = listing.id;
  const fetchSeqRef = useRef(0);

  const fetchFirstPage = useCallback(
    async (keepCount?: number) => {
      const targetListingId = listing.id;
      const seq = ++fetchSeqRef.current;
      if (!isPublished) {
        setThreads([]);
        setTotalThreads(0);
        setTotalCount(0);
        setHasMore(false);
        setNextOffset(null);
        setLoadingInitial(false);
        return;
      }

      const limit = Math.max(PAGE_SIZE, Math.min(50, keepCount || PAGE_SIZE));
      try {
        const res = await api.getListingComments(targetListingId, { limit, offset: 0 });
        if (activeListingIdRef.current !== targetListingId || fetchSeqRef.current !== seq) {
          return;
        }
        setThreads(res.threads);
        setTotalThreads(res.totalThreads);
        setTotalCount(res.totalCount);
        setHasMore(res.hasMore);
        setNextOffset(res.nextOffset);
        setLoadError('');
      } catch (err: any) {
        if (activeListingIdRef.current !== targetListingId || fetchSeqRef.current !== seq) {
          return;
        }
        setLoadError(err?.message || 'تعذر تحميل الأسئلة والتعليقات');
      } finally {
        if (activeListingIdRef.current === targetListingId && fetchSeqRef.current === seq) {
          setLoadingInitial(false);
        }
      }
    },
    [isPublished, listing.id]
  );

  useEffect(() => {
    setLoadingInitial(isPublished);
    setLoadingMore(false);
    setThreads([]);
    setTotalThreads(0);
    setTotalCount(0);
    setHasMore(false);
    setNextOffset(null);
    setLoadError('');
    setHighlightedCommentId(null);
    setFilterMode('all');
    setSortMode('newest');
    setSearchQuery('');
    setExpandedReplyThreads({});
    setQuestionBody('');
    setSubmittingQuestion(false);
    setReplyTargetId(null);
    setReplyBody('');
    setSubmittingReply(false);
    setEditingId(null);
    setEditingBody('');
    setSavingEdit(false);
    setDeleteTargetId(null);
    setModerationReason('');
    setDeletingId(null);
    setReportTargetId(null);
    setReportReason('محتوى مسيء أو غير لائق');
    setReportDetails('');
    setReportingId(null);
    setReportedIds([]);
    setQuestionError('');
    setReplyError('');
    setEditError('');
    setActionError('');
    setReportError('');
    fetchFirstPage(PAGE_SIZE);
  }, [fetchFirstPage, isPublished, listing.id]);

  useEffect(() => {
    if (refreshSignal > 0 && isPublished) {
      fetchFirstPage(Math.max(PAGE_SIZE, threads.length));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  const handleLoadMore = async () => {
    if (!hasMore || nextOffset === null || loadingMore) return;
    const targetListingId = listing.id;
    setLoadingMore(true);
    setLoadError('');
    try {
      const res = await api.getListingComments(targetListingId, {
        limit: PAGE_SIZE,
        offset: nextOffset,
      });
      if (activeListingIdRef.current !== targetListingId) return;
      setThreads((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        const appended = res.threads.filter((t) => !seen.has(t.id));
        return [...prev, ...appended];
      });
      setTotalThreads(res.totalThreads);
      setTotalCount(res.totalCount);
      setHasMore(res.hasMore);
      setNextOffset(res.nextOffset);
    } catch (err: any) {
      if (activeListingIdRef.current !== targetListingId) return;
      setLoadError(err?.message || 'تعذر تحميل المزيد من التعليقات');
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    autoPageFetchesRef.current = 0;
    scrolledCommentKeyRef.current = null;
  }, [listing.id, targetCommentId]);

  useEffect(() => {
    if (!targetCommentId || !isPublished || loadingInitial) return;
    const key = `${listing.id}:${targetCommentId}`;
    if (scrolledCommentKeyRef.current === key) return;

    const foundThread = threads.find(
      (t) => t.id === targetCommentId || t.replies.some((r) => r.id === targetCommentId)
    );

    if (foundThread) {
      scrolledCommentKeyRef.current = key;
      setFilterMode('all');
      setSearchQuery('');
      setExpandedReplyThreads((prev) => ({ ...prev, [foundThread.id]: true }));
      setHighlightedCommentId(targetCommentId);
      const timer = window.setTimeout(() => {
        document
          .getElementById(`comment-${targetCommentId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      const clearTimer = window.setTimeout(() => {
        setHighlightedCommentId((cur) => (cur === targetCommentId ? null : cur));
      }, 5000);
      return () => {
        window.clearTimeout(timer);
        window.clearTimeout(clearTimer);
      };
    }

    if (hasMore && !loadingMore && autoPageFetchesRef.current < 5) {
      autoPageFetchesRef.current += 1;
      handleLoadMore();
      return;
    }

    if (!hasMore) {
      scrolledCommentKeyRef.current = key;
      document
        .getElementById('listing-comments-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [targetCommentId, isPublished, loadingInitial, threads, hasMore, loadingMore, listing.id]);

  // Derived Q&A metrics + filtered & sorted threads
  const answeredLoadedCount = useMemo(
    () => threads.filter((t) => t.replies.some((r) => r.isSeller)).length,
    [threads]
  );
  const unansweredLoadedCount = Math.max(0, threads.length - answeredLoadedCount);
  const totalRepliesCount = Math.max(0, totalCount - totalThreads);

  const visibleThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = threads.filter((thread) => {
      const hasSellerReply = thread.replies.some((r) => r.isSeller);
      if (filterMode === 'answered' && !hasSellerReply) return false;
      if (filterMode === 'unanswered' && hasSellerReply) return false;
      if (!q) return true;
      const inThread =
        thread.body.toLowerCase().includes(q) || thread.authorName.toLowerCase().includes(q);
      const inReplies = thread.replies.some(
        (r) => r.body.toLowerCase().includes(q) || r.authorName.toLowerCase().includes(q)
      );
      return inThread || inReplies;
    });

    const sorted = [...filtered];
    if (sortMode === 'oldest') {
      sorted.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    } else if (sortMode === 'most_replies') {
      sorted.sort(
        (a, b) =>
          b.replies.length - a.replies.length ||
          Date.parse(b.createdAt) - Date.parse(a.createdAt)
      );
    } else {
      sorted.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
    return sorted;
  }, [threads, filterMode, sortMode, searchQuery]);

  const submitQuestion = async () => {
    setQuestionError('');
    const trimmed = questionBody.trim();
    if (trimmed.length < 2) {
      setQuestionError('يرجى كتابة سؤال أو تعليق لا يقل عن حرفين');
      return;
    }
    if (trimmed.length > MAX_COMMENT_CHARS) {
      setQuestionError(`الحد الأقصى للتعليق هو ${MAX_COMMENT_CHARS} حرف`);
      return;
    }

    const targetListingId = listing.id;
    setSubmittingQuestion(true);
    try {
      const res = await api.postListingComment(targetListingId, { body: trimmed });
      if (activeListingIdRef.current !== targetListingId) return;
      const newThread: ListingCommentThread = { ...res.comment, replies: [] };
      setThreads((prev) => [newThread, ...prev.filter((t) => t.id !== newThread.id)]);
      setTotalThreads((n) => n + 1);
      setTotalCount((n) => n + 1);
      setFilterMode('all');
      setSearchQuery('');
      setQuestionBody('');
      onNotify?.('تم نشر سؤالك في التعليقات العامة');
    } catch (err: any) {
      if (activeListingIdRef.current !== targetListingId) return;
      setQuestionError(err?.message || 'تعذر إرسال التعليق، حاول مرة أخرى');
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setSubmittingQuestion(false);
      }
    }
  };

  const handlePostQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuestion();
  };

  const submitReply = async (parentId: string) => {
    setReplyError('');
    const trimmed = replyBody.trim();
    if (trimmed.length < 2) {
      setReplyError('يرجى كتابة رد لا يقل عن حرفين');
      return;
    }
    if (trimmed.length > MAX_COMMENT_CHARS) {
      setReplyError(`الحد الأقصى للرد هو ${MAX_COMMENT_CHARS} حرف`);
      return;
    }

    const targetListingId = listing.id;
    setSubmittingReply(true);
    try {
      const res = await api.postListingComment(targetListingId, { body: trimmed, parentId });
      if (activeListingIdRef.current !== targetListingId) return;
      setThreads((prev) =>
        prev.map((thread) =>
          thread.id === parentId
            ? {
                ...thread,
                replies: [
                  ...thread.replies.filter((r) => r.id !== res.comment.id),
                  res.comment,
                ],
              }
            : thread
        )
      );
      setExpandedReplyThreads((prev) => ({ ...prev, [parentId]: true }));
      setTotalCount((n) => n + 1);
      setReplyTargetId(null);
      setReplyToAuthor(null);
      setReplyBody('');
      onNotify?.('تم نشر ردك وإشعار صاحب التعليق');
    } catch (err: any) {
      if (activeListingIdRef.current !== targetListingId) return;
      setReplyError(err?.message || 'تعذر إرسال الرد، حاول مرة أخرى');
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setSubmittingReply(false);
      }
    }
  };

  const handlePostReply = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    await submitReply(parentId);
  };

  const handleSaveEdit = async (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    setEditError('');
    const trimmed = editingBody.trim();
    if (trimmed.length < 2) {
      setEditError('يرجى كتابة نص لا يقل عن حرفين');
      return;
    }
    if (trimmed.length > MAX_COMMENT_CHARS) {
      setEditError(`الحد الأقصى للنص هو ${MAX_COMMENT_CHARS} حرف`);
      return;
    }

    const targetListingId = listing.id;
    setSavingEdit(true);
    try {
      const res = await api.updateListingComment(commentId, trimmed);
      if (activeListingIdRef.current !== targetListingId) return;
      setThreads((prev) =>
        prev.map((thread) => {
          if (thread.id === commentId) {
            return { ...thread, ...res.comment, replies: thread.replies };
          }
          return {
            ...thread,
            replies: thread.replies.map((rep) => (rep.id === commentId ? res.comment : rep)),
          };
        })
      );
      setEditingId(null);
      setEditingBody('');
      onNotify?.('تم تحديث التعليق');
    } catch (err: any) {
      if (activeListingIdRef.current !== targetListingId) return;
      setEditError(err?.message || 'تعذر تعديل التعليق');
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setSavingEdit(false);
      }
    }
  };

  const handleConfirmDelete = async (target: ListingComment) => {
    const targetListingId = listing.id;
    setDeletingId(target.id);
    setActionError('');
    try {
      const isModeratingOther = Boolean(isAdminUser && target.authorId !== currentUser?.id);
      const res = await api.deleteListingComment(
        target.id,
        isModeratingOther ? moderationReason.trim() || undefined : undefined
      );
      if (activeListingIdRef.current !== targetListingId) return;
      const removedCount = Math.max(1, res.deletedIds?.length || 1);
      if (target.parentId === null) {
        setThreads((prev) => prev.filter((t) => t.id !== target.id));
        setTotalThreads((n) => Math.max(0, n - 1));
      } else {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === target.parentId
              ? { ...t, replies: t.replies.filter((r) => r.id !== target.id) }
              : t
          )
        );
      }
      setTotalCount((n) => Math.max(0, n - removedCount));
      setDeleteTargetId(null);
      setModerationReason('');
      onNotify?.(isModeratingOther ? 'تمت إزالة التعليق إدارياً' : 'تم حذف التعليق');
    } catch (err: any) {
      if (activeListingIdRef.current !== targetListingId) return;
      setActionError(err?.message || 'تعذر حذف التعليق');
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setDeletingId(null);
      }
    }
  };

  const handleSubmitCommentReport = async (e: React.FormEvent, target: ListingComment) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const targetListingId = listing.id;
    setReportingId(target.id);
    setReportError('');
    try {
      await api.createReport(targetListingId, reportReason, reportDetails.trim(), target.id);
      if (activeListingIdRef.current !== targetListingId) return;
      setReportedIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
      setReportTargetId(null);
      setReportDetails('');
      onNotify?.('تم إرسال بلاغ التعليق إلى فريق الإشراف للمراجعة');
    } catch (err: any) {
      if (activeListingIdRef.current !== targetListingId) return;
      setReportError(err?.message || 'تعذر إرسال البلاغ، حاول مرة أخرى');
    } finally {
      if (activeListingIdRef.current === targetListingId) {
        setReportingId(null);
      }
    }
  };

  const handleToggleHelpful = (commentId: string) => {
    setHelpfulIds((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) {
        next.delete(commentId);
      } else {
        next.add(commentId);
      }
      saveHelpfulSet(next);
      return next;
    });
  };

  const handleOpenReply = (threadId: string, targetItem: ListingComment, isNestedReply: boolean) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setReplyError('');
    if (!isNestedReply && replyTargetId === threadId && !replyToAuthor) {
      setReplyTargetId(null);
      setReplyToAuthor(null);
      setReplyBody('');
      return;
    }
    const mentionHandle = `@${targetItem.authorName.trim().replace(/\s+/g, '_')}`;
    const shouldPrefillMention = isNestedReply && targetItem.authorId !== currentUser.id;
    setReplyTargetId(threadId);
    setReplyToAuthor(targetItem.authorName);
    setReplyBody(shouldPrefillMention ? `${mentionHandle} ` : '');
    window.setTimeout(() => {
      replyTextareaRef.current?.focus();
    }, 60);
  };

  const handleMentionInComposer = (authorName: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const handle = `@${authorName.trim().replace(/\s+/g, '_')}`;
    setQuestionBody((prev) => {
      const next = prev.trim() ? `${prev.trim()} ${handle} ` : `${handle} `;
      return next.slice(0, MAX_COMMENT_CHARS);
    });
    questionTextareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      questionTextareaRef.current?.focus();
    }, 120);
  };

  const handleApplyQuickQuestion = (text: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setQuestionError('');
    setQuestionBody(text.slice(0, MAX_COMMENT_CHARS));
    window.setTimeout(() => {
      questionTextareaRef.current?.focus();
    }, 30);
  };

  const handleCopyCommentLink = async (commentId: string) => {
    const base = buildListingShareUrl(
      listing.id,
      typeof window !== 'undefined' ? window.location.origin : ''
    );
    const sep = base.includes('?') ? '&' : '?';
    const url = `${base}${sep}comment=${encodeURIComponent(commentId)}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedCommentId(commentId);
      onNotify?.('تم نسخ رابط التعليق للمشاركة');
      window.setTimeout(() => {
        setCopiedCommentId((cur) => (cur === commentId ? null : cur));
      }, 2200);
    } catch {
      onNotify?.('تعذر نسخ الرابط تلقائياً');
    }
  };

  const renderAuthorAvatar = (item: ListingComment, size: 'md' | 'sm' = 'md') => {
    const sizeCls = size === 'md' ? 'w-9 h-9 sm:w-10 sm:h-10 text-xs' : 'w-8 h-8 text-[11px]';
    return (
      <div
        aria-hidden="true"
        className={`${sizeCls} rounded-full shrink-0 flex items-center justify-center font-display font-bold select-none ${
          item.isSeller
            ? 'bg-white dark:bg-[#3D2E20] text-[#8C6635] dark:text-[#C79A54] border border-[#C79A54]'
            : 'bg-[#f3f4f6] dark:bg-[var(--color-cream)] text-[var(--color-ink)] border border-[#e5e7eb] dark:border-[var(--color-border)]'
        }`}
      >
        {getCommentInitials(item.authorName)}
      </div>
    );
  };

  const renderCommentHeader = (
    item: ListingComment,
    options?: { threadIndex?: number; hasSellerReply?: boolean; repliesCount?: number }
  ) => (
    <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0">
        <span className="font-display text-sm font-bold text-[var(--color-ink)]">
          {item.authorName}
        </span>
        {item.isSeller && (
          <span className="text-[11px] font-semibold text-[#8C6635] dark:text-[#C79A54]">
            · صاحب الإعلان
          </span>
        )}
        {item.isVerifiedSeller && <VerifiedSellerBadge variant="compact" />}
        {typeof options?.threadIndex === 'number' && (
          <>
            <span aria-hidden="true" className="text-[var(--color-muted)]">
              ·
            </span>
            <span className="text-[11px] font-mono text-[var(--color-muted)] tabular-nums">
              #{options.threadIndex}
            </span>
          </>
        )}
        <span aria-hidden="true" className="text-[var(--color-muted)]">
          ·
        </span>
        <time
          dateTime={item.createdAt}
          className="text-[var(--color-muted)] tabular-nums"
        >
          {formatRelativeArabicTime(item.createdAt)}
        </time>
        {item.isEdited && (
          <>
            <span aria-hidden="true" className="text-[var(--color-muted)]">
              ·
            </span>
            <span className="text-[11px] text-[var(--color-muted)]">مُعدّل</span>
          </>
        )}
      </div>

      {item.parentId === null && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold shrink-0">
          {options?.hasSellerReply ? (
            <span className="inline-flex items-center gap-1 text-[var(--color-green-ink)]">
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>أجاب المربي</span>
            </span>
          ) : (options?.repliesCount || 0) > 0 ? (
            <span className="text-[var(--color-muted)] tabular-nums">
              {(options?.repliesCount || 0).toLocaleString('en-US')} ردود
            </span>
          ) : (
            <span className="text-[var(--color-muted)]">بانتظار الرد</span>
          )}
        </div>
      )}
    </div>
  );

  const renderCommentActions = (item: ListingComment, rootThreadId?: string) => {
    const isHelpful = helpfulIds.has(item.id);
    const isCopied = copiedCommentId === item.id;
    const threadId = rootThreadId || item.id;
    const isNestedReply = item.parentId !== null;

    return (
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            aria-pressed={isHelpful}
            onClick={() => handleToggleHelpful(item.id)}
            className={`min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isHelpful
                ? 'bg-[var(--color-gold-soft)] text-[var(--color-green-ink)] font-semibold'
                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-cream)]'
            }`}
          >
            <ThumbsUp size={13} aria-hidden="true" />
            <span className="tabular-nums">{isHelpful ? 'مفيد (1)' : 'مفيد'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenReply(threadId, item, isNestedReply)}
            className={`min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              !isNestedReply && replyTargetId === threadId
                ? 'bg-[var(--color-gold-soft)] text-[var(--color-green-ink)]'
                : 'text-[var(--color-green-ink)] hover:bg-[var(--color-gold-soft)]/70'
            }`}
          >
            <CornerDownLeft size={13} aria-hidden="true" />
            <span>{!isNestedReply && replyTargetId === threadId ? 'إغلاق الرد' : 'رد'}</span>
          </button>

          {(!currentUser || currentUser.id !== item.authorId) && (
            <button
              type="button"
              onClick={() => handleMentionInComposer(item.authorName)}
              className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-cream)] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <AtSign size={13} aria-hidden="true" />
              <span>إشارة</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleCopyCommentLink(item.id)}
            className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-cream)] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isCopied ? (
              <Check size={13} className="text-[var(--color-green-ink)]" aria-hidden="true" />
            ) : (
              <Link2 size={13} aria-hidden="true" />
            )}
            <span>{isCopied ? 'تم النسخ' : 'رابط'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          {currentUser && currentUser.id === item.authorId && (
            <button
              type="button"
              onClick={() => {
                setEditError('');
                setDeleteTargetId(null);
                if (editingId === item.id) {
                  setEditingId(null);
                  setEditingBody('');
                } else {
                  setEditingId(item.id);
                  setEditingBody(item.body);
                }
              }}
              className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-cream)] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Pencil size={12} aria-hidden="true" />
              <span>تعديل</span>
            </button>
          )}

          {currentUser && (currentUser.id === item.authorId || isAdminUser) && (
            <button
              type="button"
              onClick={() => {
                setActionError('');
                setEditingId(null);
                setModerationReason('');
                setDeleteTargetId(deleteTargetId === item.id ? null : item.id);
              }}
              className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50/70 dark:hover:bg-red-950/30 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isAdminUser && currentUser.id !== item.authorId ? (
                <>
                  <ShieldAlert size={12} aria-hidden="true" />
                  <span>إزالة إدارية</span>
                </>
              ) : (
                <>
                  <Trash2 size={12} aria-hidden="true" />
                  <span>حذف</span>
                </>
              )}
            </button>
          )}

          {(!currentUser || currentUser.id !== item.authorId) && (
            <button
              type="button"
              disabled={reportedIds.includes(item.id)}
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth();
                  return;
                }
                setReportError('');
                setDeleteTargetId(null);
                setReportTargetId(reportTargetId === item.id ? null : item.id);
              }}
              className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-[var(--color-muted)] hover:text-red-700 dark:hover:text-red-400 hover:bg-[var(--color-cream)] inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default whitespace-nowrap shrink-0"
            >
              <Flag size={12} aria-hidden="true" />
              <span>{reportedIds.includes(item.id) ? 'تم الإبلاغ' : 'إبلاغ'}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderDeleteConfirm = (item: ListingComment) => {
    if (deleteTargetId !== item.id) return null;
    const isAdminAction = Boolean(isAdminUser && currentUser?.id !== item.authorId);

    return (
      <div className="mt-3 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 space-y-2.5">
        <p className="text-xs font-semibold text-red-800 dark:text-red-300">
          {isAdminAction
            ? 'إزالة التعليق إدارياً وتوثيقه في سجل التدقيق:'
            : item.parentId === null
            ? 'هل أنت متأكد من حذف هذا السؤال (سيتم حذف الردود المرتبطة به أيضاً)؟'
            : 'هل أنت متأكد من حذف هذا الرد؟'}
        </p>
        {isAdminAction && (
          <input
            type="text"
            value={moderationReason}
            onChange={(e) => setModerationReason(e.target.value)}
            placeholder="سبب الإزالة (اختياري، مثال: محتوى مخالف أو رسالة دعائية)"
            className="w-full h-10 px-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-[var(--color-surface)] text-xs text-[var(--color-ink)]"
          />
        )}
        {actionError && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            {actionError}
          </p>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={deletingId === item.id}
            onClick={() => handleConfirmDelete(item)}
            className="min-h-[40px] px-4 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {deletingId === item.id ? 'جاري الحذف...' : 'تأكيد الحذف'}
          </button>
          <button
            type="button"
            onClick={() => {
              setDeleteTargetId(null);
              setModerationReason('');
              setActionError('');
            }}
            className="min-h-[40px] px-4 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-ink)] cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </div>
    );
  };

  const renderReportForm = (item: ListingComment) => {
    if (reportTargetId !== item.id) return null;
    return (
      <form
        onSubmit={(e) => handleSubmitCommentReport(e, item)}
        className="mt-3 p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-cream)]/60 space-y-2.5"
      >
        <p className="text-xs font-semibold text-[var(--color-ink)]">
          الإبلاغ عن تعليق مخالف لمراجعته من قِبل المشرفين:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            aria-label="سبب الإبلاغ عن التعليق"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="h-10 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-ink)]"
          >
            <option value="محتوى مسيء أو غير لائق">محتوى مسيء أو غير لائق</option>
            <option value="معلومات مضللة">معلومات مضللة</option>
            <option value="رسالة دعائية أو سبام">رسالة دعائية أو سبام</option>
            <option value="مخالفة شروط المنصة">مخالفة شروط المنصة</option>
          </select>
          <input
            type="text"
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="تفاصيل إضافية (اختياري)..."
            className="h-10 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-ink)]"
          />
        </div>
        {reportError && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            {reportError}
          </p>
        )}
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={reportingId === item.id}
            className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[var(--color-green)] hover:bg-[var(--color-green-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {reportingId === item.id ? 'جاري الإرسال...' : 'إرسال البلاغ'}
          </button>
          <button
            type="button"
            onClick={() => {
              setReportTargetId(null);
              setReportDetails('');
              setReportError('');
            }}
            className="min-h-[40px] px-4 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-ink)] cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </form>
    );
  };

  const renderBodyOrEditor = (item: ListingComment) => {
    if (editingId === item.id) {
      return (
        <form onSubmit={(e) => handleSaveEdit(e, item.id)} className="mt-2.5 space-y-2">
          <textarea
            rows={3}
            maxLength={MAX_COMMENT_CHARS}
            value={editingBody}
            onChange={(e) => {
              setEditingBody(e.target.value);
              if (editError) setEditError('');
            }}
            aria-label="تعديل نص التعليق"
            className="w-full p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-green-ink)]"
          />
          {editError && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-300">
              {editError}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--color-muted)] tabular-nums">
              {editingBody.trim().length} / {MAX_COMMENT_CHARS}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setEditingBody('');
                  setEditError('');
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-muted)] hover:bg-[var(--color-cream)] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[var(--color-green)] hover:bg-[var(--color-green-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingEdit ? 'جاري الحفظ...' : 'حفظ التعديل'}
              </button>
            </div>
          </div>
        </form>
      );
    }

    return (
      <p className="mt-2 text-[14px] sm:text-[15px] text-[var(--color-ink)] leading-[1.7] whitespace-pre-line break-words">
        {renderFormattedBody(item.body)}
      </p>
    );
  };

  const charLength = questionBody.trim().length;
  const charPercent = Math.min(100, Math.round((charLength / MAX_COMMENT_CHARS) * 100));

  return (
    <section
      id="listing-comments-section"
      aria-labelledby="listing-comments-heading"
      className="listing-detail-card bg-white dark:bg-[var(--color-surface)] rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] overflow-hidden"
    >
      {/* Editorial Q&A Header & Summary Metrics */}
      <div className="p-5 sm:p-6 border-b border-[#e5e7eb] dark:border-[var(--color-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#8C6635] dark:text-[#C79A54]">
            <MessageCircle size={19} aria-hidden="true" />
            <h2
              id="listing-comments-heading"
              className="font-display text-[19px] font-semibold text-[var(--color-ink)]"
            >
              الأسئلة والتعليقات العامة ({totalCount.toLocaleString('en-US')})
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            استفسر مباشرة عن المواصفات، التحصين البيطري، المعاينة أو التوصيل — وتظهر الإجابة لجميع المشترين.
          </p>
        </div>

        {isPublished && (
          <div className="flex items-center gap-4 shrink-0 text-[12px] text-[var(--color-muted)]">
            <div>
              <div>الأسئلة</div>
              <div className="font-display text-[15px] font-semibold text-[var(--color-ink)] tabular-nums">
                {totalThreads.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <div>تمت إجابتها</div>
              <div className="font-display text-[15px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {answeredLoadedCount.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <div>الردود</div>
              <div className="font-display text-[15px] font-semibold text-[var(--color-ink)] tabular-nums">
                {totalRepliesCount.toLocaleString('en-US')}
              </div>
            </div>
          </div>
        )}
      </div>

      {!isPublished ? (
        <div className="p-6 sm:p-8 text-center">
          <p className="text-sm font-semibold text-[var(--color-ink)]">
            الأسئلة والتعليقات العامة غير مفعّلة لهذا الإعلان حالياً
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            تُفتح الأسئلة والتعليقات تلقائياً بعد اعتماد الإعلان ونشره في السوق.
          </p>
        </div>
      ) : (
        <div className="p-5 sm:p-6 space-y-6">
          {/* Interactive Composer */}
          {currentUser ? (
            <form onSubmit={handlePostQuestion} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    aria-hidden="true"
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-display text-xs font-bold ${
                      isListingOwner
                        ? 'bg-[#3D2E20] text-[#C79A54]'
                        : 'bg-[var(--color-cream)] text-[var(--color-green-ink)] border border-[var(--color-border)]'
                    }`}
                  >
                    {getCommentInitials(currentUser.name)}
                  </div>
                  <label
                    htmlFor="new-listing-comment"
                    className="text-xs sm:text-sm font-bold text-[var(--color-ink)]"
                  >
                    {isListingOwner
                      ? 'أضف توضيحاً أو ملاحظة عامة للمشترين'
                      : 'اطرح سؤالك أو تعليقك للمربي'}
                  </label>
                </div>
                <span className="text-[11px] text-[var(--color-muted)] hidden sm:inline">
                  اضغط Ctrl + Enter للإرسال السريع
                </span>
              </div>

              {/* Quick Question Templates */}
              {!isListingOwner && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--color-muted)] inline-flex items-center gap-1 ml-1">
                    <Sparkles size={12} className="text-[var(--color-gold)]" aria-hidden="true" />
                    <span>أسئلة جاهزة:</span>
                  </span>
                  {BUYER_QUICK_QUESTIONS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleApplyQuickQuestion(item.text)}
                      className="min-h-[32px] px-3 py-1 rounded-lg border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white hover:border-[#C79A54]/50 text-xs font-medium text-[var(--color-ink)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <textarea
                  ref={questionTextareaRef}
                  id="new-listing-comment"
                  rows={3}
                  maxLength={MAX_COMMENT_CHARS}
                  value={questionBody}
                  onChange={(e) => {
                    setQuestionBody(e.target.value);
                    if (questionError) setQuestionError('');
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !submittingQuestion) {
                      e.preventDefault();
                      void submitQuestion();
                    }
                  }}
                  placeholder={
                    isListingOwner
                      ? 'اكتب توضيحاً عاماً حول العرض، التغذية، أو مواعيد المعاينة والتسليم...'
                      : 'مثال: هل يتوفر التوصيل إلى مدينتي، وما موعد المعاينة المتاح؟'
                  }
                  className="w-full p-3 rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] text-[15px] text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/75 focus:outline-none focus:border-[#C79A54] transition-colors"
                />
                <div className="mt-1.5 h-0.5 w-full rounded-full bg-[var(--color-border)]/70 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      charPercent >= 90
                        ? 'bg-red-500'
                        : charPercent >= 70
                        ? 'bg-[var(--color-gold)]'
                        : 'bg-[var(--color-green-ink)]'
                    }`}
                    style={{ width: `${charPercent}%` }}
                  />
                </div>
              </div>

              {questionError && (
                <p
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
                >
                  {questionError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)]">
                  <span className="tabular-nums">
                    {charLength} / {MAX_COMMENT_CHARS} حرف
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>الأسئلة العلنية تساعد جميع المربين والمشترين</span>
                </div>
                <button
                  type="submit"
                  disabled={submittingQuestion}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--color-green)] hover:bg-[var(--color-green-hover)] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {submittingQuestion ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Send size={14} aria-hidden="true" />
                  )}
                  <span>{submittingQuestion ? 'جاري النشر...' : 'نشر السؤال'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="p-4 rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-transparent flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--color-ink)]">
                  لديك استفسار حول هذا العرض؟
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  سجّل الدخول لطرح سؤالك على المربي أو استخدام أسئلة الاستفسار السريعة ومتابعة الإجابة مباشرة.
                </p>
              </div>
              <button
                type="button"
                onClick={onRequireAuth}
                className="min-h-[44px] px-5 rounded-xl bg-[var(--color-green)] hover:bg-[var(--color-green-hover)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <LogIn size={14} aria-hidden="true" />
                <span>تسجيل الدخول للمشاركة</span>
              </button>
            </div>
          )}

          {/* Filter, Search & Sort Controls */}
          {totalThreads > 0 && (
            <div className="pt-4 border-t border-[var(--color-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="تصفية الأسئلة"
                className="flex items-center gap-4 border-b border-[#e5e7eb] dark:border-[var(--color-border)] overflow-x-auto no-scrollbar max-w-full"
              >
                {[
                  {
                    id: 'all' as const,
                    label: `الكل (${threads.length.toLocaleString('en-US')})`,
                  },
                  {
                    id: 'answered' as const,
                    label: `تمت الإجابة (${answeredLoadedCount.toLocaleString('en-US')})`,
                  },
                  {
                    id: 'unanswered' as const,
                    label: `بانتظار الرد (${unansweredLoadedCount.toLocaleString('en-US')})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={filterMode === tab.id}
                    onClick={() => setFilterMode(tab.id)}
                    className={`min-h-[40px] px-1 text-[13px] font-medium whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer tabular-nums ${
                      filterMode === tab.id
                        ? 'border-[#C79A54] text-[var(--color-ink)]'
                        : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث داخل الأسئلة..."
                    aria-label="ابحث داخل الأسئلة والتعليقات"
                    className="w-full h-10 pr-9 pl-8 rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] text-[13px] text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[#C79A54]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="مسح البحث"
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="ترتيب الأسئلة"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as ThreadSort)}
                  className="h-10 px-3 rounded-[10px] border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-[var(--color-surface)] text-[13px] font-medium text-[var(--color-ink)] focus:outline-none focus:border-[#C79A54] cursor-pointer"
                >
                  <option value="newest">الأحدث أولاً</option>
                  <option value="oldest">الأقدم أولاً</option>
                  <option value="most_replies">الأكثر ردوداً</option>
                </select>
              </div>
            </div>
          )}

          {/* Comments List */}
          {loadError && (
            <p
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
            >
              {loadError}
            </p>
          )}

          {loadingInitial ? (
            <div className="py-10 text-center text-xs text-[var(--color-muted)] flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              <span>جاري تحميل الأسئلة والتعليقات...</span>
            </div>
          ) : threads.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-cream)]/25 space-y-2">
              <MessageCircle
                size={24}
                className="mx-auto text-[var(--color-muted)]"
                aria-hidden="true"
              />
              <p className="text-sm font-bold text-[var(--color-ink)]">
                لا توجد أسئلة أو تعليقات على هذا الإعلان بعد
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                كن أول من يطرح سؤالاً واضحاً للمربي حول المواصفات أو التحصين أو المعاينة.
              </p>
            </div>
          ) : visibleThreads.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-xl border border-[var(--color-border)] bg-[var(--color-cream)]/25 space-y-3">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                لا توجد أسئلة مطابقة للتصفية الحالية
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('all');
                    setSearchQuery('');
                  }}
                  className="min-h-[40px] px-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-cream)] cursor-pointer"
                >
                  إظهار جميع الأسئلة
                </button>
                {hasMore && (
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--color-green)] text-white text-xs font-semibold cursor-pointer"
                  >
                    تحميل المزيد من الأسئلة
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {visibleThreads.map((thread, idx) => {
                const hasSellerReply = thread.replies.some((r) => r.isSeller);
                const isExpandedReplies = Boolean(expandedReplyThreads[thread.id]);
                const displayedReplies =
                  thread.replies.length > 2 && !isExpandedReplies
                    ? thread.replies.slice(0, 2)
                    : thread.replies;
                const hiddenRepliesCount = Math.max(0, thread.replies.length - displayedReplies.length);

                return (
                  <article
                    key={thread.id}
                    id={`comment-${thread.id}`}
                    className={`py-5 first:pt-2 last:pb-2 space-y-3.5 transition-colors ${
                      highlightedCommentId === thread.id
                        ? 'ring-2 ring-[var(--color-gold)] bg-[var(--color-gold-soft)]/30 rounded-xl px-3.5 -mx-3.5'
                        : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 sm:gap-3.5">
                      {renderAuthorAvatar(thread, 'md')}
                      <div className="min-w-0 flex-1">
                        {renderCommentHeader(thread, {
                          threadIndex: idx + 1,
                          hasSellerReply,
                          repliesCount: thread.replies.length,
                        })}
                        {renderBodyOrEditor(thread)}
                        {renderCommentActions(thread, thread.id)}
                        {renderDeleteConfirm(thread)}
                        {renderReportForm(thread)}
                      </div>
                    </div>

                    {/* Thread Replies connected by vertical rail */}
                    {thread.replies.length > 0 && (
                      <div className="ms-4 sm:ms-8 space-y-2">
                        {displayedReplies.map((reply) => (
                          <div
                            key={reply.id}
                            id={`comment-${reply.id}`}
                            className={`py-2.5 ps-3 border-s-2 transition-colors ${
                              highlightedCommentId === reply.id
                                ? 'border-[#C79A54] bg-[#C79A54]/8'
                                : reply.isSeller
                                  ? 'border-[#C79A54] bg-white dark:bg-transparent'
                                  : 'border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-transparent'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 sm:gap-3">
                              {renderAuthorAvatar(reply, 'sm')}
                              <div className="min-w-0 flex-1">
                                {renderCommentHeader(reply)}
                                {renderBodyOrEditor(reply)}
                                {renderCommentActions(reply, thread.id)}
                                {renderDeleteConfirm(reply)}
                                {renderReportForm(reply)}
                              </div>
                            </div>
                          </div>
                        ))}

                        {hiddenRepliesCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReplyThreads((prev) => ({ ...prev, [thread.id]: true }))
                            }
                            className="min-h-[36px] px-3 text-xs font-semibold text-[var(--color-green-ink)] hover:underline cursor-pointer"
                          >
                            عرض {hiddenRepliesCount.toLocaleString('en-US')} ردود إضافية
                          </button>
                        )}
                      </div>
                    )}

                    {/* Inline Reply Composer for Any Signed-in Participant */}
                    {currentUser && replyTargetId === thread.id && (
                      <form
                        onSubmit={(e) => handlePostReply(e, thread.id)}
                        className="ms-4 sm:ms-8 p-4 rounded-xl border border-[#e5e7eb] dark:border-[var(--color-border)] bg-white dark:bg-transparent space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`reply-input-${thread.id}`}
                            className="text-xs font-bold text-[var(--color-green-ink)]"
                          >
                            {isListingOwner
                              ? `الرد المباشر بصفتك صاحب الإعلان على «${replyToAuthor || thread.authorName}»`
                              : `الرد على تعليق «${replyToAuthor || thread.authorName}»`}
                          </label>
                          <span className="text-[11px] text-[var(--color-muted)] hidden sm:inline">
                            Ctrl + Enter للإرسال
                          </span>
                        </div>

                        {isListingOwner && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {SELLER_QUICK_REPLIES.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setReplyError('');
                                  setReplyBody(preset.text);
                                }}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-green-ink)]/50 text-[11px] font-medium text-[var(--color-ink)] cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        )}

                        <textarea
                          ref={replyTextareaRef}
                          id={`reply-input-${thread.id}`}
                          rows={2}
                          maxLength={MAX_COMMENT_CHARS}
                          value={replyBody}
                          onChange={(e) => {
                            setReplyBody(e.target.value);
                            if (replyError) setReplyError('');
                          }}
                          onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !submittingReply) {
                              e.preventDefault();
                              void submitReply(thread.id);
                            }
                          }}
                          placeholder="اكتب ردك الواضح والمفيد..."
                          className="w-full p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-green-ink)]"
                        />
                        {replyError && (
                          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                            {replyError}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[var(--color-muted)] tabular-nums">
                            {replyBody.trim().length} / {MAX_COMMENT_CHARS}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTargetId(null);
                                setReplyToAuthor(null);
                                setReplyBody('');
                                setReplyError('');
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-muted)] hover:bg-[var(--color-surface)] cursor-pointer"
                            >
                              إلغاء
                            </button>
                            <button
                              type="submit"
                              disabled={submittingReply}
                              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[var(--color-green)] hover:bg-[var(--color-green-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <Send size={12} aria-hidden="true" />
                              <span>{submittingReply ? 'جاري الإرسال...' : 'إرسال الرد'}</span>
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Incremental Pagination Button */}
          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="min-h-[44px] px-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-cream)]/55 hover:bg-[var(--color-cream)] text-xs font-semibold text-[var(--color-ink)] inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {loadingMore ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <ChevronDown size={14} aria-hidden="true" />
                )}
                <span>
                  {loadingMore
                    ? 'جاري التحميل...'
                    : `عرض المزيد من الأسئلة (${Math.max(0, totalThreads - threads.length).toLocaleString('en-US')} متبقي)`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
