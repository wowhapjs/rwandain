import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Image as ImageIcon,
  LayoutGrid,
  List,
  LogIn,
  MessageSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  Article,
  ArticleComment,
  Category,
  CategorySlug,
  DisplayMode,
  MediaAsset,
  UserProfile,
} from '../types';
import { resolveNewsroomAssetUrl } from '../data/seedData';
import {
  extractFirstBodyMediaRef,
  formatKigaliDate,
  formatKigaliShortDate,
  getCategoryLabel,
  hydrateMediaUrlsForDisplay,
  resolveArticleImageSrc,
  resolveStandaloneArticleCover,
  resolveAuthorAvatar,
  resolveAuthorName,
  stripHtmlToText,
} from '../utils/formatting';
import { AuthorAvatar, EmptyStateIllustration } from './BrandMark';

function getArticlePreviewImage(art: Article): string | null {
  return resolveArticleImageSrc(art.featured_image_url) ||
    resolveArticleImageSrc(art.list_thumbnail_url) ||
    resolveArticleImageSrc(extractFirstBodyMediaRef(art.body)?.src);
}

function ArticleImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const resolvedSrc = resolveNewsroomAssetUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`bg-gradient-to-br from-[#F7F7F7] to-[#E5E7EB] flex items-center justify-center text-gray-400 ${className}`}
        aria-label={alt}
      >
        <ImageIcon className="w-6 h-6" />
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function DisplayModeSwitcher({
  mode,
  onChange,
}: {
  mode: DisplayMode;
  onChange: (mode: DisplayMode) => void;
}) {
  const items: { id: DisplayMode; label: string; icon: React.ReactNode }[] = [
    { id: 'list', label: 'List', icon: <List className="w-4 h-4" /> },
    { id: 'image', label: 'Cards', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'grid', label: 'Grid', icon: <LayoutGrid className="w-4 h-4" /> },
  ];

  return (
    <div
      role="group"
      aria-label="Display mode"
      className="inline-flex rounded-lg border border-gray-200 bg-[#F7F7F7] p-0.5"
    >
      {items.map((item) => {
        const active = mode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            aria-pressed={active}
            className={`min-h-[36px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
              active ? 'bg-white text-[#202B33] shadow-2xs' : 'text-gray-500 hover:text-[#202B33]'
            }`}
          >
            {item.icon}
            <span className="hidden sm:inline">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ArticleCollection({
  articles,
  mode,
  categories,
  authorNames,
  authorAvatars,
  currentUser,
  onOpenArticle,
}: {
  articles: Article[];
  mode: DisplayMode;
  categories?: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  currentUser?: UserProfile | null;
  onOpenArticle: (slug: string) => void;
}) {
  if (mode === 'grid') {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {articles.map((art) => (
          <article key={art.id} className="group">
            <button
              type="button"
              onClick={() => onOpenArticle(art.slug)}
              className="w-full text-left space-y-2"
            >
              <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-gray-100">
                <ArticleImage
                  src={getArticlePreviewImage(art)}
                  alt={art.featured_image_alt || art.headline}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#C60060]">
                  {getCategoryLabel(art.category_id, categories)} · {formatKigaliShortDate(art.published_at)}
                </p>
                <h3 className="text-sm font-bold text-[#202B33] leading-snug line-clamp-3 group-hover:text-[#C60060] transition-colors">
                  {art.headline}
                </h3>
              </div>
            </button>
          </article>
        ))}
      </div>
    );
  }

  if (mode === 'image') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {articles.map((art) => {
          const authorDisplay = resolveAuthorName(
            art.author_id,
            art.author_name_snapshot,
            authorNames,
            currentUser,
            art.id
          );
          const avatarSrc = resolveAuthorAvatar(
            art.author_id,
            null,
            authorAvatars,
            currentUser,
            art.id
          );
          return (
            <article
              key={art.id}
              className="border border-gray-200 rounded-xl overflow-hidden bg-white hover:border-gray-300 transition-colors"
            >
              <button
                type="button"
                onClick={() => onOpenArticle(art.slug)}
                className="w-full text-left flex gap-3.5 p-3 items-start"
              >
                <div className="w-28 h-22 sm:w-32 sm:h-24 shrink-0 rounded-lg overflow-hidden bg-gray-100">
                  <ArticleImage
                    src={getArticlePreviewImage(art)}
                    alt={art.featured_image_alt || art.headline}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#C60060]">
                    {getCategoryLabel(art.category_id, categories)} · {formatKigaliShortDate(art.published_at)}
                  </p>
                  <h3 className="text-[15px] font-bold text-[#202B33] leading-snug line-clamp-2">
                    {art.headline}
                  </h3>
                  <p className="text-xs text-gray-500 flex items-center gap-1.5 truncate">
                    <AuthorAvatar src={avatarSrc} name={authorDisplay} size="xs" />
                    <span className="truncate">{authorDisplay}</span>
                  </p>
                </div>
              </button>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-200 border-y border-gray-200">
      {articles.map((art) => {
        const authorDisplay = resolveAuthorName(
          art.author_id,
          art.author_name_snapshot,
          authorNames,
          currentUser,
          art.id
        );
        const avatarSrc = resolveAuthorAvatar(
          art.author_id,
          null,
          authorAvatars,
          currentUser,
          art.id
        );
        return (
          <article key={art.id}>
            <button
              type="button"
              onClick={() => onOpenArticle(art.slug)}
              className="w-full py-3.5 text-left flex items-start justify-between gap-4 hover:bg-gray-50/70 transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex flex-wrap items-center gap-1.5">
                  <span className="text-[#C60060]">{getCategoryLabel(art.category_id, categories)}</span>
                  <span>·</span>
                  <span>{formatKigaliShortDate(art.published_at)}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <AuthorAvatar src={avatarSrc} name={authorDisplay} size="xs" />
                    <span>{authorDisplay}</span>
                  </span>
                </p>
                <h3 className="text-[15px] sm:text-base font-bold text-[#202B33] leading-snug">
                  {art.headline}
                </h3>
                {art.subtitle && (
                  <p className="text-xs sm:text-sm text-gray-600 line-clamp-2">
                    {art.subtitle}
                  </p>
                )}
              </div>
              <ChevronRight className="w-4 h-4 text-gray-400 shrink-0 mt-2" />
            </button>
          </article>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P01: Home View
// ---------------------------------------------------------------------------

interface HomeViewProps {
  articles: Article[];
  categories: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  currentUser?: UserProfile | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenArticle: (slug: string) => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onOpenSearch: () => void;
}

export function HomeView({
  articles,
  categories,
  authorNames,
  authorAvatars,
  currentUser,
  loading,
  error,
  onRetry,
  onOpenArticle,
  onOpenCategory,
  onOpenSearch,
}: HomeViewProps) {
  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const headlineArticles = useMemo(() => {
    return articles
      .filter((a) => a.priority === 'headline')
      .sort((a, b) => {
        const timeB = new Date(b.headline_promoted_at || b.published_at || b.updated_at).getTime();
        const timeA = new Date(a.headline_promoted_at || a.published_at || a.updated_at).getTime();
        return timeB - timeA;
      });
  }, [articles]);

  const headlineArticle = useMemo(() => {
    return (
      headlineArticles[0] ||
      articles.find((a) => a.priority === 'important') ||
      articles[0] ||
      null
    );
  }, [articles, headlineArticles]);

  const importantArticles = useMemo(() => {
    const otherHeadlines = headlineArticles.filter((a) => a.id !== headlineArticle?.id);
    const imps = articles.filter(
      (a) => a.id !== headlineArticle?.id && a.priority === 'important'
    );
    const prioritized = [...otherHeadlines, ...imps];
    if (prioritized.length >= 4) return prioritized.slice(0, 4);
    const fill = articles.filter(
      (a) => a.id !== headlineArticle?.id && !prioritized.some((x) => x.id === a.id)
    );
    return [...prioritized, ...fill].slice(0, 4);
  }, [articles, headlineArticle, headlineArticles]);

  const latestArticle = useMemo(() => articles[0] || null, [articles]);

  const mostReadArticles = useMemo(() => articles.slice(0, 7), [articles]);

  if (loading && articles.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="aspect-[16/9] rounded-xl bg-gray-200" />
        <div className="h-6 w-3/4 bg-gray-200 rounded" />
        <div className="grid grid-cols-2 gap-4">
          <div className="h-32 bg-gray-200 rounded-lg" />
          <div className="h-32 bg-gray-200 rounded-lg" />
        </div>
      </div>
    );
  }

  if (error && articles.length === 0) {
    return (
      <div className="py-16 text-center space-y-4">
        <EmptyStateIllustration kind="articles" className="w-20 h-20 mx-auto" />
        <h1 className="text-lg font-bold text-[#202B33]">Unable to load today&apos;s edition</h1>
        <p className="text-sm text-gray-600 max-w-sm mx-auto">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#202B33] text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (articles.length === 0) {
    return (
      <div className="py-16 text-center space-y-3">
        <EmptyStateIllustration kind="articles" className="w-20 h-20 mx-auto" />
        <h1 className="text-lg font-bold text-[#202B33]">No published stories yet</h1>
        <p className="text-sm text-gray-600">
          Articles published by the Rwanda in editorial desk will appear here immediately.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Headline Hero + Latest */}
      {headlineArticle && (
        <section aria-label="Headline story" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <button
            type="button"
            onClick={() => onOpenArticle(headlineArticle.slug)}
            className="lg:col-span-8 text-left group space-y-3"
          >
            <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-gray-100">
              <ArticleImage
                src={getArticlePreviewImage(headlineArticle)}
                alt={headlineArticle.featured_image_alt || headlineArticle.headline}
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
              />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#C60060]">
                {headlineArticle.priority === 'headline' ? 'HEADLINE · ' : ''}
                {getCategoryLabel(headlineArticle.category_id, categories)} · {formatKigaliDate(headlineArticle.published_at)}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202B33] leading-tight tracking-tight group-hover:text-[#C60060] transition-colors">
                {headlineArticle.headline}
              </h1>
              {headlineArticle.subtitle && (
                <p className="text-sm sm:text-base text-gray-600 leading-relaxed line-clamp-3">
                  {headlineArticle.subtitle}
                </p>
              )}
              <p className="text-xs font-medium text-gray-500 flex items-center gap-1.5">
                <AuthorAvatar
                  src={resolveAuthorAvatar(
                    headlineArticle.author_id,
                    null,
                    authorAvatars,
                    currentUser,
                    headlineArticle.id
                  )}
                  name={resolveAuthorName(
                    headlineArticle.author_id,
                    headlineArticle.author_name_snapshot,
                    authorNames,
                    currentUser,
                    headlineArticle.id
                  )}
                  size="xs"
                />
                <span>
                  By{' '}
                  {resolveAuthorName(
                    headlineArticle.author_id,
                    headlineArticle.author_name_snapshot,
                    authorNames,
                    currentUser,
                    headlineArticle.id
                  )}
                </span>
              </p>
            </div>
          </button>

          {/* Desktop Sidebar / Mobile Important Lead-in */}
          <div className="lg:col-span-4 space-y-4">
            {latestArticle && (
              <div className="p-3.5 rounded-xl bg-[#F7F7F7] border border-gray-200">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#439839] mb-2">
                  Latest Dispatch
                </p>
                <button
                  type="button"
                  onClick={() => onOpenArticle(latestArticle.slug)}
                  className="w-full text-left flex items-center gap-3 group"
                >
                  <div className="w-16 h-12 rounded-md overflow-hidden bg-gray-200 shrink-0">
                    <ArticleImage
                      src={getArticlePreviewImage(latestArticle)}
                      alt={latestArticle.featured_image_alt || latestArticle.headline}
                    />
                  </div>
                  <span className="flex-1 min-w-0 text-sm font-bold text-[#202B33] line-clamp-2 group-hover:text-[#C60060] transition-colors">
                    {latestArticle.headline}
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                </button>
              </div>
            )}

            <div className="border-t border-gray-200 pt-3 hidden lg:block space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#202B33]">
                Most Read
              </h2>
              <ol className="divide-y divide-gray-100">
                {mostReadArticles.slice(0, 5).map((art, idx) => (
                  <li key={art.id}>
                    <button
                      type="button"
                      onClick={() => onOpenArticle(art.slug)}
                      className="w-full py-2.5 text-left flex items-center gap-2.5 group"
                    >
                      <span className="text-base font-extrabold text-[#C60060] tabular-nums w-5 shrink-0">
                        {idx + 1}
                      </span>
                      <div className="w-12 h-9 rounded overflow-hidden bg-gray-100 shrink-0">
                        <ArticleImage
                          src={getArticlePreviewImage(art)}
                          alt={art.featured_image_alt || art.headline}
                        />
                      </div>
                      <span className="flex-1 min-w-0 text-sm font-semibold text-[#202B33] leading-snug group-hover:text-[#C60060] line-clamp-2">
                        {art.headline}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      )}

      {/* Important News 2x2 Grid */}
      {importantArticles.length > 0 && (
        <section aria-labelledby="heading-important" className="space-y-3 pt-2 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <h2 id="heading-important" className="text-lg font-extrabold text-[#202B33] tracking-tight">
              Important News
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {importantArticles.map((art) => (
              <article key={art.id} className="group">
                <button
                  type="button"
                  onClick={() => onOpenArticle(art.slug)}
                  className="w-full text-left space-y-2"
                >
                  <div className="aspect-[16/10] rounded-lg overflow-hidden bg-gray-100">
                    <ArticleImage
                      src={getArticlePreviewImage(art)}
                      alt={art.featured_image_alt || art.headline}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C60060]">
                      {getCategoryLabel(art.category_id, categories)} · {formatKigaliShortDate(art.published_at)}
                    </p>
                    <h3 className="text-sm font-bold text-[#202B33] leading-snug line-clamp-3 group-hover:text-[#C60060]">
                      {art.headline}
                    </h3>
                  </div>
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Rwanda in Explore Banner */}
      <section className="rounded-xl bg-[#EFB927]/18 border border-[#EFB927]/45 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#202B33]">
            Rwanda in Archive
          </p>
          <p className="text-sm font-semibold text-[#202B33]">
            Explore stories across neighborhoods, markets, sports, and culture.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSearch}
          className="min-h-[44px] px-4 rounded-lg bg-[#202B33] text-white text-xs font-bold inline-flex items-center gap-2 hover:opacity-90"
        >
          <Search className="w-4 h-4" />
          <span>Explore the news</span>
        </button>
      </section>

      {/* Category Sections (ordered dynamically by Admin P13) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {sortedCategories.map((cat) => {
          const catArticles = articles.filter((a) => a.category_id === cat.slug);
          if (catArticles.length === 0) return null;
          const lead = catArticles[0];
          const rest = catArticles.slice(1, 4);

          return (
            <section
              key={cat.id}
              aria-labelledby={`cat-heading-${cat.slug}`}
              className="pt-4 border-t-2 border-[#202B33] space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2
                  id={`cat-heading-${cat.slug}`}
                  className="text-lg font-extrabold text-[#202B33] tracking-tight"
                >
                  {cat.name}
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenCategory(cat.slug)}
                  className="min-h-[36px] px-2 text-xs font-bold text-[#C60060] inline-flex items-center gap-0.5 hover:underline"
                >
                  <span>More</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onOpenArticle(lead.slug)}
                className="w-full text-left flex gap-3.5 items-start group"
              >
                <div className="w-28 h-20 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                  <ArticleImage
                    src={getArticlePreviewImage(lead)}
                    alt={lead.featured_image_alt || lead.headline}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-semibold text-gray-500 flex flex-wrap items-center gap-1.5">
                    <span>{formatKigaliShortDate(lead.published_at)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <AuthorAvatar
                        src={resolveAuthorAvatar(
                          lead.author_id,
                          null,
                          authorAvatars,
                          currentUser,
                          lead.id
                        )}
                        name={resolveAuthorName(
                          lead.author_id,
                          lead.author_name_snapshot,
                          authorNames,
                          currentUser,
                          lead.id
                        )}
                        size="xs"
                      />
                      <span>
                        {resolveAuthorName(
                          lead.author_id,
                          lead.author_name_snapshot,
                          authorNames,
                          currentUser,
                          lead.id
                        )}
                      </span>
                    </span>
                  </p>
                  <h3 className="text-sm font-bold text-[#202B33] leading-snug line-clamp-2 group-hover:text-[#C60060]">
                    {lead.headline}
                  </h3>
                </div>
              </button>

              {rest.length > 0 && (
                <ul className="divide-y divide-gray-100">
                  {rest.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onOpenArticle(item.slug)}
                        className="w-full py-2.5 text-left text-sm font-semibold text-[#202B33] hover:text-[#C60060] flex items-center gap-2.5"
                      >
                        <div className="w-12 h-9 rounded overflow-hidden bg-gray-100 shrink-0">
                          <ArticleImage
                            src={getArticlePreviewImage(item)}
                            alt={item.featured_image_alt || item.headline}
                          />
                        </div>
                        <span className="flex-1 min-w-0 line-clamp-2">{item.headline}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {/* Mobile Most Read Section (1-7) */}
      <section aria-labelledby="heading-most-read" className="lg:hidden pt-4 border-t border-gray-200 space-y-3">
        <h2 id="heading-most-read" className="text-lg font-extrabold text-[#202B33]">
          Most Read
        </h2>
        <ol className="divide-y divide-gray-200 border-y border-gray-200">
          {mostReadArticles.map((art, idx) => (
            <li key={art.id}>
              <button
                type="button"
                onClick={() => onOpenArticle(art.slug)}
                className="w-full py-3 text-left flex items-center gap-3 hover:bg-gray-50"
              >
                <span className="text-lg font-extrabold text-[#C60060] tabular-nums w-5 shrink-0">
                  {idx + 1}
                </span>
                <div className="w-16 h-12 rounded-md overflow-hidden bg-gray-100 shrink-0">
                  <ArticleImage
                    src={getArticlePreviewImage(art)}
                    alt={art.featured_image_alt || art.headline}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                    {getCategoryLabel(art.category_id, categories)}
                  </p>
                  <p className="text-sm font-bold text-[#202B33] leading-snug line-clamp-2">
                    {art.headline}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// P02: Category View
// ---------------------------------------------------------------------------

interface CategoryViewProps {
  categorySlug: CategorySlug;
  articles: Article[];
  categories?: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  currentUser?: UserProfile | null;
  displayMode: DisplayMode;
  visibleLimit: number;
  onChangeDisplayMode: (mode: DisplayMode) => void;
  onLoadMore: () => void;
  onOpenArticle: (slug: string) => void;
}

export function CategoryView({
  categorySlug,
  articles,
  categories,
  authorNames,
  authorAvatars,
  currentUser,
  displayMode,
  visibleLimit,
  onChangeDisplayMode,
  onLoadMore,
  onOpenArticle,
}: CategoryViewProps) {
  const filtered = useMemo(
    () => articles.filter((a) => a.category_id === categorySlug),
    [articles, categorySlug]
  );

  const visible = filtered.slice(0, visibleLimit);
  const hasMore = filtered.length > visible.length;
  const categoryTitle = getCategoryLabel(categorySlug, categories);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-extrabold text-[#202B33] tracking-tight">
            {categoryTitle}
          </h1>
          <p className="text-xs text-gray-500 tabular-nums mt-0.5">
            {filtered.length} {filtered.length === 1 ? 'article' : 'articles'}
          </p>
        </div>
        <DisplayModeSwitcher mode={displayMode} onChange={onChangeDisplayMode} />
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center space-y-3">
          <EmptyStateIllustration kind="articles" className="w-20 h-20 mx-auto" />
          <p className="text-base font-bold text-[#202B33]">
            No published stories in {categoryTitle} yet
          </p>
          <p className="text-sm text-gray-500">
            Check back soon or switch to another section from the category bar.
          </p>
        </div>
      ) : (
        <>
          <ArticleCollection
            articles={visible}
            mode={displayMode}
            categories={categories}
            authorNames={authorNames}
            authorAvatars={authorAvatars}
            currentUser={currentUser}
            onOpenArticle={onOpenArticle}
          />
          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={onLoadMore}
                className="min-h-[44px] px-6 rounded-lg border border-gray-300 text-sm font-semibold text-[#202B33] hover:bg-gray-50"
              >
                Load More ({filtered.length - visible.length} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P08: Search Results View (X11 Retry vs Empty; zero query tracking)
// ---------------------------------------------------------------------------

interface SearchResultsViewProps {
  articles: Article[];
  categories?: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  currentUser?: UserProfile | null;
  queryText: string;
  displayMode: DisplayMode;
  visibleLimit: number;
  error: string | null;
  onChangeQuery: (q: string) => void;
  onChangeDisplayMode: (mode: DisplayMode) => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onOpenArticle: (slug: string) => void;
}

export function SearchResultsView({
  articles,
  categories,
  authorNames,
  authorAvatars,
  currentUser,
  queryText,
  displayMode,
  visibleLimit,
  error,
  onChangeQuery,
  onChangeDisplayMode,
  onLoadMore,
  onRetry,
  onOpenArticle,
}: SearchResultsViewProps) {
  const [draftInput, setDraftInput] = useState(queryText);

  useEffect(() => {
    setDraftInput(queryText);
  }, [queryText]);

  const trimmed = queryText.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!trimmed) return articles;
    return articles.filter((art) => {
      const hay = [
        art.headline,
        art.subtitle || '',
        resolveAuthorName(art.author_id, art.author_name_snapshot, authorNames, currentUser, art.id),
        getCategoryLabel(art.category_id, categories),
        art.keywords.join(' '),
        art.search_text ?? stripHtmlToText(art.body),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(trimmed);
    });
  }, [articles, categories, authorNames, currentUser, trimmed]);

  const visible = matches.slice(0, visibleLimit);
  const hasMore = matches.length > visible.length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onChangeQuery(draftInput);
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={draftInput}
            onChange={(e) => {
              setDraftInput(e.target.value);
              onChangeQuery(e.target.value);
            }}
            placeholder="Search headlines, topics, keywords, or writers..."
            aria-label="Search published articles"
            className="w-full min-h-[46px] pl-10 pr-10 rounded-xl border border-gray-300 text-sm text-[#202B33] focus:outline-none focus:border-[#C60060]"
          />
          {draftInput && (
            <button
              type="button"
              onClick={() => {
                setDraftInput('');
                onChangeQuery('');
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-gray-500 hover:text-[#202B33]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="min-h-[46px] px-4 rounded-xl bg-[#202B33] text-white text-sm font-semibold hover:opacity-90"
        >
          Search
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-200">
        <div>
          <h1 className="text-lg font-bold text-[#202B33]">
            {trimmed ? `Results for "${queryText.trim()}"` : 'All Published Stories'}
          </h1>
          <p className="text-xs text-gray-500 tabular-nums">
            {matches.length} {matches.length === 1 ? 'story' : 'stories'} found
          </p>
        </div>
        <DisplayModeSwitcher mode={displayMode} onChange={onChangeDisplayMode} />
      </div>

      {error ? (
        <div className="py-14 text-center space-y-3">
          <p className="text-base font-bold text-red-700">Unable to load. Retry.</p>
          <p className="text-sm text-gray-600">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] px-5 rounded-lg bg-[#202B33] text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      ) : matches.length === 0 ? (
        <div className="py-14 text-center space-y-3">
          <EmptyStateIllustration kind="search" className="w-20 h-20 mx-auto" />
          <p className="text-base font-bold text-[#202B33]">No results found</p>
          <p className="text-sm text-gray-500 max-w-sm mx-auto">
            Try different keywords or clear your query to browse all published reporting.
          </p>
        </div>
      ) : (
        <>
          <ArticleCollection
            articles={visible}
            mode={displayMode}
            categories={categories}
            authorNames={authorNames}
            authorAvatars={authorAvatars}
            currentUser={currentUser}
            onOpenArticle={onOpenArticle}
          />
          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={onLoadMore}
                className="min-h-[44px] px-6 rounded-lg border border-gray-300 text-sm font-semibold text-[#202B33] hover:bg-gray-50"
              >
                Load More ({matches.length - visible.length} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P03: Article Detail View (Hydrated Media + Authenticated Comments/Replies)
// ---------------------------------------------------------------------------

interface ArticleDetailViewProps {
  article: Article;
  mediaAssets: MediaAsset[];
  categories?: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  comments: ArticleComment[];
  commentsLoading: boolean;
  commentsError: string | null;
  currentUser: UserProfile | null;
  onBack: () => void;
  onOpenCategory: (slug: CategorySlug) => void;
  onNavigateSignIn: () => void;
  onAddComment: (articleId: string, body: string, parentCommentId?: string | null) => Promise<void>;
  onDeleteComment: (articleId: string, commentId: string) => Promise<void>;
  onRetryComments: (articleId: string) => void;
}

export function ArticleDetailView({
  article,
  mediaAssets,
  categories,
  authorNames,
  authorAvatars,
  comments,
  commentsLoading,
  commentsError,
  currentUser,
  onBack,
  onOpenCategory,
  onNavigateSignIn,
  onAddComment,
  onDeleteComment,
  onRetryComments,
}: ArticleDetailViewProps) {
  const [copied, setCopied] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentFormError, setCommentFormError] = useState<string | null>(null);

  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const articleMedia = useMemo(
    () => mediaAssets.filter((asset) => asset.article_id === article.id && asset.is_published),
    [mediaAssets, article.id]
  );
  const hydratedBody = useMemo(
    () => hydrateMediaUrlsForDisplay(article.body, articleMedia, 'published'),
    [article.body, articleMedia]
  );
  const featuredImageSrc = useMemo(
    () => resolveStandaloneArticleCover(article.featured_image_url, hydratedBody, articleMedia),
    [article.featured_image_url, hydratedBody, articleMedia]
  );

  // Organize comments into top-level threads and nested replies
  const { topLevelComments, repliesByParentId } = useMemo(() => {
    const byId = new Map<string, ArticleComment>();
    for (const c of comments) {
      byId.set(c.id, c);
    }
    const parents: ArticleComment[] = [];
    const childMap = new Map<string, ArticleComment[]>();

    for (const c of comments) {
      if (c.parent_comment_id && byId.has(c.parent_comment_id)) {
        const list = childMap.get(c.parent_comment_id) || [];
        list.push(c);
        childMap.set(c.parent_comment_id, list);
      } else {
        parents.push(c);
      }
    }
    return { topLevelComments: parents, repliesByParentId: childMap };
  }, [comments]);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/#article=${encodeURIComponent(article.slug)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: article.headline,
          text: article.subtitle || article.headline,
          url: shareUrl,
        });
        return;
      } catch {
        // User canceled or native share unsupported; fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentUser.is_active) return;
    if (!newCommentText.trim()) {
      setCommentFormError('Please enter a comment before posting.');
      return;
    }
    setCommentBusy(true);
    setCommentFormError(null);
    try {
      await onAddComment(article.id, newCommentText.trim(), null);
      setNewCommentText('');
    } catch (err) {
      setCommentFormError(
        err instanceof Error ? err.message : 'Unable to post comment. Please try again.'
      );
    } finally {
      setCommentBusy(false);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    if (!currentUser || !currentUser.is_active) return;
    if (!replyText.trim()) {
      setReplyError('Please enter a reply before posting.');
      return;
    }
    setReplyBusy(true);
    setReplyError(null);
    try {
      await onAddComment(article.id, replyText.trim(), parentId);
      setReplyText('');
      setReplyingToId(null);
    } catch (err) {
      setReplyError(
        err instanceof Error ? err.message : 'Unable to post reply. Please try again.'
      );
    } finally {
      setReplyBusy(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    setDeletingId(commentId);
    setCommentFormError(null);
    try {
      await onDeleteComment(article.id, commentId);
    } catch (err) {
      setCommentFormError(
        err instanceof Error ? err.message : 'Unable to delete comment.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const articleAuthorName = resolveAuthorName(
    article.author_id,
    article.author_name_snapshot,
    authorNames,
    currentUser,
    article.id
  );
  const articleAuthorAvatar = resolveAuthorAvatar(
    article.author_id,
    null,
    authorAvatars,
    currentUser,
    article.id
  );

  return (
    <article className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] text-xs font-semibold text-gray-600 hover:text-[#202B33]"
        >
          ← Back
        </button>
        <button
          type="button"
          onClick={() => onOpenCategory(article.category_id)}
          className="text-xs font-extrabold uppercase tracking-wider text-[#C60060] hover:underline"
        >
          {getCategoryLabel(article.category_id, categories)}
        </button>
      </div>

      <header className="space-y-3">
        <h1 className="text-2xl sm:text-4xl font-extrabold text-[#202B33] leading-tight tracking-tight">
          {article.headline}
        </h1>
        {article.subtitle && (
          <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
            {article.subtitle}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 pb-3 border-y border-gray-200">
          <div className="text-xs sm:text-sm text-gray-600 flex flex-wrap items-center gap-2">
            <AuthorAvatar src={articleAuthorAvatar} name={articleAuthorName} size="sm" />
            <span className="font-bold text-[#202B33]">{articleAuthorName}</span>
            <span>·</span>
            <span>{formatKigaliDate(article.published_at || article.updated_at, true)} CAT</span>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="min-h-[40px] px-3.5 rounded-lg border border-gray-300 text-xs font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-4 h-4 text-[#439839]" /> : <Share2 className="w-4 h-4" />}
            <span>{copied ? 'Link Copied' : 'Share'}</span>
          </button>
        </div>
      </header>

      {featuredImageSrc && (
        <figure className="space-y-2">
          <div className="aspect-[16/9] w-full rounded-xl overflow-hidden bg-gray-100">
            <ArticleImage
              src={featuredImageSrc}
              alt={article.featured_image_alt || article.headline}
            />
          </div>
          {(article.featured_image_caption || article.featured_image_credit) && (
            <figcaption className="text-xs text-gray-500 leading-relaxed">
              {article.featured_image_caption}
              {article.featured_image_caption && article.featured_image_credit ? ' — ' : ''}
              {article.featured_image_credit && (
                <span className="font-medium text-gray-600">{article.featured_image_credit}</span>
              )}
            </figcaption>
          )}
        </figure>
      )}

      <div
        className="article-prose"
        dangerouslySetInnerHTML={{ __html: hydratedBody }}
      />

      {article.keywords.length > 0 && (
        <div className="pt-4 border-t border-gray-200 text-xs text-gray-500">
          <span className="font-semibold text-gray-700">Topics: </span>
          {article.keywords.join(' · ')}
        </div>
      )}

      {/* Author End Block */}
      <div className="p-4 rounded-xl bg-[#F7F7F7] border border-gray-200 flex items-center gap-3">
        <AuthorAvatar src={articleAuthorAvatar} name={articleAuthorName} size="md" />
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Reported By
          </p>
          <p className="text-base font-bold text-[#202B33] truncate">{articleAuthorName}</p>
          <p className="text-xs text-gray-600">
            Rwanda in Newsroom · Published {formatKigaliDate(article.published_at || article.updated_at)}
          </p>
        </div>
      </div>

      {/* Comments & Nested Replies (Verified Google Accounts Only; Zero Anonymous) */}
      <section aria-labelledby="comments-heading" className="pt-6 border-t border-gray-200 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="comments-heading" className="text-lg font-extrabold text-[#202B33] inline-flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#C60060]" />
            <span>Discussion ({comments.length})</span>
          </h2>
          <span className="text-xs text-gray-500">Google-verified readers only</span>
        </div>

        {!currentUser ? (
          <div className="p-4 rounded-xl bg-[#F7F7F7] border border-gray-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[#202B33]">
                Sign in with Google to join the conversation
              </p>
              <p className="text-xs text-gray-600">
                All registered Readers, Reporters, and Administrators can post comments and replies. Anonymous comments are disabled.
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateSignIn}
              className="min-h-[42px] px-4 rounded-lg bg-[#202B33] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In with Google</span>
            </button>
          </div>
        ) : !currentUser.is_active ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            Your account is currently inactive and cannot post comments.
          </div>
        ) : (
          <form onSubmit={handleSubmitComment} className="space-y-2.5 bg-white border border-gray-200 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-semibold text-[#202B33] flex items-center gap-1.5 min-w-0">
                <AuthorAvatar src={currentUser.photo_url} name={currentUser.display_name} size="sm" />
                <span className="truncate">
                  Commenting as <strong>{currentUser.display_name}</strong>{' '}
                  <span className="text-gray-500 uppercase">({currentUser.role})</span>
                </span>
              </span>
              <span className="text-gray-400 tabular-nums shrink-0">{newCommentText.length}/1000</span>
            </div>
            <textarea
              rows={3}
              maxLength={1000}
              disabled={commentBusy}
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              placeholder="Write a respectful comment on this story..."
              aria-label="Write a comment"
              className="w-full p-3 rounded-lg border border-gray-300 text-sm text-[#202B33] focus:outline-none focus:border-[#5684FF]"
            />
            {commentFormError && (
              <p role="alert" className="text-xs text-red-700">
                {commentFormError}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={commentBusy || !newCommentText.trim()}
                className="min-h-[40px] px-4 rounded-lg bg-[#5684FF] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{commentBusy ? 'Posting...' : 'Post Comment'}</span>
              </button>
            </div>
          </form>
        )}

        {commentsError ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-800">
            <span>{commentsError}</span>
            <button
              type="button"
              onClick={() => onRetryComments(article.id)}
              className="min-h-[34px] px-3 rounded-lg bg-red-700 text-white font-semibold"
            >
              Retry
            </button>
          </div>
        ) : commentsLoading ? (
          <p className="text-xs text-gray-500 py-2">Loading comments...</p>
        ) : topLevelComments.length === 0 ? (
          <p className="text-sm text-gray-500 py-2">
            No comments yet. Be the first verified reader to share your perspective.
          </p>
        ) : (
          <div className="space-y-4">
            {topLevelComments.map((comment) => {
              const replies = repliesByParentId.get(comment.id) || [];
              const canDeleteComment =
                currentUser &&
                (currentUser.id === comment.author_id || currentUser.role === 'admin');
              const isReplyingHere = replyingToId === comment.id;
              const commentAuthorName = resolveAuthorName(
                comment.author_id,
                comment.author_name_snapshot,
                authorNames,
                currentUser
              );
              const commentAuthorAvatar = resolveAuthorAvatar(
                comment.author_id,
                comment.author_photo_url,
                authorAvatars,
                currentUser
              );

              return (
                <div
                  key={comment.id}
                  className="bg-white border border-gray-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AuthorAvatar
                        src={commentAuthorAvatar}
                        name={commentAuthorName}
                        size="md"
                      />
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-bold text-[#202B33] flex flex-wrap items-center gap-1.5">
                          <span>{commentAuthorName}</span>
                          {comment.author_role_snapshot !== 'reader' && (
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#365CCB]">
                              · {comment.author_role_snapshot}
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {formatKigaliDate(comment.created_at, true)} CAT
                          {comment.parent_comment_id ? ' · Reply to earlier comment' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {currentUser && currentUser.is_active && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isReplyingHere) {
                              setReplyingToId(null);
                              setReplyText('');
                              setReplyError(null);
                            } else {
                              setReplyingToId(comment.id);
                              setReplyText('');
                              setReplyError(null);
                            }
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg border border-gray-200 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1"
                        >
                          <Reply className="w-3 h-3" />
                          <span>{isReplyingHere ? 'Cancel' : 'Reply'}</span>
                        </button>
                      )}
                      {canDeleteComment && (
                        <button
                          type="button"
                          disabled={deletingId === comment.id}
                          onClick={() => void handleDelete(comment.id)}
                          aria-label="Delete comment"
                          className="min-w-[32px] min-h-[32px] rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-[#202B33] whitespace-pre-wrap leading-relaxed break-words">
                    {comment.body}
                  </p>

                  {isReplyingHere && currentUser && currentUser.is_active && (
                    <form
                      onSubmit={(e) => void handleSubmitReply(e, comment.id)}
                      className="pl-3 border-l-2 border-[#5684FF] space-y-2 pt-1"
                    >
                      <textarea
                        rows={2}
                        maxLength={1000}
                        disabled={replyBusy}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={`Reply to ${commentAuthorName}...`}
                        aria-label={`Reply to ${commentAuthorName}`}
                        className="w-full p-2.5 rounded-lg border border-gray-300 text-xs text-[#202B33] focus:outline-none focus:border-[#5684FF]"
                      />
                      {replyError && (
                        <p role="alert" className="text-xs text-red-700">
                          {replyError}
                        </p>
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="submit"
                          disabled={replyBusy || !replyText.trim()}
                          className="min-h-[34px] px-3.5 rounded-lg bg-[#5684FF] text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          <span>{replyBusy ? 'Posting...' : 'Post Reply'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {replies.length > 0 && (
                    <div className="pl-4 border-l-2 border-gray-200 space-y-2.5 pt-1">
                      {replies.map((reply) => {
                        const canDeleteReply =
                          currentUser &&
                          (currentUser.id === reply.author_id || currentUser.role === 'admin');
                        const replyAuthorName = resolveAuthorName(
                          reply.author_id,
                          reply.author_name_snapshot,
                          authorNames,
                          currentUser
                        );
                        const replyAuthorAvatar = resolveAuthorAvatar(
                          reply.author_id,
                          reply.author_photo_url,
                          authorAvatars,
                          currentUser
                        );
                        return (
                          <div
                            key={reply.id}
                            className="p-3 rounded-lg bg-[#F7F7F7] space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <AuthorAvatar
                                  src={replyAuthorAvatar}
                                  name={replyAuthorName}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#202B33] flex flex-wrap items-center gap-1.5">
                                    <span>{replyAuthorName}</span>
                                    {reply.author_role_snapshot !== 'reader' && (
                                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#365CCB]">
                                        · {reply.author_role_snapshot}
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-gray-400">
                                    {formatKigaliDate(reply.created_at, true)} CAT
                                  </p>
                                </div>
                              </div>
                              {canDeleteReply && (
                                <button
                                  type="button"
                                  disabled={deletingId === reply.id}
                                  onClick={() => void handleDelete(reply.id)}
                                  aria-label="Delete reply"
                                  className="min-w-[28px] min-h-[28px] rounded text-gray-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm text-[#202B33] whitespace-pre-wrap leading-relaxed break-words">
                              {reply.body}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </article>
  );
}

// ---------------------------------------------------------------------------
// P20: 404 Not Found View (X10)
// ---------------------------------------------------------------------------

export function NotFoundView({ onReturnHome }: { onReturnHome: () => void }) {
  return (
    <div className="py-20 text-center space-y-4">
      <p className="text-4xl font-extrabold text-[#C60060] tabular-nums">404</p>
      <h1 className="text-2xl font-extrabold text-[#202B33]">Page not found</h1>
      <p className="text-sm text-gray-600 max-w-md mx-auto">
        The article or section you requested is unavailable or has not been published.
      </p>
      <button
        type="button"
        onClick={onReturnHome}
        className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#202B33] text-white text-sm font-semibold hover:opacity-90"
      >
        Return to Rwanda in Home
      </button>
    </div>
  );
}
