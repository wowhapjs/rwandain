import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bold,
  CheckCircle2,
  Edit3,
  Eye,
  Heading2,
  Italic,
  List,
  Plus,
  Quote,
  Redo2,
  RefreshCw,
  Save,
  Send,
  SlidersHorizontal,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import {
  Article,
  ArticleStatus,
  Category,
  CategorySlug,
  EditorDraftState,
  MediaAlignment,
  MediaAsset,
  UserProfile,
} from '../types';
import {
  buildMediaBlockHtml,
  countWords,
  formatKigaliDate,
  getCategoryLabel,
  getPriorityLabel,
  getStatusLabel,
  hydrateMediaUrlsForDisplay,
  normalizeKeyword,
  sanitizeArticleHtml,
  stripHtmlToText,
} from '../utils/formatting';
import { EmptyStateIllustration } from './BrandMark';
import { MediaDrawer } from './MediaDrawer';
import { logArticleFlow } from '../services/newsroomService';

// ---------------------------------------------------------------------------
// P11: My Articles View (Reporter / Admin own stories)
// ---------------------------------------------------------------------------

interface MyArticlesViewProps {
  articles: Article[];
  categories?: Category[];
  currentUser?: UserProfile | null;
  loading: boolean;
  error: string | null;
  activeFilter: 'all' | ArticleStatus;
  hasUnsavedNewDraft: boolean;
  onChangeFilter: (f: 'all' | ArticleStatus) => void;
  onRefresh: () => void;
  onCreateNew: () => void;
  onEditArticle: (article: Article) => void;
  onPreviewArticle: (article: Article) => void;
}

