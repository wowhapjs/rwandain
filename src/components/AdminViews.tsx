import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  AnalyticsSummary,
  Article,
  ArticlePriority,
  Category,
  CategorySlug,
  PageId,
  UserInvite,
  UserProfile,
  UserRole,
} from '../types';
import {
  formatKigaliDate,
  formatUserFacingError,
  getCategoryLabel,
  getPriorityLabel,
  getStatusLabel,
  getTrashRemainingDays,
  resolveAuthorAvatar,
  resolveAuthorName,
} from '../utils/formatting';
import { isBootstrapAdminEmail } from '../services/newsroomService';
import { AuthorAvatar, DashboardIllustration, EmptyStateIllustration } from './BrandMark';

// ---------------------------------------------------------------------------
// Donut Chart Helper (Clean SVG, zero clutter)
// ---------------------------------------------------------------------------

function SimpleDonut({
  segments,
  centerLabel,
  centerValue,
}: {
  segments: { label: string; value: number; color: string }[];
  centerLabel: string;
  centerValue: number;
}) {
  const total = segments.reduce((acc, s) => acc + s.value, 0);
  const radius = 36;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;

  return (
    <div className="flex items-center gap-5">
      <div className="relative w-24 h-24 shrink-0">
        <svg viewBox="0 0 96 96" className="w-24 h-24 -rotate-90">
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="12"
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = seg.value / total;
              const dash = frac * circumference;
              const curOffset = offset;
              offset += dash;
              return (
                <circle
                  key={seg.label}
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-curOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-base font-extrabold text-[#202B33] tabular-nums leading-none">
            {centerValue}
          </span>
          <span className="text-[10px] text-gray-500 font-semibold mt-0.5">{centerLabel}</span>
        </div>
      </div>

      <div className="flex-1 space-y-1.5 min-w-0">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={seg.label} className="space-y-0.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-gray-700 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span>{seg.label}</span>
                </span>
                <span className="font-bold text-[#202B33] tabular-nums">
                  {seg.value} ({pct}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// P06: Admin Dashboard View
// ---------------------------------------------------------------------------

type FeedControlProps = {
  feedState: 'unknown' | 'building' | 'ready' | 'fallback';
  feedError: string | null;
  onRebuildFeed: () => void;
};
function FeedControl({feedState, feedError, onRebuildFeed}: FeedControlProps) {
  const status = {unknown:'Not checked', building:'Rebuilding…', ready:'Ready · 1 document per public load', fallback:'Legacy reader active'}[feedState];
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white p-3 text-xs">
    <div className="min-w-0"><strong className="text-[#202B33]">Public feed</strong><span className="ml-2 text-gray-600">{status}</span>
      {feedError && <p role="alert" className="text-red-700 mt-1 break-words">{feedError}</p>}</div>
    <button type="button" onClick={onRebuildFeed} disabled={feedState === 'building'} className="min-h-[40px] px-3 rounded-lg border border-gray-300 font-semibold disabled:opacity-50">Rebuild public feed</button>
  </div>;
}

interface AdminDashboardViewProps extends FeedControlProps {
  articles: Article[];
  users: UserProfile[];
  categories?: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  currentUser?: UserProfile | null;
  analytics: AnalyticsSummary | null;
  analyticsError: boolean;
  analyticsLoading: boolean;
  onLoadAnalytics: () => void;
  loading: boolean;
  onRefresh: () => void;
  onJumpToApproval: (
    tab: 'pending_review' | 'published' | 'unpublished' | 'revision_required' | 'all' | 'trash'
  ) => void;
  onReviewArticle: (article: Article) => void;
  onNavigatePage: (page: PageId) => void;
}

export function AdminDashboardView({
  articles,
  users,
  categories,
  authorNames,
  authorAvatars,
  currentUser,
  analytics,
  analyticsError, analyticsLoading, onLoadAnalytics,
  loading,
  onRefresh,
  onJumpToApproval,
  onReviewArticle,
  onNavigatePage, feedState, feedError, onRebuildFeed,
}: AdminDashboardViewProps) {
  const activeArticles = useMemo(() => articles.filter((a) => !a.is_deleted), [articles]);

  const statusCounts = useMemo(() => {
    const counts = {
      published: 0,
      pending_review: 0,
      unpublished: 0,
      revision_required: 0,
      draft: 0,
    };
    for (const a of activeArticles) {
      counts[a.status] += 1;
    }
    return counts;
  }, [activeArticles]);

  const userCounts = useMemo(() => {
    let admins = 0;
    let reporters = 0;
    let readers = 0;
    for (const u of users) {
      if (u.role === 'admin') admins += 1;
      else if (u.role === 'reporter') reporters += 1;
      else readers += 1;
    }
    return { admins, reporters, readers };
  }, [users]);

  const pendingQueue = useMemo(
    () => activeArticles.filter((a) => a.status === 'pending_review').slice(0, 5),
    [activeArticles]
  );

  const maxDailyPV = useMemo(() => {
    if (!analytics) return 1;
    return Math.max(1, ...analytics.dailySeries.map((d) => d.views));
  }, [analytics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#202B33]">Admin Dashboard</h2>
          <p className="text-xs text-gray-500">
            Newsroom publishing health, editorial queue, and live audience metrics (Africa/Kigali).
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="min-h-[40px] px-3.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      <FeedControl {...{feedState, feedError, onRebuildFeed}} />

      {/* Hero Total Articles Card (#EFB927) + KPI Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <button
          type="button"
          onClick={() => onJumpToApproval('all')}
          className="lg:col-span-5 text-left rounded-2xl bg-[#EFB927] p-5 flex items-center justify-between gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#202B33]/80">
              Total Articles
            </p>
            <p className="text-4xl font-extrabold text-[#202B33] tabular-nums">
              {activeArticles.length}
            </p>
            <p className="text-xs font-semibold text-[#202B33]/85">
              Tap to view full editorial archive →
            </p>
          </div>
          <DashboardIllustration className="w-28 h-24 shrink-0" />
        </button>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => onJumpToApproval('published')}
            className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-[#439839] transition-colors"
          >
            <p className="text-xs font-semibold text-gray-500">Published</p>
            <p className="text-2xl font-extrabold text-[#439839] tabular-nums mt-1">
              {statusCounts.published}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onJumpToApproval('pending_review')}
            className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-[#5684FF] transition-colors"
          >
            <p className="text-xs font-semibold text-gray-500">Pending Review</p>
            <p className="text-2xl font-extrabold text-[#5684FF] tabular-nums mt-1">
              {statusCounts.pending_review}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onJumpToApproval('unpublished')}
            className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-amber-500 transition-colors"
          >
            <p className="text-xs font-semibold text-gray-500">Unpublished</p>
            <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
              {statusCounts.unpublished}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onJumpToApproval('revision_required')}
            className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-[#C60060] transition-colors"
          >
            <p className="text-xs font-semibold text-gray-500">Revision Req.</p>
            <p className="text-2xl font-extrabold text-[#C60060] tabular-nums mt-1">
              {statusCounts.revision_required}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onJumpToApproval('all')}
            className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-gray-400 transition-colors col-span-2 sm:col-span-1"
          >
            <p className="text-xs font-semibold text-gray-500">Drafts</p>
            <p className="text-2xl font-extrabold text-[#202B33] tabular-nums mt-1">
              {statusCounts.draft}
            </p>
          </button>
        </div>
      </div>

      {/* Staff & Readers Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigatePage('P12')}
          className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-[#5684FF] flex items-center justify-between"
        >
          <div>
            <p className="text-xs font-semibold text-gray-500">Reporters</p>
            <p className="text-2xl font-extrabold text-[#202B33] tabular-nums mt-0.5">
              {userCounts.reporters}
            </p>
          </div>
          <span className="text-xs font-bold text-[#365CCB]">Manage →</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('P12')}
          className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-[#5684FF] flex items-center justify-between"
        >
          <div>
            <p className="text-xs font-semibold text-gray-500">Administrators</p>
            <p className="text-2xl font-extrabold text-[#202B33] tabular-nums mt-0.5">
              {userCounts.admins}
            </p>
          </div>
          <span className="text-xs font-bold text-[#365CCB]">Roles →</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('P12')}
          className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-[#5684FF] flex items-center justify-between"
        >
          <div>
            <p className="text-xs font-semibold text-gray-500">Signed-In Readers</p>
            <p className="text-2xl font-extrabold text-[#202B33] tabular-nums mt-0.5">
              {userCounts.readers}
            </p>
          </div>
          <span className="text-xs font-bold text-[#365CCB]">Upgrade →</span>
        </button>
      </div>

      {/* Pending Review Queue Quick Card */}
      <section className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#202B33]">
            Pending Review Queue
          </h3>
          <button
            type="button"
            onClick={() => onJumpToApproval('pending_review')}
            className="text-xs font-bold text-[#365CCB] hover:underline"
          >
            Open Approval Queue →
          </button>
        </div>

        {pendingQueue.length === 0 ? (
          <p className="text-sm text-gray-500 py-2">
            All submitted articles have been reviewed.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {pendingQueue.map((art) => (
              <div
                key={art.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-bold text-[#202B33] truncate">{art.headline}</p>
                  <p className="text-xs text-gray-500 flex items-center gap-1.5 flex-wrap">
                    <AuthorAvatar
                      src={resolveAuthorAvatar(art.author_id, null, authorAvatars, currentUser, art.id)}
                      name={resolveAuthorName(art.author_id, art.author_name_snapshot, authorNames, currentUser, art.id)}
                      size="xs"
                    />
                    <span>
                      {resolveAuthorName(art.author_id, art.author_name_snapshot, authorNames, currentUser, art.id)} ·{' '}
                      {getCategoryLabel(art.category_id, categories)} ·{' '}
                      {formatKigaliDate(art.submitted_at || art.updated_at, true)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onReviewArticle(art)}
                  className="min-h-[38px] px-3.5 rounded-lg bg-[#5684FF] text-white text-xs font-bold hover:opacity-95"
                >
                  Review Article
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Analytics is opt-in because exact audience statistics scan raw events. */}
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div><h3 className="text-base font-extrabold text-[#202B33]">Audience analytics</h3>
          <p className="text-xs text-gray-500">Load exact 7-day statistics only when needed. Results are cached for 10 minutes.</p></div>
        <button type="button" disabled={analyticsLoading} onClick={onLoadAnalytics} className="min-h-[40px] px-3 border border-gray-300 rounded-lg text-xs font-semibold disabled:opacity-50">{analyticsLoading ? 'Loading…' : analytics ? 'Refresh analytics' : 'Load analytics'}</button>
      </div>
      {analyticsError || !analytics ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 text-center space-y-2">
          <p className="text-sm font-bold text-[#202B33]">{analyticsLoading ? 'Loading analytics…' : analyticsError ? 'Analytics unavailable.' : 'Analytics not loaded.'}</p>
          <p className="text-xs text-gray-500">
            {analyticsError ? 'Editorial publishing continues normally. Retry analytics separately.' : 'Publishing and approvals do not need a visit-event scan.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Daily Page Views */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-[#202B33]">Daily Page Views (7d)</h3>
                <p className="text-xs text-gray-500">Africa/Kigali daily rollup · 10 min refresh cooldown</p>
                <p className="text-xs text-gray-500">Last loaded: {new Date(analytics.lastUpdated).toLocaleTimeString('en-GB', { timeZone: 'Africa/Kigali', hour: '2-digit', minute: '2-digit' })} CAT</p>
              </div>
              <span className="text-xl font-extrabold text-[#5684FF] tabular-nums">
                {analytics.totalDailyPV}
              </span>
            </div>

            <div className="h-36 flex items-end justify-between gap-2 pt-4">
              {analytics.dailySeries.map((day) => {
                const heightPct = Math.max(8, Math.round((day.views / maxDailyPV) * 100));
                return (
                  <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[11px] font-bold text-gray-600 tabular-nums">
                      {day.views}
                    </span>
                    <div className="w-full max-w-[34px] bg-gray-100 rounded-t-md h-24 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-[#5684FF] rounded-t-md transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-gray-500">{day.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Page Views by Article */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#202B33]">Page Views by Article</h3>
            {analytics.articleViews.length === 0 ? (
              <p className="text-xs text-gray-500 py-6">
                No public article views recorded in the last 7 days yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {analytics.articleViews.map((row) => (
                  <div key={row.article_id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-[#202B33] truncate">{row.title}</span>
                    <span className="font-bold text-[#202B33] tabular-nums shrink-0">
                      {row.views} views
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* New vs Returning Visitors */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#202B33]">New vs. Returning Visitors</h3>
            <SimpleDonut
              centerLabel="Events"
              centerValue={
                analytics.visitorBreakdown.newCount +
                analytics.visitorBreakdown.returningCount +
                analytics.visitorBreakdown.unknownCount
              }
              segments={[
                { label: 'New', value: analytics.visitorBreakdown.newCount, color: '#439839' },
                { label: 'Returning', value: analytics.visitorBreakdown.returningCount, color: '#5684FF' },
                { label: 'Cookieless', value: analytics.visitorBreakdown.unknownCount, color: '#9CA3AF' },
              ]}
            />
          </div>

          {/* Device Analytics */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#202B33]">Device Analytics</h3>
            <SimpleDonut
              centerLabel="Devices"
              centerValue={
                analytics.deviceBreakdown.mobile +
                analytics.deviceBreakdown.desktop +
                analytics.deviceBreakdown.tablet +
                analytics.deviceBreakdown.unknown
              }
              segments={[
                { label: 'Mobile', value: analytics.deviceBreakdown.mobile, color: '#ED087A' },
                { label: 'Desktop', value: analytics.deviceBreakdown.desktop, color: '#5684FF' },
                { label: 'Tablet', value: analytics.deviceBreakdown.tablet, color: '#EFB927' },
              ]}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P05: Article Approval View
// ---------------------------------------------------------------------------

interface ArticleApprovalViewProps extends FeedControlProps {
  articles: Article[];
  categories?: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  currentUser?: UserProfile | null;
  reviewedVersions: Record<string, number>;
  activeTab: 'pending_review' | 'published' | 'unpublished' | 'revision_required' | 'all' | 'trash';
  page: number;
  selectedIds: string[];
  loading: boolean;
  onChangeTab: (
    tab: 'pending_review' | 'published' | 'unpublished' | 'revision_required' | 'all' | 'trash'
  ) => void;
  onChangePage: (page: number) => void;
  onChangeSelectedIds: (ids: string[]) => void;
  onRefresh: () => void;
  onReviewArticle: (article: Article) => void;
  onEditArticle: (article: Article) => void;
  onBulkApprove: (articlesToApprove: Article[]) => Promise<{
    publishedCount: number;
    failedItems: { id: string; headline: string; reason: string }[];
  }>;
  onQuickPriorityChange: (article: Article, priority: ArticlePriority) => Promise<void>;
  onQuickUnpublish: (article: Article) => Promise<boolean>;
  onQuickRepublish: (article: Article, priority: ArticlePriority) => Promise<boolean>;
  onMoveToTrash: (article: Article) => Promise<boolean>;
  onRestoreFromTrash: (article: Article) => Promise<boolean>;
  onPermanentDelete: (article: Article) => Promise<boolean>;
}

export function ArticleApprovalView({
  articles,
  categories,
  authorNames,
  authorAvatars,
  currentUser,
  reviewedVersions,
  activeTab,
  page,
  selectedIds,
  loading,
  onChangeTab,
  onChangePage,
  onChangeSelectedIds,
  onRefresh,
  onReviewArticle,
  onEditArticle,
  onBulkApprove,
  onQuickPriorityChange,
  onQuickUnpublish,
  onQuickRepublish,
  onMoveToTrash,
  onRestoreFromTrash,
  onPermanentDelete, feedState, feedError, onRebuildFeed,
}: ArticleApprovalViewProps) {
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<{
    publishedCount: number;
    failedItems: { id: string; headline: string; reason: string }[];
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [unpublishTarget, setUnpublishTarget] = useState<Article | null>(null);
  const [republishTarget, setRepublishTarget] = useState<Article | null>(null);
  const [republishPriority, setRepublishPriority] = useState<ArticlePriority>('normal');
  const [trashTarget, setTrashTarget] = useState<Article | null>(null);
  const [permDeleteTarget, setPermDeleteTarget] = useState<Article | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  const pageSize = 20;

  const activeArticles = useMemo(() => articles.filter((a) => !a.is_deleted), [articles]);
  const trashedArticles = useMemo(
    () =>
      articles
        .filter((a) => a.is_deleted === true)
        .sort(
          (a, b) =>
            new Date(b.deleted_at || b.updated_at).getTime() -
            new Date(a.deleted_at || a.updated_at).getTime()
        ),
    [articles]
  );

  const filtered = useMemo(() => {
    if (activeTab === 'trash') return trashedArticles;
    if (activeTab === 'all') return activeArticles;
    return activeArticles.filter((a) => a.status === activeTab);
  }, [activeArticles, trashedArticles, activeTab]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const eligibleArticles = useMemo(() => activeArticles.filter(a => a.status === 'pending_review' && reviewedVersions[a.id] === a.content_version), [activeArticles, reviewedVersions]);
  const eligibleIds = new Set(eligibleArticles.map(a => a.id));
  const selectedSet = new Set(selectedIds.filter(id => eligibleIds.has(id)));
  const selectedArticles = eligibleArticles.filter(a => selectedSet.has(a.id));
  const eligiblePageIds = pageItems.filter(a => eligibleIds.has(a.id)).map(a => a.id);
  const pageAllSelected = eligiblePageIds.length > 0 && eligiblePageIds.every(id => selectedSet.has(id));
  const pendingCount = activeArticles.filter(a => a.status === 'pending_review').length;

  const toggleSelect = (art: Article) => {
    if (bulkBusy || !eligibleIds.has(art.id)) return;
    onChangeSelectedIds(selectedSet.has(art.id) ? [...selectedSet].filter(id => id !== art.id) : [...selectedSet, art.id]);
  };
  const togglePage = () => {
    if (bulkBusy) return;
    onChangeSelectedIds(pageAllSelected ? [...selectedSet].filter(id => !eligiblePageIds.includes(id)) : [...new Set([...selectedSet, ...eligiblePageIds])]);
  };
  const handleConfirmBulk = async () => {
    if (bulkBusy || !selectedArticles.length) return;
    setBulkBusy(true);
    setActionError(null);
    try {
      const result = await onBulkApprove(selectedArticles);
      setBulkModalOpen(false);
      setBulkSummary(result);
      // Preserve failures for review/retry, never retain successfully published IDs.
      onChangeSelectedIds(result.failedItems.map(item => item.id));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Bulk publishing failed. Refresh before retrying.');
      setBulkModalOpen(false);
    } finally { setBulkBusy(false); }
  };

  const tabs: {
    id: 'pending_review' | 'published' | 'unpublished' | 'revision_required' | 'all' | 'trash';
    label: string;
    count: number;
  }[] = [
    {
      id: 'pending_review',
      label: 'Pending Review',
      count: activeArticles.filter((a) => a.status === 'pending_review').length,
    },
    {
      id: 'published',
      label: 'Published',
      count: activeArticles.filter((a) => a.status === 'published').length,
    },
    {
      id: 'unpublished',
      label: 'Unpublished',
      count: activeArticles.filter((a) => a.status === 'unpublished').length,
    },
    {
      id: 'revision_required',
      label: 'Revision Req.',
      count: activeArticles.filter((a) => a.status === 'revision_required').length,
    },
    { id: 'all', label: 'All Articles', count: activeArticles.length },
    { id: 'trash', label: 'Trash', count: trashedArticles.length },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#202B33]">Article Approval</h2>
          <p className="text-xs text-gray-500">
            Review submitted versions, manage homepage priority, or move unwanted stories to Trash.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="min-h-[40px] px-3 rounded-lg border border-gray-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {activeTab === 'pending_review' && (
            <button
              type="button"
              onClick={() => setBulkModalOpen(true)}
              disabled={!selectedArticles.length || loading || bulkBusy || feedState === 'building'}
              className="min-h-[40px] px-4 rounded-lg bg-[#439839] text-white text-xs font-bold disabled:opacity-40"
            >
              Publish Selected ({selectedArticles.length})
            </button>
          )}
        </div>
      </div>

      <FeedControl {...{feedState, feedError, onRebuildFeed}} />
      {/* Status Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              disabled={bulkBusy}
              className={`shrink-0 min-h-[38px] px-3 rounded-lg text-xs font-semibold border tabular-nums inline-flex items-center gap-1.5 ${
                active
                  ? t.id === 'trash'
                    ? 'bg-red-700 text-white border-red-700'
                    : 'bg-[#202B33] text-white border-[#202B33]'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
              }`}
            >
              {t.id === 'trash' && <Trash2 className="w-3.5 h-3.5" />}
              <span>
                {t.label} ({t.count})
              </span>
            </button>
          );
        })}
      </div>

      {activeTab === 'pending_review' && (
        <div className="rounded-xl border border-gray-200 bg-white p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold min-h-[40px]">
              <input type="checkbox" checked={pageAllSelected} disabled={!eligiblePageIds.length || bulkBusy || loading}
                ref={el => { if (el) el.indeterminate = !pageAllSelected && eligiblePageIds.some(id => selectedSet.has(id)); }}
                onChange={togglePage} className="w-4 h-4 accent-[#439839]" />
              Select this page ({eligiblePageIds.length})
            </label>
            <button type="button" disabled={!eligibleArticles.length || bulkBusy || loading} onClick={() => onChangeSelectedIds(eligibleArticles.map(a => a.id))} className="min-h-[40px] px-3 border rounded-lg font-semibold disabled:opacity-40">Select all reviewed ({eligibleArticles.length})</button>
            <button type="button" disabled={!selectedArticles.length || bulkBusy} onClick={() => onChangeSelectedIds([])} className="min-h-[40px] px-3 border rounded-lg disabled:opacity-40">Clear</button>
            <span className="ml-auto font-bold text-[#202B33]">{selectedArticles.length} selected</span>
          </div>
          <p className="text-xs text-gray-500">{eligibleArticles.length} ready to publish · {pendingCount - eligibleArticles.length} need latest-version review. Selection is preserved across pages.</p>
        </div>
      )}
      {activeTab === 'trash' && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <span>
            Deleted articles are stored in Trash for up to <strong>30 days</strong> and automatically purged afterward. You can also restore or permanently delete them here.
          </span>
        </div>
      )}

      {bulkSummary && (
        <div className="p-4 rounded-xl bg-white border border-gray-200 space-y-2 text-xs">
          <p className="font-bold text-[#202B33]">
            {bulkSummary.publishedCount} published; {bulkSummary.failedItems.length} not published
          </p>
          {bulkSummary.failedItems.length > 0 && (
            <ul className="list-disc pl-4 text-red-700 space-y-0.5">
              {bulkSummary.failedItems.map((item) => (
                <li key={item.id}>
                  <strong>{item.headline}</strong>: {item.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {actionError && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {actionError}
        </div>
      )}

      {pageItems.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl py-14 text-center space-y-2">
          <EmptyStateIllustration kind="articles" className="w-16 h-16 mx-auto" />
          <p className="text-sm font-bold text-[#202B33]">
            {activeTab === 'trash' ? 'Trash is empty' : 'No articles in this tab'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pageItems.map((art) => {
            const isReviewed = reviewedVersions[art.id] === art.content_version;
            const canBulkSelect = art.status === 'pending_review' && isReviewed;
            const daysLeft = getTrashRemainingDays(art.trash_expires_at);

            return (
              <div
                key={art.id}
                className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 w-full sm:flex-1">
                  {activeTab === 'pending_review' && (
                    <input
                      type="checkbox"
                      checked={selectedSet.has(art.id)}
                      disabled={!canBulkSelect || bulkBusy || loading}
                      aria-label={`Select ${art.headline || 'untitled article'} for publishing`}
                      onChange={() => toggleSelect(art)}
                      title={
                        canBulkSelect
                          ? 'Select for bulk approval'
                          : 'Open Review Article first before bulk approval (X06)'
                      }
                      className="mt-1 w-4 h-4 accent-[#439839] disabled:opacity-40 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      <span
                        className={
                          activeTab === 'trash'
                            ? 'text-red-700'
                            : art.status === 'unpublished'
                            ? 'text-amber-700'
                            : art.status === 'published'
                            ? 'text-[#439839]'
                            : 'text-[#365CCB]'
                        }
                      >
                        {activeTab === 'trash' ? 'Trash' : getStatusLabel(art.status)}
                      </span>
                      {' · '}
                      {getCategoryLabel(art.category_id, categories)}
                      {activeTab !== 'trash' && ` · Priority: ${getPriorityLabel(art.priority)}`}
                    </p>
                    <h3 className="text-base font-bold text-[#202B33] leading-snug break-words">
                      {art.headline || '(Untitled Draft)'}
                    </h3>
                    <div className="text-xs text-gray-500 flex flex-wrap items-center gap-1.5">
                      <AuthorAvatar
                        src={resolveAuthorAvatar(art.author_id, null, authorAvatars, currentUser, art.id)}
                        name={resolveAuthorName(art.author_id, art.author_name_snapshot, authorNames, currentUser, art.id)}
                        size="xs"
                      />
                      <span>
                        By {resolveAuthorName(art.author_id, art.author_name_snapshot, authorNames, currentUser, art.id)}
                      </span>
                      <span>·</span>
                      {activeTab === 'trash' ? (
                        <>
                          <span>Deleted {formatKigaliDate(art.deleted_at || art.updated_at, true)}</span>
                          {daysLeft !== null && (
                            <span className="text-amber-700 font-semibold">
                              {' · '}
                              {daysLeft > 0
                                ? `Deletes in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`
                                : 'Expiring soon'}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <span>Updated {formatKigaliDate(art.updated_at, true)}</span>
                          {art.status === 'pending_review' && !isReviewed && (
                            <span className="text-amber-700 font-semibold">
                              {' · '}Review latest v{art.content_version} before bulk approval
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    {activeTab !== 'trash' && art.status === 'revision_required' && art.revision_note && (
                      <p className="text-xs text-[#C60060] line-clamp-2 pt-0.5">
                        Revision note: {art.revision_note}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100">
                  {activeTab === 'trash' ? (
                    <>
                      <button
                        type="button"
                        disabled={modalBusy}
                        onClick={async () => {
                          setActionError(null);
                          setModalBusy(true);
                          try {
                            await onRestoreFromTrash(art);
                          } catch (err) {
                            setActionError(
                              formatUserFacingError(err, 'Unable to restore article.')
                            );
                          } finally {
                            setModalBusy(false);
                          }
                        }}
                        className="min-h-[38px] px-3 rounded-lg border border-[#5684FF] bg-white text-[#365CCB] hover:bg-blue-50 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                      <button
                        type="button"
                        disabled={modalBusy}
                        onClick={() => setPermDeleteTarget(art)}
                        className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white hover:bg-red-700 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Forever</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {(art.status === 'published' || art.status === 'unpublished') && (
                        <select
                          aria-label={`Priority for ${art.headline}`}
                          value={art.priority}
                          onChange={(e) => {
                            setActionError(null);
                            void onQuickPriorityChange(art, e.target.value as ArticlePriority).catch(
                              (err) =>
                                setActionError(
                                  formatUserFacingError(err, 'Unable to update priority.')
                                )
                            );
                          }}
                          className="min-h-[36px] px-2 rounded-lg border border-gray-300 text-xs font-semibold bg-white"
                        >
                          <option value="normal">Normal</option>
                          <option value="important">Important</option>
                          <option value="headline">Headline</option>
                        </select>
                      )}

                      {/* Icon-only Edit button (available for all active statuses including published) */}
                      <button
                        type="button"
                        onClick={() => onEditArticle(art)}
                        title="Edit"
                        aria-label={`Edit ${art.headline || 'article'}`}
                        className="group/tip relative w-9 h-9 rounded-lg border border-[#5684FF] bg-white text-[#365CCB] hover:bg-blue-50 flex items-center justify-center shrink-0"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#202B33] px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 z-20">
                          Edit
                        </span>
                      </button>

                      {/* Icon-only Inspect / Review & Publish button */}
                      <button
                        type="button"
                        onClick={() => onReviewArticle(art)}
                        title={
                          art.status === 'pending_review' ||
                          art.status === 'revision_required' ||
                          art.status === 'unpublished'
                            ? 'Review & Publish'
                            : 'Inspect'
                        }
                        aria-label={
                          art.status === 'pending_review' ||
                          art.status === 'revision_required' ||
                          art.status === 'unpublished'
                            ? `Review & Publish ${art.headline || 'article'}`
                            : `Inspect ${art.headline || 'article'}`
                        }
                        className="group/tip relative w-9 h-9 rounded-lg bg-[#5684FF] text-white hover:opacity-95 flex items-center justify-center shrink-0"
                      >
                        <Eye className="w-4 h-4" />
                        <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#202B33] px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 z-20">
                          {art.status === 'pending_review' ||
                          art.status === 'revision_required' ||
                          art.status === 'unpublished'
                            ? 'Review & Publish'
                            : 'Inspect'}
                        </span>
                      </button>

                      {/* Icon-only Re-publish button (unpublished only) */}
                      {art.status === 'unpublished' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRepublishPriority(art.priority || 'normal');
                            setRepublishTarget(art);
                          }}
                          title="Re-publish"
                          aria-label={`Re-publish ${art.headline || 'article'}`}
                          className="group/tip relative w-9 h-9 rounded-lg bg-[#439839] text-white hover:opacity-95 flex items-center justify-center shrink-0"
                        >
                          <Globe className="w-4 h-4" />
                          <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#202B33] px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 z-20">
                            Re-publish
                          </span>
                        </button>
                      )}

                      {/* Icon-only Unpublish button (published only) */}
                      {art.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => setUnpublishTarget(art)}
                          title="Unpublish"
                          aria-label={`Unpublish ${art.headline || 'article'}`}
                          className="group/tip relative w-9 h-9 rounded-lg border border-amber-300 bg-white text-amber-800 hover:bg-amber-50 flex items-center justify-center shrink-0"
                        >
                          <EyeOff className="w-4 h-4" />
                          <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#202B33] px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 z-20">
                            Unpublish
                          </span>
                        </button>
                      )}

                      {/* Icon-only Delete (Move to Trash) button */}
                      <button
                        type="button"
                        onClick={() => setTrashTarget(art)}
                        title="Delete"
                        aria-label={`Delete ${art.headline || 'article'}`}
                        className="group/tip relative w-9 h-9 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#202B33] px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 z-20">
                          Delete
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs">
          <span className="text-gray-500 tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onChangePage(safePage - 1)}
              className="min-h-[38px] px-3 rounded-lg border border-gray-300 bg-white font-semibold disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => onChangePage(safePage + 1)}
              className="min-h-[38px] px-3 rounded-lg border border-gray-300 bg-white font-semibold disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">
              Publish {selectedArticles.length} Selected Articles?
            </h3>
            <p className="text-sm text-gray-600">
              Each selected reviewed article is published with its current priority and checked for version conflicts. The public feed is rebuilt once after the batch.
            </p>
            <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 p-2 space-y-1 text-xs">
              {selectedArticles.map(a => <div key={a.id} className="flex justify-between gap-2"><span className="break-words">{a.headline || '(Untitled)'}</span><span className="shrink-0 text-gray-500">v{a.content_version} · {getPriorityLabel(a.priority)}</span></div>)}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                disabled={bulkBusy}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulk}
                disabled={bulkBusy || !selectedArticles.length || loading || feedState === 'building'}
                className="min-h-[42px] px-4 rounded-lg bg-[#439839] text-white text-sm font-bold disabled:opacity-60"
              >
                {bulkBusy ? 'Publishing...' : 'Publish Selected'}
              </button>
            </div>
          </div>
        </div>
      )}

      {unpublishTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">Unpublish Story?</h3>
            <p className="text-sm text-gray-600">
              &ldquo;{unpublishTarget.headline}&rdquo; will be removed from public pages and moved to the <strong>Unpublished</strong> tab with Normal priority.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnpublishTarget(null)}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = unpublishTarget;
                  setUnpublishTarget(null);
                  try {
                    await onQuickUnpublish(target);
                  } catch (err) {
                    setActionError(formatUserFacingError(err, 'Unpublish failed.'));
                  }
                }}
                className="min-h-[42px] px-4 rounded-lg bg-red-600 text-white text-sm font-bold"
              >
                Confirm Unpublish
              </button>
            </div>
          </div>
        </div>
      )}

      {republishTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">Re-publish Story?</h3>
            <p className="text-sm text-gray-600">
              &ldquo;{republishTarget.headline}&rdquo; will go live on Rwanda in immediately with the selected priority.
            </p>
            <div className="space-y-1.5">
              <label htmlFor="republish-priority" className="block text-xs font-bold text-gray-700">
                Publishing Priority
              </label>
              <select
                id="republish-priority"
                value={republishPriority}
                disabled={modalBusy}
                onChange={(e) => setRepublishPriority(e.target.value as ArticlePriority)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-gray-300 text-sm font-semibold bg-white"
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="headline">Headline</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={modalBusy}
                onClick={() => setRepublishTarget(null)}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={modalBusy}
                onClick={async () => {
                  const target = republishTarget;
                  setModalBusy(true);
                  setActionError(null);
                  try {
                    await onQuickRepublish(target, republishPriority);
                    setRepublishTarget(null);
                  } catch (err) {
                    setRepublishTarget(null);
                    setActionError(formatUserFacingError(err, 'Re-publish failed.'));
                  } finally {
                    setModalBusy(false);
                  }
                }}
                className="min-h-[42px] px-4 rounded-lg bg-[#439839] text-white text-sm font-bold disabled:opacity-60"
              >
                {modalBusy ? 'Publishing...' : 'Confirm Re-publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {trashTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">Move Article to Trash?</h3>
            <p className="text-sm text-gray-600">
              &ldquo;{trashTarget.headline || '(Untitled Draft)'}&rdquo; will be unpublished immediately (if live) and kept in <strong>Trash</strong> for up to 30 days before permanent deletion.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={modalBusy}
                onClick={() => setTrashTarget(null)}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={modalBusy}
                onClick={async () => {
                  const target = trashTarget;
                  setModalBusy(true);
                  setActionError(null);
                  try {
                    await onMoveToTrash(target);
                    setTrashTarget(null);
                  } catch (err) {
                    setTrashTarget(null);
                    setActionError(formatUserFacingError(err, 'Unable to move to Trash.'));
                  } finally {
                    setModalBusy(false);
                  }
                }}
                className="min-h-[42px] px-4 rounded-lg bg-red-600 text-white text-sm font-bold disabled:opacity-60"
              >
                {modalBusy ? 'Moving...' : 'Move to Trash'}
              </button>
            </div>
          </div>
        </div>
      )}

      {permDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-red-700">Permanently Delete Article?</h3>
            <p className="text-sm text-gray-600">
              This will permanently erase &ldquo;{permDeleteTarget.headline || '(Untitled Draft)'}&rdquo; along with its attached photos, keywords, and comments. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={modalBusy}
                onClick={() => setPermDeleteTarget(null)}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={modalBusy}
                onClick={async () => {
                  const target = permDeleteTarget;
                  setModalBusy(true);
                  setActionError(null);
                  try {
                    await onPermanentDelete(target);
                    setPermDeleteTarget(null);
                  } catch (err) {
                    setPermDeleteTarget(null);
                    setActionError(formatUserFacingError(err, 'Permanent delete failed.'));
                  } finally {
                    setModalBusy(false);
                  }
                }}
                className="min-h-[42px] px-4 rounded-lg bg-red-600 text-white text-sm font-bold disabled:opacity-60"
              >
                {modalBusy ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P12: User Management View (Role Upgrades & Invites)
// ---------------------------------------------------------------------------

interface UserManagementViewProps {
  users: UserProfile[];
  invites: UserInvite[];
  currentUser: UserProfile;
  loading: boolean;
  onRefresh: () => void;
  onUpdateUser: (userId: string, role: UserRole, isActive: boolean) => Promise<void>;
  onCreateInvite: (email: string, displayName: string, role: 'reporter' | 'admin') => Promise<void>;
  onDeleteInvite: (email: string) => Promise<void>;
}

export function UserManagementView({
  users,
  invites,
  currentUser,
  loading,
  onRefresh,
  onUpdateUser,
  onCreateInvite,
  onDeleteInvite,
}: UserManagementViewProps) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'reporter' | 'admin'>('reporter');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const filteredUsers = useMemo(() => {
    if (roleFilter === 'all') return users;
    return users.filter((u) => u.role === roleFilter);
  }, [users, roleFilter]);

  const handleRoleChange = async (target: UserProfile, nextRole: UserRole) => {
    if (isBootstrapAdminEmail(target.email) && nextRole !== 'admin') {
      setFeedback({ type: 'err', text: 'Bootstrap administrators cannot be demoted.' });
      return;
    }
    setBusyId(target.id);
    setFeedback(null);
    try {
      await onUpdateUser(target.id, nextRole, target.is_active);
      setFeedback({
        type: 'ok',
        text: `Updated ${target.email} role to ${nextRole}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update role.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (target: UserProfile) => {
    if (target.id === currentUser.id || isBootstrapAdminEmail(target.email)) {
      setFeedback({ type: 'err', text: 'Cannot deactivate your own or bootstrap admin account.' });
      return;
    }
    setBusyId(target.id);
    setFeedback(null);
    try {
      await onUpdateUser(target.id, target.role, !target.is_active);
      setFeedback({
        type: 'ok',
        text: `${target.email} is now ${!target.is_active ? 'active' : 'deactivated'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update account status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim().includes('@')) {
      setFeedback({ type: 'err', text: 'Enter a valid Google email address.' });
      return;
    }
    setBusyId('invite');
    setFeedback(null);
    try {
      await onCreateInvite(inviteEmail.trim(), inviteName.trim() || inviteEmail.split('@')[0], inviteRole);
      setInviteOpen(false);
      setInviteEmail('');
      setInviteName('');
      setInviteRole('reporter');
      setFeedback({ type: 'ok', text: 'Staff pre-approval saved.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save pre-approval.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#202B33]">User &amp; Role Management</h2>
          <p className="text-xs text-gray-500">
            First-time Google users enter as Readers. Upgrade verified staff to Reporter or Admin here.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="min-h-[40px] px-3 rounded-lg border border-gray-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="min-h-[40px] px-4 rounded-lg bg-[#5684FF] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            <span>Pre-Approve Staff</span>
          </button>
        </div>
      </div>

      {/* Role Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {(['all', 'reader', 'reporter', 'admin'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRoleFilter(r)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border capitalize ${
              roleFilter === r
                ? 'bg-[#202B33] text-white border-[#202B33]'
                : 'bg-white text-gray-700 border-gray-200'
            }`}
          >
            {r === 'all' ? `All (${users.length})` : `${r}s (${users.filter((u) => u.role === r).length})`}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-green-50 border-green-200 text-green-900'
          }`}
        >
          {feedback.type === 'err' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#439839] shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Signed-in Users Table / Cards */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden divide-y divide-gray-100">
        {filteredUsers.length === 0 ? (
          <p className="p-6 text-sm text-gray-500 text-center">No accounts in this filter.</p>
        ) : (
          filteredUsers.map((u) => {
            const isProtected = isBootstrapAdminEmail(u.email);
            const isSelf = u.id === currentUser.id;
            const busy = busyId === u.id;

            return (
              <div
                key={u.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 w-full sm:flex-1">
                  <AuthorAvatar
                    src={u.photo_url}
                    name={u.display_name}
                    size="md"
                    fallbackInitials
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#202B33] truncate">
                        {u.display_name}
                      </p>
                      {isProtected && (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#365CCB] inline-flex items-center gap-0.5 shrink-0">
                          <Shield className="w-3 h-3" />
                          Primary Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 truncate">{u.email}</p>
                    <p className="text-[11px] text-gray-400">
                      {u.is_active ? 'Active' : 'Deactivated'} · Joined {formatKigaliDate(u.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto shrink-0">
                  <select
                    aria-label={`Role for ${u.email}`}
                    disabled={busy || isProtected}
                    value={u.role}
                    onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                    className="min-h-[38px] px-3 rounded-lg border border-gray-300 text-xs font-bold bg-white disabled:bg-gray-100 capitalize"
                  >
                    <option value="reader">Reader</option>
                    <option value="reporter">Reporter</option>
                    <option value="admin">Admin</option>
                  </select>

                  {!isProtected && !isSelf && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleActive(u)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                        u.is_active
                          ? 'border-red-200 text-red-700 hover:bg-red-50'
                          : 'border-green-200 text-[#439839] hover:bg-green-50'
                      }`}
                    >
                      {u.is_active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                      <span>{u.is_active ? 'Deactivate' : 'Activate'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pre-approved Invites */}
      {invites.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-extrabold text-[#202B33]">Pre-Approved Staff Invites</h3>
          <div className="divide-y divide-gray-100">
            {invites.map((inv) => (
              <div key={inv.email} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#202B33] truncate">{inv.email}</p>
                  <p className="text-gray-500 capitalize">
                    {inv.display_name} · Will receive {inv.role} on first Google sign-in
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteInvite(inv.email)}
                  aria-label={`Remove invite for ${inv.email}`}
                  className="min-w-[36px] min-h-[36px] rounded-lg text-red-600 hover:bg-red-50 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleInviteSubmit}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#202B33]">Pre-Approve Staff Account</h3>
            <p className="text-xs text-gray-600">
              When this Google email signs in for the first time, they will automatically receive the selected role instead of Reader.
            </p>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Google Email *</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="reporter@example.com"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Staff Name</label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Full name"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'reporter' | 'admin')}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  <option value="reporter">Reporter</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'invite'}
                className="min-h-[42px] px-4 rounded-lg bg-[#5684FF] text-white text-sm font-bold disabled:opacity-60"
              >
                {busyId === 'invite' ? 'Saving...' : 'Save Pre-Approval'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P13: Category Management View (Add, Delete empty categories, & Reorder 1..N)
// ---------------------------------------------------------------------------

interface CategoryManagementViewProps {
  categories: Category[];
  articles: Article[];
  draftOrders: Record<string, number>;
  onChangeOrder: (slug: CategorySlug, order: number) => void;
  onSaveOrder: () => Promise<void>;
  onCreateCategory: (name: string) => Promise<void>;
  onDeleteCategory: (categoryId: string) => Promise<void>;
}

export function CategoryManagementView({
  categories,
  articles,
  draftOrders,
  onChangeOrder,
  onSaveOrder,
  onCreateCategory,
  onDeleteCategory,
}: CategoryManagementViewProps) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [saving, setSaving] = useState(false);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const count = categories.length;
  const positions = useMemo(
    () => Array.from({ length: count }, (_, idx) => idx + 1),
    [count]
  );

  const articleCountByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const art of articles) {
      map[art.category_id] = (map[art.category_id] || 0) + 1;
    }
    return map;
  }, [articles]);

  const values = categories.map((c) => draftOrders[c.slug] ?? c.sort_order);
  const isUnique =
    count > 0 &&
    new Set(values).size === count &&
    values.every((v) => v >= 1 && v <= count);

  const handleSave = async () => {
    if (!isUnique) {
      setStatusMsg({
        type: 'err',
        text: `Each category must have a unique position from 1 to ${count}.`,
      });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      await onSaveOrder();
      setStatusMsg({
        type: 'ok',
        text: 'Category navigation order updated across public edition.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save category order.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCategoryName.trim().length < 2) {
      setStatusMsg({
        type: 'err',
        text: 'Category name must be at least 2 characters.',
      });
      return;
    }
    setMutatingId('create');
    setStatusMsg(null);
    try {
      await onCreateCategory(newCategoryName.trim());
      setNewCategoryName('');
      setStatusMsg({
        type: 'ok',
        text: 'New category added to public navigation.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create category.',
      });
    } finally {
      setMutatingId(null);
    }
  };

  const handleDelete = async (cat: Category) => {
    const totalInCat = articleCountByCategory[cat.slug] || 0;
    if (totalInCat > 0) {
      setStatusMsg({
        type: 'err',
        text: `Cannot delete "${cat.name}" because ${totalInCat} ${totalInCat === 1 ? 'article exists' : 'articles exist'} in this category.`,
      });
      return;
    }
    if (categories.length <= 1) {
      setStatusMsg({
        type: 'err',
        text: 'At least one category must remain.',
      });
      return;
    }
    setMutatingId(cat.id);
    setStatusMsg(null);
    try {
      await onDeleteCategory(cat.id);
      setStatusMsg({
        type: 'ok',
        text: `Category "${cat.name}" deleted.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete category.',
      });
    } finally {
      setMutatingId(null);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-[#202B33]">Category Management</h2>
        <p className="text-xs text-gray-500">
          Add sections, reorder public bar positions (1 = leftmost), or delete empty categories containing zero articles.
        </p>
      </div>

      {/* Add New Category Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-wrap items-center gap-2.5"
      >
        <input
          type="text"
          maxLength={40}
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
          placeholder="New category name (e.g. Business, Tech)"
          aria-label="New category name"
          className="flex-1 min-w-[200px] min-h-[42px] px-3 rounded-xl border border-gray-300 text-sm text-[#202B33] focus:outline-none focus:border-[#5684FF]"
        />
        <button
          type="submit"
          disabled={mutatingId === 'create' || newCategoryName.trim().length < 2}
          className="min-h-[42px] px-4 rounded-xl bg-[#5684FF] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>{mutatingId === 'create' ? 'Adding...' : 'Add Category'}</span>
        </button>
      </form>

      {statusMsg && (
        <div
          role={statusMsg.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-xs ${
            statusMsg.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-green-50 border-green-200 text-green-900'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-100">
        {categories.map((cat) => {
          const totalInCat = articleCountByCategory[cat.slug] || 0;
          const canDelete = totalInCat === 0 && categories.length > 1;
          const isBusy = mutatingId === cat.id;

          return (
            <div key={cat.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#202B33]">{cat.name}</p>
                <p className="text-xs text-gray-500">
                  Slug: /category/{cat.slug} ·{' '}
                  <span className={totalInCat > 0 ? 'font-semibold text-[#365CCB]' : 'text-gray-500'}>
                    {totalInCat} {totalInCat === 1 ? 'article' : 'articles'}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label={`Order for ${cat.name}`}
                  value={draftOrders[cat.slug] ?? cat.sort_order}
                  onChange={(e) => onChangeOrder(cat.slug, Number(e.target.value))}
                  className="min-h-[40px] px-3 rounded-lg border border-gray-300 text-xs font-bold bg-white tabular-nums"
                >
                  {positions.map((n) => (
                    <option key={n} value={n}>
                      Position {n}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!canDelete || isBusy}
                  onClick={() => void handleDelete(cat)}
                  title={
                    totalInCat > 0
                      ? 'Cannot delete while articles exist in this category'
                      : categories.length <= 1
                      ? 'At least one category must remain'
                      : 'Delete empty category'
                  }
                  aria-label={`Delete ${cat.name}`}
                  className="w-10 h-10 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-35 disabled:hover:bg-transparent flex items-center justify-center shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500">
          {isUnique
            ? `Valid unique order (1–${count})`
            : `Assign unique positions 1–${count} to save`}
        </span>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !isUnique}
          className="min-h-[44px] px-5 rounded-xl bg-[#5684FF] text-white text-sm font-bold disabled:opacity-50"
        >
          {saving ? 'Saving Order...' : 'Save Order'}
        </button>
      </div>
    </div>
  );
}
