import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { Article, ArticlePriority, Category, MediaAsset, UserProfile } from '../types';
import {
  formatKigaliDate,
  formatUserFacingError,
  getCategoryLabel,
  getPriorityLabel,
  getStatusLabel,
  hydrateMediaUrlsForDisplay,
  resolveStandaloneArticleCover,
  resolveAuthorAvatar,
  resolveAuthorName,
} from '../utils/formatting';
import { AuthorAvatar } from './BrandMark';

interface ArticlePreviewReviewViewProps {
  article: Article;
  mediaAssets: MediaAsset[];
  categories?: Category[];
  authorNames?: Record<string, string>;
  authorAvatars?: Record<string, string | null>;
  currentUser: UserProfile;
  isReviewedLatest: boolean;
  onMarkReviewed: (article: Article) => Promise<void>;
  onChangePriority: (article: Article, priority: ArticlePriority) => Promise<void>;
  onApprovePublish: (article: Article, priority: ArticlePriority) => Promise<boolean>;
  onRequestRevision: (article: Article, reason: string) => Promise<boolean>;
  onUnpublish: (article: Article) => Promise<boolean>;
  onEditInEditor: (article: Article) => void;
  onBack: () => void;
}

export function ArticlePreviewReviewView({
  article,
  mediaAssets,
  categories,
  authorNames,
  authorAvatars,
  currentUser,
  isReviewedLatest,
  onMarkReviewed,
  onChangePriority,
  onApprovePublish,
  onRequestRevision,
  onUnpublish,
  onEditInEditor,
  onBack,
}: ArticlePreviewReviewViewProps) {
  const isAdmin = currentUser.role === 'admin';
  const [selectedPriority, setSelectedPriority] = useState<ArticlePriority>(article.priority);
  const [busy, setBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [unpublishModalOpen, setUnpublishModalOpen] = useState(false);
  const [revisionReason, setRevisionReason] = useState('');

  useEffect(() => {
    setSelectedPriority(article.priority);
    setFeedbackError(null);
    setFeedbackSuccess(null);
  }, [article.id, article.priority, article.row_version]);

  // Admin opening P10-A records reviewed state for this exact content_version (on pending_review or revision_required)
  useEffect(() => {
    if (
      isAdmin &&
      (article.status === 'pending_review' || article.status === 'revision_required') &&
      !isReviewedLatest
    ) {
      void onMarkReviewed(article);
    }
  }, [isAdmin, article.id, article.content_version, article.status, isReviewedLatest]);

  const hydratedBody = useMemo(
    () => hydrateMediaUrlsForDisplay(article.body, mediaAssets, 'published'),
    [article.body, mediaAssets]
  );
  const standaloneCoverSrc = useMemo(
    () => resolveStandaloneArticleCover(article.featured_image_url, hydratedBody, mediaAssets),
    [article.featured_image_url, hydratedBody, mediaAssets]
  );

  const handlePriorityUpdate = async (nextPriority: ArticlePriority) => {
    setSelectedPriority(nextPriority);
    if (
      article.status !== 'pending_review' &&
      article.status !== 'revision_required' &&
      article.status !== 'unpublished' &&
      article.status !== 'published'
    ) {
      return;
    }
    setBusy(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      await onChangePriority(article, nextPriority);
      setFeedbackSuccess(`Priority saved as ${getPriorityLabel(nextPriority)}.`);
    } catch (err) {
      setSelectedPriority(article.priority);
      setFeedbackError(formatUserFacingError(err, 'Unable to save priority.'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmApprove = async () => {
    setBusy(true);
    setFeedbackError(null);
    try {
      const ok = await onApprovePublish(article, selectedPriority);
      if (ok) {
        setApproveModalOpen(false);
        setFeedbackSuccess('Article approved and published to Rwanda in.');
      }
    } catch (err) {
      setApproveModalOpen(false);
      setFeedbackError(formatUserFacingError(err, 'Publish failed (X08).'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevision = async () => {
    if (revisionReason.trim().length < 3) {
      setFeedbackError('Revision reason is required (at least 3 characters) — X05.');
      return;
    }
    setBusy(true);
    setFeedbackError(null);
    try {
      const ok = await onRequestRevision(article, revisionReason.trim());
      if (ok) {
        setRevisionModalOpen(false);
        setRevisionReason('');
        setFeedbackSuccess('Returned for revision. Priority reset to Normal.');
      }
    } catch (err) {
      setRevisionModalOpen(false);
      setFeedbackError(formatUserFacingError(err, 'Revision request failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmUnpublish = async () => {
    setBusy(true);
    setFeedbackError(null);
    try {
      const ok = await onUnpublish(article);
      if (ok) {
        setUnpublishModalOpen(false);
        setFeedbackSuccess('Article unpublished and moved to Unpublished.');
      }
    } catch (err) {
      setUnpublishModalOpen(false);
      setFeedbackError(formatUserFacingError(err, 'Unpublish failed.'));
    } finally {
      setBusy(false);
    }
  };

  const isAuthor = article.author_id === currentUser.id;
  const canEditInEditor =
    !article.is_deleted &&
    (isAdmin ||
      (isAuthor &&
        (article.status === 'draft' ||
          article.status === 'revision_required' ||
          article.status === 'unpublished')));

  const canAdminPublishNow =
    isAdmin &&
    (article.status === 'pending_review' ||
      article.status === 'revision_required' ||
      article.status === 'unpublished');

  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-3 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {canEditInEditor && (
            <button
              type="button"
              onClick={() => onEditInEditor(article)}
              className="min-h-[42px] px-4 rounded-lg bg-[#5684FF] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Article</span>
            </button>
          )}
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-white border border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-bold uppercase tracking-wider text-[#365CCB]">
            {isAdmin ? 'Admin Review Mode (P10-A)' : 'Private Reporter Preview (P10-R)'}
          </span>
          <span className="text-gray-500">
            {' · '}Status: <strong className="text-[#202B33]">{getStatusLabel(article.status)}</strong>
            {' · '}Content v{article.content_version}
          </span>
        </div>
        {isAdmin && article.status === 'revision_required' && (
          <span className="font-semibold text-[#C60060]">
            Revision Required — Admin can edit directly or approve &amp; publish
          </span>
        )}
      </div>

      {isAdmin && (
        <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <label htmlFor="admin-priority" className="block text-xs font-bold text-gray-700">
                Publishing Priority (Admin Only)
              </label>
              <select
                id="admin-priority"
                disabled={
                  busy ||
                  (article.status !== 'pending_review' &&
                    article.status !== 'revision_required' &&
                    article.status !== 'unpublished' &&
                    article.status !== 'published')
                }
                value={selectedPriority}
                onChange={(e) => void handlePriorityUpdate(e.target.value as ArticlePriority)}
                className="min-h-[42px] px-3 rounded-xl border border-gray-300 text-sm font-semibold bg-white disabled:bg-gray-100"
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="headline">Headline</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {article.status === 'pending_review' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRevisionModalOpen(true)}
                  className="min-h-[42px] px-4 rounded-lg border border-pink-300 bg-pink-50 text-xs font-bold text-[#C60060] hover:bg-pink-100 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Request Revision</span>
                </button>
              )}

              {canAdminPublishNow && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setApproveModalOpen(true)}
                  className="min-h-[42px] px-4 rounded-lg bg-[#439839] text-white text-xs font-bold hover:opacity-95 inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {article.status === 'unpublished' ? 'Re-publish Story' : 'Approve & Publish'}
                  </span>
                </button>
              )}

              {article.status === 'published' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setUnpublishModalOpen(true)}
                  className="min-h-[42px] px-4 rounded-lg border border-red-300 bg-red-50 text-xs font-bold text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Unpublish Story</span>
                </button>
              )}
            </div>
          </div>

          {feedbackError && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{feedbackError}</span>
            </div>
          )}

          {feedbackSuccess && (
            <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#439839] shrink-0" />
              <span>{feedbackSuccess}</span>
            </div>
          )}
        </div>
      )}

      <article className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-8 space-y-5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#C60060]">
          {getCategoryLabel(article.category_id, categories)} · {getPriorityLabel(article.priority)}
        </p>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202B33] leading-tight">
          {article.headline || '(Untitled Draft)'}
        </h1>

        {article.subtitle && (
          <p className="text-base text-gray-600 leading-relaxed">{article.subtitle}</p>
        )}

        <div className="text-xs text-gray-500 pb-4 border-b border-gray-200 flex flex-wrap items-center gap-1.5">
          <AuthorAvatar
            src={resolveAuthorAvatar(article.author_id, null, authorAvatars, currentUser, article.id)}
            name={resolveAuthorName(article.author_id, article.author_name_snapshot, authorNames, currentUser, article.id)}
            size="sm"
          />
          <span>
            By{' '}
            <strong className="text-[#202B33]">
              {resolveAuthorName(article.author_id, article.author_name_snapshot, authorNames, currentUser, article.id)}
            </strong>
          </span>
          <span>·</span>
          <span>Updated {formatKigaliDate(article.updated_at, true)} CAT</span>
        </div>

        {standaloneCoverSrc && (
          <figure className="space-y-1.5">
            <img
              src={standaloneCoverSrc}
              alt={article.featured_image_alt || article.headline}
              referrerPolicy="no-referrer"
              className="w-full max-h-[420px] object-cover rounded-xl bg-gray-100"
            />
            {(article.featured_image_caption || article.featured_image_credit) && (
              <figcaption className="text-xs text-gray-500">
                {article.featured_image_caption}
                {article.featured_image_caption && article.featured_image_credit ? ' — ' : ''}
                {article.featured_image_credit}
              </figcaption>
            )}
          </figure>
        )}

        <div
          className="article-prose"
          dangerouslySetInnerHTML={{ __html: hydratedBody }}
        />

        {article.keywords.length > 0 && (
          <p className="pt-4 border-t border-gray-100 text-xs text-gray-500">
            <strong>Keywords:</strong> {article.keywords.join(', ')}
          </p>
        )}
      </article>

      {approveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">Approve &amp; Publish Story?</h3>
            <p className="text-sm text-gray-600">
              Publish &ldquo;{article.headline}&rdquo; immediately with{' '}
              <strong>{getPriorityLabel(selectedPriority)}</strong> priority?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveModalOpen(false)}
                disabled={busy}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                disabled={busy}
                className="min-h-[42px] px-4 rounded-lg bg-[#439839] text-white text-sm font-bold disabled:opacity-60"
              >
                {busy ? 'Publishing...' : 'Publish Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {revisionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">Request Revision</h3>
            <p className="text-xs text-gray-600">
              Explain what the reporter should correct. Priority will reset to Normal.
            </p>
            <textarea
              rows={4}
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
              placeholder="Enter required revision feedback..."
              className="w-full p-3 rounded-xl border border-gray-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevisionModalOpen(false)}
                disabled={busy}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRevision}
                disabled={busy}
                className="min-h-[42px] px-4 rounded-lg bg-[#C60060] text-white text-sm font-bold disabled:opacity-60"
              >
                {busy ? 'Sending...' : 'Send Revision Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {unpublishModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">Unpublish This Article?</h3>
            <p className="text-sm text-gray-600">
              This removes the article from public reading immediately, clears its publication timestamp, and moves it to the <strong>Unpublished</strong> tab with Normal priority.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnpublishModalOpen(false)}
                disabled={busy}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmUnpublish}
                disabled={busy}
                className="min-h-[42px] px-4 rounded-lg bg-red-600 text-white text-sm font-bold disabled:opacity-60"
              >
                {busy ? 'Unpublishing...' : 'Confirm Unpublish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