export function MyArticlesView({
  articles,
  categories,
  currentUser,
  loading,
  error,
  activeFilter,
  hasUnsavedNewDraft,
  onChangeFilter,
  onRefresh,
  onCreateNew,
  onEditArticle,
  onPreviewArticle,
}: MyArticlesViewProps) {
  const counts = useMemo(() => {
    const c = {
      all: articles.length,
      draft: 0,
      pending_review: 0,
      revision_required: 0,
      unpublished: 0,
      published: 0,
    };
    for (const a of articles) {
      c[a.status] += 1;
    }
    return c;
  }, [articles]);

  const filtered = useMemo(() => {
    if (activeFilter === 'all') return articles;
    return articles.filter((a) => a.status === activeFilter);
  }, [articles, activeFilter]);

  const filters: { id: 'all' | ArticleStatus; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'draft', label: 'Drafts', count: counts.draft },
    { id: 'pending_review', label: 'Pending Review', count: counts.pending_review },
    { id: 'revision_required', label: 'Revision Required', count: counts.revision_required },
    { id: 'unpublished', label: 'Unpublished', count: counts.unpublished },
    { id: 'published', label: 'Published', count: counts.published },
  ];

  const statusTone = (status: ArticleStatus) => {
    switch (status) {
      case 'published':
        return 'text-[#439839]';
      case 'pending_review':
        return 'text-[#365CCB]';
      case 'revision_required':
        return 'text-[#C60060]';
      case 'unpublished':
        return 'text-amber-700';
      default:
        return 'text-gray-600';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#202B33]">My Articles</h2>
          <p className="text-xs text-gray-500">
            Manage drafts, address editorial revisions, and track published stories.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="min-h-[42px] px-3 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[42px] px-4 rounded-lg bg-[#5684FF] text-white text-xs font-bold hover:opacity-95 inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{hasUnsavedNewDraft ? 'Resume New Draft' : 'New Article'}</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {filters.map((f) => {
          const active = activeFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onChangeFilter(f.id)}
              className={`shrink-0 min-h-[38px] px-3 rounded-lg text-xs font-semibold border transition-colors tabular-nums ${
                active
                  ? 'bg-[#202B33] text-white border-[#202B33]'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
              }`}
            >
              {f.label} ({f.count})
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[36px] px-3 rounded-lg bg-red-700 text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl py-14 px-6 text-center space-y-3">
          <EmptyStateIllustration kind="articles" className="w-20 h-20 mx-auto" />
          <p className="text-base font-bold text-[#202B33]">
            {activeFilter === 'all' ? 'No articles created yet' : `No ${getStatusLabel(activeFilter)} articles`}
          </p>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Start a fresh draft to write, attach photos or YouTube links, and submit to the newsroom desk.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[44px] px-5 rounded-lg bg-[#5684FF] text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Create Article</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((art) => {
            const canEdit =
              currentUser?.role === 'admin' ||
              art.status === 'draft' ||
              art.status === 'revision_required' ||
              art.status === 'unpublished';
            return (
              <div
                key={art.id}
                className="bg-white border border-gray-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      <span className={statusTone(art.status)}>{getStatusLabel(art.status)}</span>
                      {' · '}
                      <span>{getCategoryLabel(art.category_id, categories)}</span>
                      {' · '}
                      <span>Priority: {getPriorityLabel(art.priority)}</span>
                    </p>
                    <h3 className="text-base font-bold text-[#202B33] leading-snug">
                      {art.headline || '(Untitled Draft)'}
                    </h3>
                    <p className="text-xs text-gray-500 tabular-nums">
                      Updated {formatKigaliDate(art.updated_at, true)} · v{art.content_version}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => onEditArticle(art)}
                        className="min-h-[40px] px-3.5 rounded-lg bg-[#5684FF] text-white text-xs font-bold hover:opacity-95 inline-flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Article</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onPreviewArticle(art)}
                      className="min-h-[40px] px-3.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>

                {art.status === 'revision_required' && art.revision_note && (
                  <div className="p-3 rounded-lg bg-pink-50 border border-pink-200 text-xs text-[#202B33] space-y-1">
                    <p className="font-bold text-[#C60060]">Editor Revision Note:</p>
                    <p className="leading-relaxed">{art.revision_note}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P04 / P09: Article Editor View + Right Slide-In Media Drawer (v1.1 Spec)
// ---------------------------------------------------------------------------

interface ArticleEditorViewProps {
  draftKey: string;
  draft: EditorDraftState;
  categories: Category[];
  currentUser: UserProfile;
  onUpdateDraft: (key: string, updater: (prev: EditorDraftState) => EditorDraftState) => void;
  onSaveDraft: (key: string) => Promise<Article | null>;
  onSubmitForReview: (key: string) => Promise<Article | null>;
  onUploadMediaFiles: (key: string, files: FileList | File[]) => Promise<MediaAsset[]>;
  onAddYouTubeVideo: (key: string, url: string) => Promise<void>;
  onDeleteMediaAsset: (key: string, asset: MediaAsset) => Promise<void>;
  onOpenPreview: (key: string) => void;
  onBackToMyArticles: () => void;
}

export function ArticleEditorView({
  draftKey,
  draft,
  categories,
  currentUser,
  onUpdateDraft,
  onSaveDraft,
  onSubmitForReview,
  onUploadMediaFiles,
  onAddYouTubeVideo,
  onDeleteMediaAsset,
  onOpenPreview,
  onBackToMyArticles,
}: ArticleEditorViewProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const selectedBlockRef = useRef<HTMLElement | null>(null);

  const [keywordInput, setKeywordInput] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  // Hydrate contentEditable HTML whenever switching articles or after loading article mediaAssets
  useEffect(() => {
    if (!editorRef.current) return;
    const hydrated = hydrateMediaUrlsForDisplay(
      draft.body || '<p></p>',
      draft.mediaAssets,
      'editor'
    );
    if (editorRef.current.innerHTML !== hydrated) {
      editorRef.current.innerHTML = hydrated || '<p></p>';
    }
    setValidationErrors([]);
    selectedBlockRef.current = null;
  }, [draftKey, draft.articleId, draft.mediaAssets.length]);

  const wordTotal = useMemo(() => countWords(draft.body), [draft.body]);

  const isLocked =
    currentUser.role !== 'admin' &&
    (draft.status === 'pending_review' || draft.status === 'published');

  const captureCursor = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const syncDomToDraft = () => {
    if (!editorRef.current) return;
    const clean = sanitizeArticleHtml(editorRef.current.innerHTML);
    onUpdateDraft(draftKey, (prev) => ({
      ...prev,
      body: clean,
      dirty: true,
      save_status: prev.save_status === 'saved' ? 'idle' : prev.save_status,
    }));
  };

  const execFormat = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    syncDomToDraft();
    captureCursor();
  };

  const handleInsertMediaAtCursor = (asset: MediaAsset, align: MediaAlignment) => {
    if (isLocked || !editorRef.current) return;

    editorRef.current.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && editorRef.current.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel?.removeAllRanges();
      sel?.addRange(savedRangeRef.current);
    } else {
      const endRange = document.createRange();
      endRange.selectNodeContents(editorRef.current);
      endRange.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(endRange);
    }

    const blockHtml = buildMediaBlockHtml(asset, align);
    const tpl = document.createElement('template');
    tpl.innerHTML = blockHtml;
    const node = tpl.content.firstElementChild;
    if (!node) return;

    const activeRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    if (activeRange && editorRef.current.contains(activeRange.commonAncestorContainer)) {
      activeRange.deleteContents();
      const spacer = document.createElement('p');
      spacer.innerHTML = '<br>';
      activeRange.insertNode(spacer);
      activeRange.insertNode(node);

      const afterRange = document.createRange();
      afterRange.setStart(spacer, 0);
      afterRange.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(afterRange);
      savedRangeRef.current = afterRange.cloneRange();
    } else {
      editorRef.current.appendChild(node);
    }

    syncDomToDraft();
  };

  const clearSelectedBlock = () => {
    if (selectedBlockRef.current) {
      selectedBlockRef.current.removeAttribute('data-selected');
      selectedBlockRef.current = null;
    }
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    captureCursor();
    const target = e.target as HTMLElement | null;
    const block = target?.closest('figure[data-rw-block]') as HTMLElement | null;
    clearSelectedBlock();
    if (block && editorRef.current?.contains(block)) {
      block.setAttribute('data-selected', 'true');
      selectedBlockRef.current = block;
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isLocked) return;
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (selectedBlockRef.current && editorRef.current?.contains(selectedBlockRef.current)) {
        e.preventDefault();
        selectedBlockRef.current.remove();
        selectedBlockRef.current = null;
        syncDomToDraft();
        captureCursor();
        return;
      }
    } else if (selectedBlockRef.current) {
      clearSelectedBlock();
    }
  };

  const insertHtmlFragmentAtCursor = (htmlFragment: string) => {
    if (!editorRef.current || !htmlFragment) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (
      savedRangeRef.current &&
      editorRef.current.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      sel?.removeAllRanges();
      sel?.addRange(savedRangeRef.current);
    } else if (!sel || sel.rangeCount === 0 || !editorRef.current.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const endRange = document.createRange();
      endRange.selectNodeContents(editorRef.current);
      endRange.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(endRange);
    }

    const activeRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    if (!activeRange || !editorRef.current.contains(activeRange.commonAncestorContainer)) {
      editorRef.current.insertAdjacentHTML('beforeend', htmlFragment);
      syncDomToDraft();
      return;
    }

    activeRange.deleteContents();
    const tpl = document.createElement('template');
    tpl.innerHTML = htmlFragment;
    const lastInserted = tpl.content.lastChild;
    activeRange.insertNode(tpl.content);

    if (lastInserted) {
      const afterRange = document.createRange();
      afterRange.setStartAfter(lastInserted);
      afterRange.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(afterRange);
      savedRangeRef.current = afterRange.cloneRange();
    }
    syncDomToDraft();
  };

  const uploadAndInsertFiles = async (files: File[]) => {
    if (isLocked || files.length === 0) return;
    captureCursor();
    const uploaded = await onUploadMediaFiles(draftKey, files);
    for (const asset of uploaded) {
      handleInsertMediaAtCursor(asset, 'center');
    }
  };

  const handleEditorPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (isLocked) return;
    const clipboard = e.clipboardData;
    if (!clipboard) return;

    // 1. Intercept pasted image files (e.g. screenshots or copied images)
    const imageFiles: File[] = [];
    for (const item of Array.from(clipboard.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      try {
        await uploadAndInsertFiles(imageFiles);
      } catch {
        // Upload error banner appears in Media Drawer / draft state
      }
      return;
    }

    // 2. Intercept rich HTML paste (strips Word/Docs class bloat & converts inline data:image/* to rwmedia assets)
    const html = clipboard.getData('text/html');
    if (html) {
      e.preventDefault();
      captureCursor();
      const cleaned = sanitizeArticleHtml(html);
      const container = document.createElement('div');
      container.innerHTML = cleaned;
      const inlineImgs = Array.from(container.querySelectorAll('img')).filter((img) =>
        (img.getAttribute('src') || '').startsWith('data:image/')
      );

      for (const img of inlineImgs) {
        const src = img.getAttribute('src') || '';
        try {
          const blob = await fetch(src).then((r) => r.blob());
          const ext = blob.type.includes('png')
            ? 'png'
            : blob.type.includes('webp')
            ? 'webp'
            : 'jpg';
          const file = new File([blob], `pasted-image.${ext}`, {
            type: blob.type || 'image/jpeg',
          });
          const uploaded = await onUploadMediaFiles(draftKey, [file]);
          if (uploaded[0]) {
            const blockHtml = buildMediaBlockHtml(uploaded[0], 'center');
            const holder = document.createElement('template');
            holder.innerHTML = blockHtml;
            const node = holder.content.firstElementChild;
            if (node) {
              img.replaceWith(node);
              continue;
            }
          }
          img.remove();
        } catch {
          img.remove();
        }
      }

      insertHtmlFragmentAtCursor(container.innerHTML);
    }
  };

  const handleEditorDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    if (isLocked) return;
    const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length === 0) return;
    e.preventDefault();
    try {
      await uploadAndInsertFiles(files);
    } catch {
      // Upload error surfaced cleanly
    }
  };

  const handleAddKeyword = () => {
    const clean = normalizeKeyword(keywordInput);
    if (!clean) return;
    if (draft.keywords.length >= 20 || draft.keywords.includes(clean)) {
      setKeywordInput('');
      return;
    }
    onUpdateDraft(draftKey, (prev) => ({
      ...prev,
      keywords: [...prev.keywords, clean],
      dirty: true,
    }));
    setKeywordInput('');
  };

  const handleRemoveKeyword = (kw: string) => {
    onUpdateDraft(draftKey, (prev) => ({
      ...prev,
      keywords: prev.keywords.filter((k) => k !== kw),
      dirty: true,
    }));
  };

  const validateForSubmit = (): string[] => {
    const errs: string[] = [];
    const trimmedHeadline = draft.headline.trim();
    const plainBodyText = stripHtmlToText(draft.body);
    if (trimmedHeadline.length < 5) {
      errs.push('Headline must be at least 5 characters.');
    }
    if (plainBodyText.length < 20) {
      errs.push('Article body must contain at least 20 characters of story text.');
    }
    if (!draft.category_id) {
      errs.push('Please select a category.');
    }
    if (draft.upload_state === 'uploading') {
      errs.push('Please wait for image upload to finish.');
    }
    logArticleFlow(
      'ui.validate_for_submit',
      {
        draftKey,
        articleId: draft.articleId,
        draftArticleId: draft.draftArticleId,
        status: draft.status,
        headlineLength: trimmedHeadline.length,
        plainBodyTextLength: plainBodyText.length,
        bodyHtmlLength: draft.body.length,
        categoryId: draft.category_id,
        uploadState: draft.upload_state,
        keywordsCount: draft.keywords.length,
        hasCoverImage: Boolean(draft.featured_image_url),
        passed: errs.length === 0,
        validationErrors: errs,
      },
      errs.length === 0 ? 'info' : 'warn'
    );
    return errs;
  };

  const handleTriggerSubmit = () => {
    const errs = validateForSubmit();
    setValidationErrors(errs);
    if (errs.length === 0) {
      logArticleFlow('ui.submit_modal_opened', {
        draftKey,
        articleId: draft.articleId,
        status: draft.status,
      });
      setSubmitModalOpen(true);
    }
  };

  const handleConfirmSubmit = async () => {
    logArticleFlow('ui.submit_confirmed_click', {
      draftKey,
      articleId: draft.articleId,
      draftArticleId: draft.draftArticleId,
      status: draft.status,
      baseRowVersion: draft.base_row_version,
    });
    setSubmitting(true);
    try {
      await onSubmitForReview(draftKey);
    } finally {
      setSubmitting(false);
      // Always close modal after Firebase responds (success navigates out; error surfaces banner cleanly)
      setSubmitModalOpen(false);
    }
  };

  return (
    <div className="relative space-y-5 max-w-4xl pr-6 sm:pr-8">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToMyArticles}
            className="text-xs font-semibold text-[#365CCB] hover:underline mb-1 inline-block"
          >
            ← Back to Stories
          </button>
          <h2 className="text-xl font-extrabold text-[#202B33]">
            {draft.articleId ? 'Edit Article' : 'Create New Article'}
          </h2>
          <p className="text-xs text-gray-500">
            Status: <span className="font-semibold text-[#202B33]">{getStatusLabel(draft.status)}</span>
            {draft.last_saved_at ? ` · Last confirmed save: ${formatKigaliDate(draft.last_saved_at, true)}` : ' · Unsaved local draft preserved'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenPreview(draftKey)}
            className="min-h-[42px] px-3.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center gap-1.5"
          >
            <Eye className="w-4 h-4" />
            <span>Preview</span>
          </button>

          {!isLocked && (
            <>
              <button
                type="button"
                onClick={() => {
                  setValidationErrors([]);
                  logArticleFlow('ui.save_draft_click', {
                    draftKey,
                    articleId: draft.articleId,
                    draftArticleId: draft.draftArticleId,
                    status: draft.status,
                    headlineLength: draft.headline.trim().length,
                    bodyHtmlLength: draft.body.length,
                    categoryId: draft.category_id,
                    baseRowVersion: draft.base_row_version,
                    dirty: draft.dirty,
                  });
                  void onSaveDraft(draftKey);
                }}
                disabled={draft.save_status === 'saving'}
                className="min-h-[42px] px-4 rounded-lg border border-[#365CCB] bg-white text-xs font-bold text-[#365CCB] hover:bg-blue-50 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  {draft.save_status === 'saving'
                    ? 'Saving...'
                    : draft.status === 'published'
                    ? 'Save Live Changes'
                    : draft.articleId
                    ? 'Save Changes'
                    : 'Save Draft'}
                </span>
              </button>

              {!(
                currentUser.role === 'admin' &&
                (draft.status === 'revision_required' ||
                  draft.status === 'pending_review' ||
                  draft.status === 'published')
              ) && (
                <button
                  type="button"
                  onClick={handleTriggerSubmit}
                  disabled={draft.save_status === 'saving' || submitting}
                  className="min-h-[42px] px-4 rounded-lg bg-[#5684FF] text-white text-xs font-bold hover:opacity-95 inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {draft.status === 'revision_required' ? 'Resubmit' : 'Submit for Review'}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {draft.status === 'revision_required' && draft.revision_note && (
        <div className="p-4 rounded-xl bg-pink-50 border border-pink-200 text-sm text-[#202B33] space-y-1">
          <p className="font-bold text-[#C60060]">Revision Note:</p>
          <p className="text-xs leading-relaxed">{draft.revision_note}</p>
        </div>
      )}

      {draft.save_status === 'error' && draft.save_error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-red-800">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Save failed — your draft is preserved locally</p>
              <p className="text-xs mt-0.5">{draft.save_error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSaveDraft(draftKey)}
            className="min-h-[38px] px-3.5 rounded-lg bg-red-700 text-white text-xs font-bold"
          >
            Retry Save
          </button>
        </div>
      )}

      {draft.save_status === 'saved' && !draft.dirty && (
        <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-xs text-green-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#439839] shrink-0" />
          <span>Confirmed saved to Rwanda in newsroom database.</span>
        </div>
      )}

      {validationErrors.length > 0 && (
        <div role="alert" className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
          <p className="font-bold">Please fix before submitting:</p>
          <ul className="list-disc pl-4 space-y-0.5">
            {validationErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Editor Form */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="editor-category" className="block text-xs font-bold text-gray-700">
              Category *
            </label>
            <select
              id="editor-category"
              disabled={isLocked}
              value={
                sortedCategories.some((c) => c.slug === draft.category_id)
                  ? draft.category_id
                  : sortedCategories[0]?.slug || draft.category_id
              }
              onChange={(e) =>
                onUpdateDraft(draftKey, (prev) => ({
                  ...prev,
                  category_id: e.target.value as CategorySlug,
                  dirty: true,
                }))
              }
              className="w-full min-h-[44px] px-3 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:border-[#5684FF] disabled:bg-gray-100"
            >
              {sortedCategories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-gray-700">
              Author (Read-Only)
            </label>
            <div className="min-h-[44px] px-3 rounded-xl border border-gray-200 bg-[#F7F7F7] flex items-center text-sm text-gray-700 font-medium">
              {currentUser.display_name}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="editor-headline" className="block text-xs font-bold text-gray-700">
              Headline *
            </label>
            <span className="text-[11px] text-gray-400 tabular-nums">
              {draft.headline.length}/200
            </span>
          </div>
          <input
            id="editor-headline"
            type="text"
            maxLength={200}
            disabled={isLocked}
            value={draft.headline}
            onChange={(e) =>
              onUpdateDraft(draftKey, (prev) => ({
                ...prev,
                headline: e.target.value,
                dirty: true,
                save_status: prev.save_status === 'saved' ? 'idle' : prev.save_status,
              }))
            }
            placeholder="Write a clear, accurate headline..."
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-gray-300 text-base font-bold text-[#202B33] focus:outline-none focus:border-[#5684FF] disabled:bg-gray-100"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="editor-subtitle" className="block text-xs font-bold text-gray-700">
              Subtitle / Standfirst
            </label>
            <span className="text-[11px] text-gray-400 tabular-nums">
              {draft.subtitle.length}/400
            </span>
          </div>
          <textarea
            id="editor-subtitle"
            rows={2}
            maxLength={400}
            disabled={isLocked}
            value={draft.subtitle}
            onChange={(e) =>
              onUpdateDraft(draftKey, (prev) => ({
                ...prev,
                subtitle: e.target.value,
                dirty: true,
              }))
            }
            placeholder="Optional summary sentence that appears below the headline..."
            className="w-full p-3 rounded-xl border border-gray-300 text-sm text-[#202B33] focus:outline-none focus:border-[#5684FF] disabled:bg-gray-100"
          />
        </div>

        {/* Cover Image Status Bar (Set via Cover badge inside Media Drawer; NO Newsroom Desk Photos) */}
        {draft.featured_image_url && (
          <div className="p-3 rounded-xl border border-gray-200 bg-[#F7F7F7] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={draft.featured_image_url}
                alt={draft.featured_image_alt || 'Cover'}
                className="w-16 h-11 rounded-md object-cover bg-gray-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#202B33]">Cover Image Selected</p>
                <p className="text-[11px] text-gray-500 truncate">
                  {draft.featured_image_caption || 'Tap Caption & Credit to add metadata'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMediaModalOpen(true)}
                className="min-h-[34px] px-3 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-[#202B33] inline-flex items-center gap-1"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Caption &amp; Credit</span>
              </button>
              {!isLocked && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDraft(draftKey, (prev) => ({
                      ...prev,
                      featured_image_url: '',
                      featured_image_caption: '',
                      featured_image_credit: '',
                      featured_image_alt: '',
                      dirty: true,
                    }))
                  }
                  className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* Rich Text WYSIWYG Story Body */}
        <div className="space-y-2 pt-2 border-t border-gray-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-gray-700">
              Article Body * <span className="font-normal text-gray-400">(Use right tab handle to attach &amp; align photos or YouTube videos)</span>
            </label>
            <span className="text-[11px] text-gray-500 tabular-nums">{wordTotal} words</span>
          </div>

          {!isLocked && (
            <div
              data-no-swipe="true"
              className="flex flex-wrap items-center gap-1 p-1.5 rounded-t-xl border border-b-0 border-gray-300 bg-[#F7F7F7]"
            >
              <button type="button" onClick={() => execFormat('bold')} title="Bold" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <Bold className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => execFormat('italic')} title="Italic" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <Italic className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => execFormat('underline')} title="Underline" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <Underline className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => execFormat('formatBlock', 'h2')} title="Section Heading" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <Heading2 className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => execFormat('insertUnorderedList')} title="Bullet List" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <List className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => execFormat('formatBlock', 'blockquote')} title="Quote" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <Quote className="w-4 h-4" />
              </button>
              <span className="w-px h-5 bg-gray-300 mx-1" />
              <button type="button" onClick={() => execFormat('undo')} title="Undo" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <Undo2 className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => execFormat('redo')} title="Redo" className="min-w-[36px] min-h-[36px] rounded hover:bg-white flex items-center justify-center">
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          )}

          <div
            ref={editorRef}
            data-no-swipe="true"
            contentEditable={!isLocked}
            suppressContentEditableWarning
            onInput={syncDomToDraft}
            onClick={handleEditorClick}
            onKeyUp={captureCursor}
            onMouseUp={captureCursor}
            onBlur={captureCursor}
            onKeyDown={handleEditorKeyDown}
            onPaste={(e) => void handleEditorPaste(e)}
            onDrop={(e) => void handleEditorDrop(e)}
            aria-label="Article rich text editor"
            className={`min-h-[280px] p-4 border border-gray-300 ${
              isLocked ? 'rounded-xl bg-gray-50' : 'rounded-b-xl bg-white'
            } article-prose focus:outline-none focus:border-[#5684FF]`}
          />
        </div>

        {/* Keywords */}
        <div className="space-y-2 pt-2 border-t border-gray-100">
          <label htmlFor="keyword-input" className="block text-xs font-bold text-gray-700">
            Keywords ({draft.keywords.length}/20)
          </label>
          {!isLocked && (
            <div className="flex gap-2">
              <input
                id="keyword-input"
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddKeyword();
                  }
                }}
                placeholder="Add topic tag and press Enter"
                className="flex-1 min-h-[42px] px-3 rounded-xl border border-gray-300 text-sm focus:outline-none focus:border-[#5684FF]"
              />
              <button
                type="button"
                onClick={handleAddKeyword}
                className="min-h-[42px] px-4 rounded-xl border border-gray-300 text-xs font-bold hover:bg-gray-50"
              >
                Add
              </button>
            </div>
          )}
          {draft.keywords.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {draft.keywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#202B33] bg-[#F7F7F7] border border-gray-200 px-2.5 py-1 rounded-md"
                >
                  <span>{kw}</span>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => handleRemoveKeyword(kw)}
                      aria-label={`Remove ${kw}`}
                      className="text-gray-500 hover:text-red-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Slide-In Right-Edge Media Drawer (v1.1 Spec) */}
      <MediaDrawer
        open={draft.drawerOpen}
        tab={draft.drawerTab}
        assets={draft.mediaAssets}
        selectedMediaId={draft.selectedMediaId}
        coverImageUrl={draft.featured_image_url}
        uploadState={draft.upload_state}
        uploadProgress={draft.upload_progress}
        uploadError={draft.upload_error}
        locked={isLocked}
        onCaptureCursor={captureCursor}
        onToggleOpen={() =>
          onUpdateDraft(draftKey, (prev) => ({ ...prev, drawerOpen: !prev.drawerOpen }))
        }
        onChangeTab={(tab) =>
          onUpdateDraft(draftKey, (prev) => ({ ...prev, drawerTab: tab }))
        }
        onSelectCard={(mediaId) =>
          onUpdateDraft(draftKey, (prev) => ({ ...prev, selectedMediaId: mediaId }))
        }
        onUploadFiles={async (files) => {
          await onUploadMediaFiles(draftKey, files);
        }}
        onAddYouTubeUrl={(url) => onAddYouTubeVideo(draftKey, url)}
        onInsertMedia={handleInsertMediaAtCursor}
        onSetCoverPhoto={(asset) =>
          onUpdateDraft(draftKey, (prev) => ({
            ...prev,
            featured_image_url: asset.data_url || '',
            featured_media_id: asset.id,
            featured_image_caption: (prev.featured_image_caption || asset.caption || '').slice(0, 240),
            featured_image_credit: (prev.featured_image_credit || asset.credit || '').slice(0, 120),
            featured_image_alt: (prev.featured_image_alt || asset.alt_text || '').slice(0, 240),
            dirty: true,
          }))
        }
        onDeleteAttachment={(asset) => onDeleteMediaAsset(draftKey, asset)}
      />

      {/* Cover Caption/Credit Modal */}
      {mediaModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#202B33]">Cover Image Details</h3>
              <button
                type="button"
                onClick={() => setMediaModalOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Caption</label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.featured_image_caption}
                  onChange={(e) =>
                    onUpdateDraft(draftKey, (prev) => ({
                      ...prev,
                      featured_image_caption: e.target.value.slice(0, 240),
                      dirty: true,
                    }))
                  }
                  placeholder="Describe what the photograph depicts..."
                  className="w-full min-h-[42px] px-3 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Photo Credit</label>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.featured_image_credit}
                  onChange={(e) =>
                    onUpdateDraft(draftKey, (prev) => ({
                      ...prev,
                      featured_image_credit: e.target.value.slice(0, 120),
                      dirty: true,
                    }))
                  }
                  placeholder="Photographer or newsroom desk"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Alt Text (Accessibility)</label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.featured_image_alt}
                  onChange={(e) =>
                    onUpdateDraft(draftKey, (prev) => ({
                      ...prev,
                      featured_image_alt: e.target.value.slice(0, 240),
                      dirty: true,
                    }))
                  }
                  placeholder="Concise description for screen readers"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-gray-300 text-sm"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMediaModalOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#5684FF] text-white text-sm font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {submitModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-[#202B33]">
              {draft.status === 'revision_required'
                ? 'Resubmit Article for Editorial Review?'
                : 'Submit Article for Editorial Review?'}
            </h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              Once submitted, editing is locked while an Administrator reviews and assigns publishing priority.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                disabled={submitting}
                className="min-h-[42px] px-4 rounded-lg border border-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                disabled={submitting}
                className="min-h-[42px] px-4 rounded-lg bg-[#5684FF] text-white text-sm font-bold disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
