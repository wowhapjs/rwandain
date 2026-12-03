import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { INITIAL_CATEGORIES } from './data/seedData';
import { auth } from './firebase';
import {
  adminApproveAndPublish,
  adminBulkApprove,
  adminCreateCategory,
  adminCreateUserInvite,
  adminDeleteCategory,
  adminDeleteUserInvite,
  adminMoveArticleToTrash,
  adminPermanentlyDeleteArticle,
  adminPurgeExpiredTrash,
  adminRequestRevision,
  adminRestoreArticleFromTrash,
  adminSaveCategoryOrder,
  adminSetArticlePriority,
  adminUnpublishArticle,
  adminUpdateUserRoleAndActive,
  clearAdminAnalyticsCache,
  createArticleComment,
  deleteArticleComment,
  ensureUserProfile,
  fetchAdminAnalytics,
  fetchAllArticlesForAdmin,
  fetchAllUsers,
  fetchArticleForCms,
  fetchCommentsForArticle,
  fetchMediaAssetsForArticle,
  fetchMyArticles,
  fetchPublicBundle,
  fetchPublishedArticleById,
  rebuildPublicFeed,
  fetchPublishedArticleBySlug,
  fetchPublishedMediaAssetsForArticle,
  fetchReviewedArticleVersions,
  fetchUserInvites,
  getAnalyticsConsent,
  makeId,
  recordAdminReviewOpened,
  recordPublicPageView,
  refreshUserProfile,
  removeMediaAssetRecord,
  saveMediaAssetRecord,
  saveReporterDraft,
  saveYouTubeMediaAssetRecord,
  seedInitialNewsroomIfEmpty,
  setAnalyticsConsent,
  signInWithGoogleAndSync,
  signOutAccount,
  submitReporterArticle,
  updateOwnDisplayName,
  updateOwnPhotoUrl,
} from './services/newsroomService';
import {
  AnalyticsSummary,
  Article,
  ArticleComment,
  ArticlePriority,
  Category,
  CategorySlug,
  EditorDraftState,
  MediaAsset,
  PageId,
  TabTaskState,
  UserInvite,
  UserProfile,
  UserRole,
} from './types';
import {
  compressAndStripExifImage,
  dehydrateMediaUrlsForStorage,
  extractInlineDataImagesFromHtml,
  formatUserFacingError,
} from './utils/formatting';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicShell } from './components/PublicShell';
import {
  ArticleDetailView,
  CategoryView,
  HomeView,
  NotFoundView,
  SearchResultsView,
} from './components/PublicViews';
import { SignInView } from './components/SignInView';
import { CmsShell } from './components/CmsShell';
import { ArticleEditorView, MyArticlesView } from './components/ReporterViews';
import { ArticlePreviewReviewView } from './components/ArticlePreviewReviewView';
import {
  AdminDashboardView,
  ArticleApprovalView,
  CategoryManagementView,
  UserManagementView,
} from './components/AdminViews';
import { FooterTabBar, getFooterTabsForUser } from './components/FooterTabBar';

function createEmptyDraft(articleId: string | null = null): EditorDraftState {
  return {
    articleId,
    draftArticleId: articleId || makeId('art'),
    category_id: 'common',
    headline: '',
    subtitle: '',
    body: '<p></p>',
    keywords: [],
    featured_image_url: '',
    featured_image_caption: '',
    featured_image_credit: '',
    featured_image_alt: '',
    featured_media_id: null,
    mediaAssets: [],
    selectedMediaId: null,
    drawerOpen: false,
    drawerTab: 'photos',
    upload_state: 'idle',
    upload_progress: 0,
    upload_error: null,
    dirty: false,
    save_status: 'idle',
    save_error: null,
    last_saved_at: null,
    base_row_version: 1,
    base_content_version: 1,
    status: 'draft',
    revision_note: null,
  };
}

function articleToDraft(art: Article, mediaAssets: MediaAsset[] = []): EditorDraftState {
  return {
    articleId: art.id,
    draftArticleId: art.id,
    category_id: art.category_id,
    headline: art.headline,
    subtitle: art.subtitle || '',
    body: art.body || '<p></p>',
    keywords: [...art.keywords],
    featured_image_url: art.featured_image_url || '',
    featured_image_caption: art.featured_image_caption || '',
    featured_image_credit: art.featured_image_credit || '',
    featured_image_alt: art.featured_image_alt || '',
    featured_media_id: mediaAssets.find(a => !!a.data_url && a.data_url === art.featured_image_url)?.id || null,
    mediaAssets,
    selectedMediaId: null,
    drawerOpen: false,
    drawerTab: 'photos',
    upload_state: art.featured_image_url ? 'ready' : 'idle',
    upload_progress: art.featured_image_url ? 100 : 0,
    upload_error: null,
    dirty: false,
    save_status: 'idle',
    save_error: null,
    last_saved_at: art.updated_at,
    base_row_version: art.row_version,
    base_content_version: art.content_version,
    status: art.status,
    revision_note: art.revision_note || null,
  };
}

const DEFAULT_TASK_STATE: TabTaskState = {
  homeScrollY: 0,
  categorySlug: 'common',
  categoryDisplayMode: 'image',
  categoryLimit: 20,
  categoryScrollY: 0,
  searchQuery: '',
  searchDisplayMode: 'list',
  searchLimit: 20,
  approvalTab: 'pending_review',
  approvalPage: 1,
  approvalSelectedIds: [],
  myArticlesFilter: 'all',
  manageSection: 'users',
  categoryDraftOrders: {
    common: 1,
    sports: 2,
    life: 3,
    culture: 4,
    people: 5,
  },
};

function draftStorageKey(uid: string): string {
  return `rwandain_editor_drafts_${uid}`;
}

function makeRequestKey(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  // Public catalog state
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [publishedArticles, setPublishedArticles] = useState<Article[]>([]);
  const [authorNames, setAuthorNames] = useState<Record<string, string>>({});
  const [authorAvatars, setAuthorAvatars] = useState<Record<string, string | null>>({});
  const [publicLoading, setPublicLoading] = useState<boolean>(true);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [feedState, setFeedState] = useState<'unknown' | 'building' | 'ready' | 'fallback'>('unknown');
  const [feedError, setFeedError] = useState<string | null>(null);
  const publicRequest = useRef(0);
  const detailOpenRequest = useRef(0);
  const syncedArticleHash = useRef('');
  const [analyticsConsent, setAnalyticsConsentState] = useState<boolean>(() =>
    getAnalyticsConsent()
  );

  // Auth & User state
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Private CMS state (always cleared on sign-out)
  const [myArticles, setMyArticles] = useState<Article[]>([]);
  const [adminArticles, setAdminArticles] = useState<Article[]>([]);
  const [reviewedVersions, setReviewedVersions] = useState<Record<string, number>>({});
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [userInvites, setUserInvites] = useState<UserInvite[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [analyticsError, setAnalyticsError] = useState<boolean>(false);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const cmsArticleRequest = useRef(0);
  const cmsLoaded = useRef(new Set<string>());
  const cmsStarted = useRef(new Set<string>());
  const adminFeedChecked = useRef<string | null>(null);
  const cmsPeopleRequest = useRef(0);
  const analyticsRequest = useRef(0);
  const [cmsLoading, setCmsLoading] = useState<boolean>(false);
  const [cmsError, setCmsError] = useState<string | null>(null);

  // Connected Navigation & Preserved Tab / Draft State
  const [activeTabId, setActiveTabId] = useState<string>('home');
  const [activePage, setActivePage] = useState<PageId>('P01');
  const [returnStack, setReturnStack] = useState<{ page: PageId; tab: string } | null>(null);
  const [activeArticleDetail, setActiveArticleDetail] = useState<Article | null>(null);
  const [detailMediaAssets, setDetailMediaAssets] = useState<MediaAsset[]>([]);
  const detailRequestId = useRef(0);
  const [detailComments, setDetailComments] = useState<ArticleComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState<boolean>(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [activeReviewArticle, setActiveReviewArticle] = useState<Article | null>(null);
  const [reviewMediaAssets, setReviewMediaAssets] = useState<MediaAsset[]>([]);
  const [activeDraftKey, setActiveDraftKey] = useState<string>('new');
  const [drafts, setDrafts] = useState<Record<string, EditorDraftState>>({
    new: createEmptyDraft(null),
  });
  const [taskState, setTaskState] = useState<TabTaskState>(DEFAULT_TASK_STATE);

  // Touch swipe state for connected footer tabs
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  // Sync category orders and fallback selected category when categories change
  useEffect(() => {
    const map: Record<CategorySlug, number> = {};
    for (const c of categories) {
      map[c.slug] = c.sort_order;
    }
    setTaskState((prev) => ({
      ...prev,
      categoryDraftOrders: map,
      categorySlug:
        categories.length > 0 && !categories.some((c) => c.slug === prev.categorySlug)
          ? categories[0].slug
          : prev.categorySlug,
    }));
  }, [categories]);

  // Persist reporter/admin drafts per user ID (dehydrated body + no large blobs to avoid quota errors)
  useEffect(() => {
    if (!currentUser || (currentUser.role !== 'reporter' && currentUser.role !== 'admin')) return;
    try {
      const serializable: Record<string, EditorDraftState> = {};
      for (const [k, d] of Object.entries(drafts)) {
        if (
          d.dirty ||
          d.headline ||
          (d.body && d.body !== '<p></p>') ||
          d.articleId ||
          d.mediaAssets.length > 0
        ) {
          serializable[k] = {
            ...d,
            body: dehydrateMediaUrlsForStorage(d.body, d.mediaAssets),
            mediaAssets: [],
            save_status: d.save_status === 'saving' ? 'idle' : d.save_status,
          };
        }
      }
      window.localStorage.setItem(draftStorageKey(currentUser.id), JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors if image dataUrl is large
    }
  }, [drafts, currentUser]);

  const clearPrivateState = useCallback((uidToPurge?: string) => {
    if (uidToPurge) {
      try {
        window.localStorage.removeItem(draftStorageKey(uidToPurge));
      } catch {
        // Ignore
      }
    }
    // Also remove any lingering newsroom draft keys
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('rwandain_editor_drafts_')) {
          keysToDelete.push(k);
        }
      }
      keysToDelete.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore
    }

    setMyArticles([]);
    setAdminArticles([]);
    setReviewedVersions({});
    setAllUsers([]);
    setUserInvites([]);
    cmsArticleRequest.current++;
    cmsLoaded.current.clear();
    cmsStarted.current.clear();
    adminFeedChecked.current = null;
    cmsPeopleRequest.current++;
    analyticsRequest.current++;
    clearAdminAnalyticsCache();
    setAnalytics(null);
    setAnalyticsError(false);
    setAnalyticsLoading(false);
    setCmsError(null);
    setCmsLoading(false);
    setActiveReviewArticle(null);
    setReviewMediaAssets([]);
    setActiveDraftKey('new');
    setDrafts({ new: createEmptyDraft(null) });
    setTaskState((prev) => ({
      ...DEFAULT_TASK_STATE,
      categoryDraftOrders: prev.categoryDraftOrders,
      categorySlug: prev.categorySlug,
      categoryDisplayMode: prev.categoryDisplayMode,
      searchDisplayMode: prev.searchDisplayMode,
    }));
  }, []);

  // One server document is the normal public bootstrap. Never use a persistent
  // feed cache that could continue showing a withdrawn story after reopening.
  const applyPublicBundle = useCallback((bundle: Awaited<ReturnType<typeof fetchPublicBundle>>) => {
    setCategories(bundle.categories);
    setPublishedArticles(bundle.articles);
    setAuthorNames(prev => ({ ...prev, ...bundle.names }));
    setAuthorAvatars(prev => ({ ...prev, ...bundle.avatars }));
    setFeedState(bundle.source === 'feed' ? 'ready' : 'fallback');
  }, []);
  const refreshPublicData = useCallback(async () => {
    const request = ++publicRequest.current;
    setPublicLoading(true);
    setPublicError(null);
    try {
      const bundle = await fetchPublicBundle();
      if (request === publicRequest.current) applyPublicBundle(bundle);
    } catch (err) {
      if (request === publicRequest.current) {
        setPublishedArticles([]);
        setPublicError(err instanceof Error ? err.message : 'Unable to fetch published stories.');
      }
    } finally {
      if (request === publicRequest.current) setPublicLoading(false);
    }
  }, [applyPublicBundle]);

  // Only an active admin builds a public projection. Every publish workflow
  // calls this once after its source writes (once for the entire bulk action).
  const refreshPublishedList = useCallback(async (admin?: UserProfile, force = false) => {
    const request = ++publicRequest.current;
    setFeedError(null);
    if (admin?.role === 'admin' && admin.is_active) setFeedState('building');
    try {
      const bundle = admin?.role === 'admin' && admin.is_active
        ? await rebuildPublicFeed(admin, force) : await fetchPublicBundle();
      if (request === publicRequest.current) { applyPublicBundle(bundle); setPublicError(null); }
    } catch (err) {
      if (request !== publicRequest.current) return;
      setFeedError(err instanceof Error ? err.message : 'Unable to rebuild public feed.');
      setFeedState('fallback');
      // A failed rebuild never rolls back a committed publish or makes its UI
      // report a false write failure. Fall back to a fresh source read.
      // Quota exhaustion must not trigger another full scan.
      const message = err instanceof Error ? err.message : String(err);
      if (/quota|resource-exhausted/i.test(message)) {
        setPublishedArticles([]); setPublicError(message);
      } else {
        try {
          const bundle = await fetchPublicBundle();
          if (request === publicRequest.current) { applyPublicBundle(bundle); setPublicError(null); }
        } catch (fallbackError) {
          if (request === publicRequest.current) {
            setPublishedArticles([]);
            setPublicError(fallbackError instanceof Error ? fallbackError.message : 'Unable to load public data.');
          }
        }
      }
    } finally {
      if (request === publicRequest.current) setPublicLoading(false);
    }
  }, [applyPublicBundle]);

  // Fetch only the CMS domain that changed. Full refresh remains available on demand.
  const refreshCmsData = useCallback(async (user: UserProfile | null, scope: 'all' | 'articles' | 'people' = 'all') => {
    if (!user || !user.is_active || (user.role !== 'reporter' && user.role !== 'admin')) return;
    const owner = `${user.id}:${user.role}`;
    const articleRequest = scope !== 'people' ? ++cmsArticleRequest.current : null;
    const peopleRequest = user.role === 'admin' && scope !== 'articles' ? ++cmsPeopleRequest.current : null;
    const isCurrent = () => auth.currentUser?.uid === user.id;
    setCmsLoading(true);
    setCmsError(null);
    try {
      if (user.display_name) {
        setAuthorNames(prev => ({ ...prev, [user.id]: user.display_name }));
        setAuthorAvatars(prev => ({ ...prev, [user.id]: user.photo_url || null }));
      }
      if (user.role === 'admin') {
        if (scope !== 'people') {
          const all = await fetchAllArticlesForAdmin();
          if (!isCurrent()) return;
          const purged = scope === 'all' ? await adminPurgeExpiredTrash(user, all) : 0;
          const latest = purged > 0 ? await fetchAllArticlesForAdmin() : all;
          const reviews = await fetchReviewedArticleVersions();
          if (!isCurrent()) return;
          if (articleRequest === cmsArticleRequest.current) {
            setAdminArticles(latest);
            // The admin collection already includes their own articles.
            setMyArticles(latest.filter(a => a.author_id === user.id && !a.is_deleted).sort((a,b) =>
              new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()));
            setReviewedVersions(reviews);
            cmsLoaded.current.add(`${owner}:articles`);
          }
        }
        if (scope !== 'articles') {
          const [users, invites] = await Promise.all([fetchAllUsers(), fetchUserInvites()]);
          if (!isCurrent() || peopleRequest !== cmsPeopleRequest.current) return;
          setAllUsers(users);
          setUserInvites(invites);
          cmsLoaded.current.add(`${owner}:people`);
          setAuthorNames(prev => ({ ...prev, ...Object.fromEntries(users.filter(u => u.display_name).map(u => [u.id,u.display_name])) }));
          setAuthorAvatars(prev => ({ ...prev, ...Object.fromEntries(users.map(u => [u.id,u.photo_url || null])) }));
        }
      } else if (scope !== 'people') {
        const mine = await fetchMyArticles(user.id);
        if (isCurrent() && articleRequest === cmsArticleRequest.current) { setMyArticles(mine); cmsLoaded.current.add(`${owner}:articles`); }
      }
    } catch (err) {
      if (isCurrent()) setCmsError(err instanceof Error ? err.message : 'Unable to refresh editorial workspace data.');
    } finally {
      if (isCurrent()) setCmsLoading(false);
    }
  }, []);

  // Exact unique visitors and rankings still require a full scan. Load only
  // on explicit request; the service coalesces and caches for 10 minutes.
  const refreshAnalytics = useCallback(async (uid: string) => {
    const request = ++analyticsRequest.current;
    setAnalyticsLoading(true);
    try {
      const summary = await fetchAdminAnalytics();
      if (auth.currentUser?.uid !== uid || request !== analyticsRequest.current) return;
      setAnalytics(summary);
      setAnalyticsError(false);
    } catch {
      if (auth.currentUser?.uid === uid && request === analyticsRequest.current) setAnalyticsError(true);
    } finally {
      if (auth.currentUser?.uid === uid && request === analyticsRequest.current) setAnalyticsLoading(false);
    }
  }, []);

  // Use the server-confirmed article returned by save/submit instead of reading every article again.
  const applySavedArticle = (article: Article, user: UserProfile) => {
    if (auth.currentUser?.uid !== user.id) return;
    cmsArticleRequest.current++; // A slower previous list request cannot overwrite this confirmed mutation.
    const upsert = (list: Article[], bySubmission: boolean) => [article, ...list.filter(a => a.id !== article.id)]
      .sort((a,b) => new Date((bySubmission && b.submitted_at) || b.updated_at).getTime() -
        new Date((bySubmission && a.submitted_at) || a.updated_at).getTime());
    if (article.author_id === user.id) setMyArticles(prev => article.is_deleted ? prev.filter(a => a.id !== article.id) : upsert(prev, false));
    if (user.role === 'admin') setAdminArticles(prev => upsert(prev, true));
    // If the user saved before a list load completed, reconcile the rest of that list.
    if (cmsLoading) void refreshCmsData(user, 'articles');
  };

  // Public data + Firebase Auth listener
  useEffect(() => {
    void refreshPublicData();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !fbUser.email) {
        clearAdminAnalyticsCache();
        setCurrentUser((prev) => {
          if (prev) clearPrivateState(prev.id);
          return null;
        });
        setAuthReady(true);
        return;
      }

      try {
        setAuthError(null);
        const profile = await ensureUserProfile(
          fbUser.uid,
          fbUser.email,
          fbUser.displayName || fbUser.email.split('@')[0],
          fbUser.photoURL
        );
        setCurrentUser(profile);
        setAuthError(null);

        // Restore any preserved unsaved drafts for this authenticated user & rehydrate Firestore media
        if (profile.role === 'reporter' || profile.role === 'admin') {
          try {
            const raw = window.localStorage.getItem(draftStorageKey(profile.id));
            if (raw) {
              const parsed = JSON.parse(raw) as Record<string, EditorDraftState>;
              if (parsed && typeof parsed === 'object') {
                const normalized: Record<string, EditorDraftState> = {};
                for (const [k, d] of Object.entries(parsed)) {
                  normalized[k] = {
                    ...createEmptyDraft(d.articleId || null),
                    ...d,
                    draftArticleId: d.draftArticleId || d.articleId || makeId('art'),
                    mediaAssets: Array.isArray(d.mediaAssets) ? d.mediaAssets : [],
                  };
                }
                setDrafts((prev) => ({ new: createEmptyDraft(null), ...prev, ...normalized }));

                // Media is fetched when the corresponding editor is opened.
              }
            }
          } catch {
            // Ignore corrupt draft cache
          }


        }
      } catch (err) {
        setAuthError(formatUserFacingError(err, 'Authentication check failed.'));
        setCurrentUser(null);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [clearPrivateState, refreshPublicData]);

  // Do not load private collections merely because Firebase restores a login.
  useEffect(() => {
    const user = currentUser;
    if (!user?.is_active || (user.role !== 'admin' && user.role !== 'reporter')) return;
    const owner = `${user.id}:${user.role}`;
    const wantArticles = activePage === 'P11' || (user.role === 'admin' && ['P05','P06','P13'].includes(activePage));
    const wantPeople = user.role === 'admin' && ['P06','P12'].includes(activePage);
    const articles = wantArticles && !cmsLoaded.current.has(`${owner}:articles`) && !cmsStarted.current.has(`${owner}:articles`);
    const people = wantPeople && !cmsLoaded.current.has(`${owner}:people`) && !cmsStarted.current.has(`${owner}:people`);
    if (articles || people) {
      const keys = [...(articles ? [`${owner}:articles`] : []), ...(people ? [`${owner}:people`] : [])];
      keys.forEach(k => cmsStarted.current.add(k));
      void refreshCmsData(user, articles && people ? 'all' : articles ? 'articles' : 'people')
        .finally(() => keys.forEach(k => cmsStarted.current.delete(k)));
    }
    if (user.role === 'admin' && ['P05','P06'].includes(activePage) && adminFeedChecked.current !== owner) {
      adminFeedChecked.current = owner;
      // Initialize an empty newsroom only on first entry to the editorial UI.
      // Once categories exist the seeding helper no longer resurrects sample stories.
      void (async () => {
        try { await seedInitialNewsroomIfEmpty(user); } catch { /* setup is optional */ }
        if (auth.currentUser?.uid === user.id) await refreshPublishedList(user);
      })();
    }
  }, [activePage, currentUser?.id, currentUser?.role, currentUser?.is_active, refreshCmsData, refreshPublishedList]);

  // The unsaved new-draft editor needs its media after a reload; other saved
  // drafts are already loaded by handleOpenEditArticle on demand.
  const restoredNewMedia = useRef(new Set<string>());
  const newDraftId = drafts.new?.draftArticleId;
  useEffect(() => {
    if (activePage !== 'P04' || !currentUser?.is_active || !newDraftId || drafts.new?.mediaAssets.length) return;
    const user = currentUser;
    const key = `${user.id}:${newDraftId}`;
    if (restoredNewMedia.current.has(key)) return;
    restoredNewMedia.current.add(key);
    void fetchMediaAssetsForArticle(newDraftId, user).then(assets => {
      if (auth.currentUser?.uid !== user.id || !assets.length) return;
      setDrafts(prev => prev.new?.draftArticleId === newDraftId && !prev.new.mediaAssets.length
        ? {...prev, new:{...prev.new, mediaAssets:assets}} : prev);
    }).catch(() => { restoredNewMedia.current.delete(key); });
  }, [activePage, currentUser?.id, currentUser?.is_active, newDraftId]);

  const loadDetailExtras = useCallback(async (articleId: string) => {
    const requestId = ++detailRequestId.current;
    setCommentsLoading(true);
    setCommentsError(null);
    setDetailMediaAssets([]);
    setDetailComments([]);
    // Media and comments must load independently. A comment permission or
    // network error must not discard a successful media response.
    await Promise.allSettled([
      fetchPublishedMediaAssetsForArticle(articleId).then((assets) => {
        if (detailRequestId.current === requestId) setDetailMediaAssets(assets);
      }),
      fetchCommentsForArticle(articleId)
        .then((cmts) => {
          if (detailRequestId.current === requestId) setDetailComments(cmts);
        })
        .catch((err) => {
          if (detailRequestId.current === requestId) {
            setCommentsError(err instanceof Error ? err.message : 'Unable to load article comments.');
          }
        })
        .finally(() => {
          if (detailRequestId.current === requestId) setCommentsLoading(false);
        }),
    ]);
  }, []);

  // Handle initial URL hash deep links (#article=slug, #category=slug, #search)
  useEffect(() => {
    const syncHash = async () => {
      const hash = window.location.hash;
      if (hash.startsWith('#article=')) {
        const slug = decodeURIComponent(hash.slice('#article='.length));
        if (syncedArticleHash.current === hash) return;
        syncedArticleHash.current = hash;
        const request = ++detailOpenRequest.current;
        const local = publishedArticles.find(a => a.slug === slug);
        const found = local ? await fetchPublishedArticleById(local.id) : await fetchPublishedArticleBySlug(slug);
        if (request !== detailOpenRequest.current) return;
        if (found) {
          setActiveArticleDetail(found);
          setActivePage('P03');
          void loadDetailExtras(found.id);
        } else {
          setActivePage('P20');
        }
      } else if (hash.startsWith('#category=')) {
        syncedArticleHash.current = '';
        const slug = decodeURIComponent(hash.slice('#category='.length)) as CategorySlug;
        if (categories.some((c) => c.slug === slug)) {
          setTaskState((prev) => ({ ...prev, categorySlug: slug }));
          setActiveTabId('category');
          setActivePage('P02');
        } else {
          setActivePage('P20');
        }
      } else if (hash === '#search') {
        syncedArticleHash.current = '';
        setActiveTabId('search');
        setActivePage('P08');
      }
    };

    if (!publicLoading) {
      void syncHash().catch(err => { setPublicError(err instanceof Error ? err.message : String(err)); setActivePage('P20'); });
    }
  }, [publicLoading, categories, loadDetailExtras]);

  // Record public page views non-blockingly when public views render
  useEffect(() => {
    if (activePage === 'P01') {
      void recordPublicPageView('home');
    } else if (activePage === 'P02') {
      void recordPublicPageView('category');
    } else if (activePage === 'P08') {
      void recordPublicPageView('search');
    } else if (activePage === 'P03' && activeArticleDetail) {
      void recordPublicPageView(
        'article_detail',
        activeArticleDetail.id,
        activeArticleDetail.headline
      );
    }
  }, [activePage, activeArticleDetail?.id, taskState.categorySlug]);

  // ---------------------------------------------------------------------------
  // Navigation & Connected Tab Handlers
  // ---------------------------------------------------------------------------

  const hasUnsavedNewDraft = useMemo(() => {
    const d = drafts.new;
    if (!d) return false;
    return Boolean(d.dirty || d.headline.trim() || (d.body && d.body !== '<p></p>'));
  }, [drafts.new]);

  const footerTabs = useMemo(
    () => getFooterTabsForUser(currentUser, hasUnsavedNewDraft),
    [currentUser, hasUnsavedNewDraft]
  );

  const selectTab = useCallback(
    (tabId: string) => {
      setReturnStack(null);
      setActiveTabId(tabId);
      switch (tabId) {
        case 'home':
          window.location.hash = '';
          setActivePage('P01');
          break;
        case 'category':
          window.location.hash = `#category=${taskState.categorySlug}`;
          setActivePage('P02');
          break;
        case 'search':
          window.location.hash = '#search';
          setActivePage('P08');
          break;
        case 'account':
          window.location.hash = '';
          setActivePage('P07');
          break;
        case 'my_articles':
          window.location.hash = '';
          setActivePage('P11');
          break;
        case 'write':
          window.location.hash = '';
          if (!drafts[activeDraftKey]) {
            setActiveDraftKey('new');
          }
          setActivePage(activeDraftKey === 'new' ? 'P04' : 'P09');
          break;
        case 'dashboard':
          window.location.hash = '';
          setActivePage('P06');
          break;
        case 'approval':
          window.location.hash = '';
          setActivePage('P05');
          break;
        case 'users':
          window.location.hash = '';
          setActivePage(taskState.manageSection === 'categories' ? 'P13' : 'P12');
          break;
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [activeDraftKey, drafts, taskState.categorySlug, taskState.manageSection]
  );

  // Horizontal touch swipe between footer tabs
  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest(
        '[data-no-swipe="true"], input, textarea, select, [contenteditable="true"], .no-scrollbar'
      )
    ) {
      swipeStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    // Only swipe between primary tab screens (not modal/stack screens like P03/P10)
    if (activePage === 'P03' || activePage === 'P10') return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const dt = Date.now() - start.time;
    if (dt > 600 || Math.abs(dx) < 72 || Math.abs(dy) > Math.abs(dx) * 0.55) {
      return;
    }
    const curIndex = footerTabs.findIndex((t) => t.id === activeTabId);
    if (curIndex === -1) return;
    if (dx < 0 && curIndex < footerTabs.length - 1) {
      selectTab(footerTabs[curIndex + 1].id);
    } else if (dx > 0 && curIndex > 0) {
      selectTab(footerTabs[curIndex - 1].id);
    }
  };

  const openArticleDetail = async (slug: string) => {
    setReturnStack({ page: activePage, tab: activeTabId });
    const request = ++detailOpenRequest.current;
    const local = publishedArticles.find(a => a.slug === slug);
    try {
      const fetched = local ? await fetchPublishedArticleById(local.id) : await fetchPublishedArticleBySlug(slug);
      if (request !== detailOpenRequest.current) return;
      if (fetched) {
        setActiveArticleDetail(fetched);
        setActivePage('P03');
        const hash = `#article=${encodeURIComponent(slug)}`;
        syncedArticleHash.current = hash;
        window.location.hash = hash;
        void loadDetailExtras(fetched.id);
      } else {
        setActiveArticleDetail(null);
        setActivePage('P20');
      }
    } catch (err) {
      if (request === detailOpenRequest.current) {
        setPublicError(err instanceof Error ? err.message : String(err));
        setActivePage('P20');
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const openCategoryPage = (slug: CategorySlug) => {
    setTaskState((prev) => ({
      ...prev,
      categorySlug: slug,
      categoryLimit: 20,
    }));
    setActiveTabId('category');
    setActivePage('P02');
    window.location.hash = `#category=${slug}`;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  // ---------------------------------------------------------------------------
  // Auth Handlers
  // ---------------------------------------------------------------------------

  const handleSignInGoogle = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const profile = await signInWithGoogleAndSync();
      setCurrentUser(profile);
      setAuthError(null);
      if (profile.role === 'admin') {
        setActiveTabId('dashboard');
        setActivePage('P06');
      } else if (profile.role === 'reporter') {
        setActiveTabId('my_articles');
        setActivePage('P11');
      } else {
        setActiveTabId('account');
        setActivePage('P07');
      }
    } catch (err) {
      setAuthError(
        formatUserFacingError(err, 'Google Sign-In failed or was canceled.')
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefreshRole = async () => {
    if (!currentUser) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const fresh = await refreshUserProfile(currentUser.id);
      if (fresh) {
        setCurrentUser(fresh);
        if (fresh.role !== 'admin' || !fresh.is_active) {
          cmsArticleRequest.current++;
          cmsLoaded.current.clear();
          cmsStarted.current.clear();
          adminFeedChecked.current = null;
          cmsPeopleRequest.current++;
          analyticsRequest.current++;
          clearAdminAnalyticsCache();
          setAnalytics(null);
          setAnalyticsError(false);
          setAnalyticsLoading(false);
          setAdminArticles([]);
          setReviewedVersions({});
          setAllUsers([]);
          setUserInvites([]);
        }
        if (fresh.role === 'reporter' || fresh.role === 'admin') {
          await refreshCmsData(fresh);
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not refresh role.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateDisplayName = async (newName: string) => {
    if (!currentUser) return;
    const updated = await updateOwnDisplayName(currentUser.id, newName);
    setCurrentUser(updated);
    setAuthorNames((prev) => ({ ...prev, [updated.id]: updated.display_name }));

    const patchArticles = (list: Article[]) =>
      list.map((a) =>
        a.author_id === updated.id && !a.id.startsWith('seed_')
          ? { ...a, author_name_snapshot: updated.display_name }
          : a
      );

    setPublishedArticles(patchArticles);
    setMyArticles(patchArticles);
    setAdminArticles(patchArticles);
    setDetailComments((prev) =>
      prev.map((c) =>
        c.author_id === updated.id ? { ...c, author_name_snapshot: updated.display_name } : c
      )
    );

    setActiveArticleDetail((prev) =>
      prev && prev.author_id === updated.id && !prev.id.startsWith('seed_')
        ? { ...prev, author_name_snapshot: updated.display_name }
        : prev
    );
    setActiveReviewArticle((prev) =>
      prev && prev.author_id === updated.id && !prev.id.startsWith('seed_')
        ? { ...prev, author_name_snapshot: updated.display_name }
        : prev
    );

    const tasks: Promise<unknown>[] = [updated.role === 'admin' ? refreshPublishedList(updated) : refreshPublicData()];
    if (activeArticleDetail) {
      tasks.push(
        fetchCommentsForArticle(activeArticleDetail.id)
          .then((cmts) => setDetailComments(cmts))
          .catch(() => undefined)
      );
    }
    if (updated.role === 'reporter' || updated.role === 'admin') {
      tasks.push(refreshCmsData(updated));
    }
    await Promise.all(tasks);
  };

  const handleUpdatePhoto = async (photoUrl: string | null) => {
    if (!currentUser) return;
    const updated = await updateOwnPhotoUrl(currentUser.id, photoUrl);
    setCurrentUser(updated);
    setAuthorAvatars((prev) => ({ ...prev, [updated.id]: updated.photo_url || null }));
    setDetailComments((prev) =>
      prev.map((c) =>
        c.author_id === updated.id ? { ...c, author_photo_url: updated.photo_url || null } : c
      )
    );

    const tasks: Promise<unknown>[] = [updated.role === 'admin' ? refreshPublishedList(updated) : refreshPublicData()];
    if (activeArticleDetail) {
      tasks.push(
        fetchCommentsForArticle(activeArticleDetail.id)
          .then((cmts) => setDetailComments(cmts))
          .catch(() => undefined)
      );
    }
    if (updated.role === 'reporter' || updated.role === 'admin') {
      tasks.push(refreshCmsData(updated));
    }
    await Promise.all(tasks);
  };

  const handleSignOut = async () => {
    const uid = currentUser?.id;
    setAuthLoading(true);
    try {
      await signOutAccount();
    } finally {
      clearPrivateState(uid);
      setCurrentUser(null);
      setActiveTabId('home');
      setActivePage('P01');
      window.location.hash = '';
      setAuthLoading(false);
    }
  };

  // Comments Handlers (Authenticated Google Users Only)
  const handleAddComment = async (
    articleId: string,
    body: string,
    parentCommentId: string | null = null
  ) => {
    if (!currentUser) {
      throw new Error('Sign in with Google to comment.');
    }
    await createArticleComment({
      articleId,
      user: currentUser,
      body,
      parentCommentId,
    });
    const refreshed = await fetchCommentsForArticle(articleId);
    setDetailComments(refreshed);
  };

  const handleDeleteComment = async (articleId: string, commentId: string) => {
    if (!currentUser) return;
    await deleteArticleComment(commentId);
    const refreshed = await fetchCommentsForArticle(articleId);
    setDetailComments(refreshed);
  };

  // ---------------------------------------------------------------------------
  // Reporter Draft & Media Handlers (Confirm only after Firebase responds)
  // ---------------------------------------------------------------------------

  const updateDraft = useCallback(
    (key: string, updater: (prev: EditorDraftState) => EditorDraftState) => {
      setDrafts((prev) => {
        const base = prev[key] || createEmptyDraft(key === 'new' ? null : key);
        return { ...prev, [key]: updater(base) };
      });
    },
    []
  );

  const handleOpenCreateNew = () => {
    setActiveDraftKey('new');
    setDrafts((prev) => ({
      ...prev,
      new: prev.new || createEmptyDraft(null),
    }));
    setActiveTabId('write');
    setActivePage('P04');
  };

  const handleOpenEditArticle = async (article: Article) => {

    let latest = article;
    let assets: MediaAsset[] = [];
    try {
      const [fresh, loadedAssets] = await Promise.all([
        fetchArticleForCms(article.id),
        currentUser ? fetchMediaAssetsForArticle(article.id, currentUser) : Promise.resolve([]),
      ]);
      if (fresh) latest = fresh;
      assets = loadedAssets;
    } catch {
      // Use existing article snapshot if fetching fails.
    }
    const key = latest.id;
    setDrafts((prev) => {
      const existing = prev[key];
      if (existing && existing.dirty) {
        return {
          ...prev,
          [key]: {
            ...existing,
            mediaAssets: existing.mediaAssets.length > 0 ? existing.mediaAssets : assets,
          },
        };
      }
      return { ...prev, [key]: articleToDraft(latest, assets) };
    });
    setActiveDraftKey(key);
    setActiveTabId('write');
    setActivePage('P09');
  };

  const resolveDraftCategorySlug = useCallback(
    (candidate: CategorySlug): CategorySlug => {
      if (categories.some((c) => c.slug === candidate)) return candidate;
      return categories[0]?.slug || candidate || 'common';
    },
    [categories]
  );

  const prepareBodyAndAssetsForSave = async (
    key: string,
    d: EditorDraftState
  ): Promise<{ cleanBody: string; allAssets: MediaAsset[]; targetArticleId: string }> => {
    const targetArticleId = d.articleId || d.draftArticleId || makeId('art');
    if (!currentUser) {
      return { cleanBody: d.body, allAssets: d.mediaAssets, targetArticleId };
    }
    const { dehydratedHtml, newAssets } = await extractInlineDataImagesFromHtml(
      d.body,
      d.mediaAssets,
      async (img) =>
        saveMediaAssetRecord({
          articleId: targetArticleId,
          uploaderId: currentUser.id,
          mimeType: img.mimeType,
          byteSize: img.byteSize,
          width: img.width,
          height: img.height,
          dataUrl: img.dataUrl,
          caption: '',
          credit: '',
          altText: img.altText,
        })
    );
    const allAssets = newAssets.length > 0 ? [...d.mediaAssets, ...newAssets] : d.mediaAssets;
    if (newAssets.length > 0 || d.draftArticleId !== targetArticleId) {
      updateDraft(key, (prev) => ({
        ...prev,
        draftArticleId: targetArticleId,
        body: dehydratedHtml,
        mediaAssets: allAssets,
      }));
    }
    return { cleanBody: dehydratedHtml, allAssets, targetArticleId };
  };

  const handleSaveDraft = async (key: string): Promise<Article | null> => {
    if (!currentUser) {
      return null;
    }
    const d = drafts[key];
    if (!d) {
      return null;
    }

    const resolvedCategory = resolveDraftCategorySlug(d.category_id);

    updateDraft(key, (prev) => ({
      ...prev,
      save_status: 'saving',
      save_error: null,
    }));

    try {
      const { cleanBody, allAssets, targetArticleId } = await prepareBodyAndAssetsForSave(key, d);
      const saved = await saveReporterDraft({
        articleId: d.articleId,
        draftArticleId: targetArticleId,
        author: currentUser,
        category_id: resolvedCategory,
        headline: d.headline,
        subtitle: d.subtitle,
        body: cleanBody,
        knownMediaAssets: allAssets,
        keywords: d.keywords,
        featured_image_url: d.featured_image_url,
        featured_image_caption: d.featured_image_caption,
        featured_image_credit: d.featured_image_credit,
        featured_image_alt: d.featured_image_alt,
        expectedRowVersion: d.articleId ? d.base_row_version : undefined,
      });


      const savedDraft: EditorDraftState = {
        ...articleToDraft(saved, allAssets),
        selectedMediaId: d.selectedMediaId,
        drawerOpen: d.drawerOpen,
        drawerTab: d.drawerTab,
        featured_media_id: d.featured_media_id,
        save_status: 'saved',
        dirty: false,
      };
      setDrafts((prev) => {
        const next = { ...prev, [saved.id]: savedDraft };
        if (key === 'new') {
          next.new = createEmptyDraft(null);
        }
        return next;
      });
      if (key === 'new') {
        setActiveDraftKey(saved.id);
        setActivePage('P09');
      }

      applySavedArticle(saved, currentUser);
      if (saved.status === 'published') {
        if (activeArticleDetail?.id === saved.id) setActiveArticleDetail(saved);
        await refreshPublishedList(currentUser);
      }
      return saved;
    } catch (err) {
      const msg = formatUserFacingError(err, 'Save failed.');
      updateDraft(key, (prev) => ({
        ...prev,
        save_status: 'error',
        save_error: msg,
        dirty: true,
      }));
      return null;
    }
  };

  const handleSubmitForReview = async (key: string): Promise<Article | null> => {
    if (!currentUser) {
      return null;
    }
    const d = drafts[key];
    if (!d) {
      return null;
    }

    const resolvedCategory = resolveDraftCategorySlug(d.category_id);

    updateDraft(key, (prev) => ({
      ...prev,
      save_status: 'saving',
      save_error: null,
    }));

    try {
      const { cleanBody, allAssets, targetArticleId } = await prepareBodyAndAssetsForSave(key, d);
      const submitted = await submitReporterArticle(
        {
          articleId: d.articleId,
          draftArticleId: targetArticleId,
          author: currentUser,
          category_id: resolvedCategory,
          headline: d.headline,
          subtitle: d.subtitle,
          body: cleanBody,
          knownMediaAssets: allAssets,
          keywords: d.keywords,
          featured_image_url: d.featured_image_url,
          featured_image_caption: d.featured_image_caption,
          featured_image_credit: d.featured_image_credit,
          featured_image_alt: d.featured_image_alt,
          expectedRowVersion: d.articleId ? d.base_row_version : undefined,
        },
        makeRequestKey('sub')
      );


      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        next.new = createEmptyDraft(null);
        return next;
      });
      setActiveDraftKey('new');
      applySavedArticle(submitted, currentUser);
      setActiveTabId(currentUser.role === 'admin' ? 'approval' : 'my_articles');
      setActivePage(currentUser.role === 'admin' ? 'P05' : 'P11');
      return submitted;
    } catch (err) {
      const msg = formatUserFacingError(err, 'Submit failed.');
      updateDraft(key, (prev) => ({
        ...prev,
        save_status: 'error',
        save_error: msg,
        dirty: true,
      }));
      return null;
    }
  };

  const handleUploadMediaFiles = async (
    key: string,
    files: FileList | File[]
  ): Promise<MediaAsset[]> => {
    if (!currentUser) return [];
    const targetDraft = drafts[key];
    const targetArticleId = targetDraft?.articleId || targetDraft?.draftArticleId || makeId('art');
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return [];

    updateDraft(key, (prev) => ({
      ...prev,
      draftArticleId: targetArticleId,
      upload_state: 'uploading',
      upload_progress: 5,
      upload_error: null,
    }));

    const uploaded: MediaAsset[] = [];
    try {
      for (let i = 0; i < fileArr.length; i++) {
        const file = fileArr[i];
        const processed = await compressAndStripExifImage(file, (pct) => {
          const overall = Math.round(((i + pct / 100) / fileArr.length) * 100);
          updateDraft(key, (prev) => ({ ...prev, upload_progress: overall }));
        });

        const record = await saveMediaAssetRecord({
          articleId: targetArticleId,
          uploaderId: currentUser.id,
          mimeType:
            processed.mimeType === 'image/png'
              ? 'image/png'
              : processed.mimeType === 'image/webp'
              ? 'image/webp'
              : 'image/jpeg',
          byteSize: processed.byteSize,
          width: processed.width,
          height: processed.height,
          dataUrl: processed.dataUrl,
          caption: '',
          credit: '',
          altText: file.name.replace(/\.[^.]+$/, ''),
        });

        uploaded.push(record);

        // Preserve an existing cover; select the first successful photo only when none exists.
        updateDraft(key, (prev) => ({
          ...prev,
          mediaAssets: [...prev.mediaAssets, record],
          ...(!prev.featured_image_url ? {
            selectedMediaId: record.id, featured_media_id: record.id,
            featured_image_url: record.data_url || '', featured_image_caption: record.caption || '',
            featured_image_credit: record.credit || '', featured_image_alt: record.alt_text || '', dirty:true,
          } : {}),
        }));
      }

      updateDraft(key, (prev) => ({
        ...prev,
        upload_state: 'ready',
        upload_progress: 100,
        upload_error: null,
      }));
      return uploaded;
    } catch (err) {
      updateDraft(key, (prev) => ({
        ...prev,
        upload_state: 'failed',
        upload_progress: 0,
        upload_error: formatUserFacingError(err, 'Image upload failed.'),
      }));
      if (uploaded.length) return uploaded; // retain and insert successful files in their original order
      throw err;
    }
  };

  const handleAddYouTubeVideo = async (key: string, url: string) => {
    if (!currentUser) return;
    const targetDraft = drafts[key];
    const targetArticleId = targetDraft?.articleId || targetDraft?.draftArticleId || makeId('art');
    const record = await saveYouTubeMediaAssetRecord({
      articleId: targetArticleId,
      uploaderId: currentUser.id,
      rawUrl: url,
    });
    updateDraft(key, (prev) => ({
      ...prev,
      draftArticleId: targetArticleId,
      mediaAssets: [...prev.mediaAssets, record],
      selectedMediaId: record.id,
    }));
  };

  const handleDeleteMediaAsset = async (key: string, asset: MediaAsset) => {
    await removeMediaAssetRecord(asset.id);
    updateDraft(key, (prev) => {
      const isCover =
        prev.featured_media_id === asset.id ||
        (asset.data_url && prev.featured_image_url === asset.data_url);
      return {
        ...prev,
        mediaAssets: prev.mediaAssets.filter((a) => a.id !== asset.id),
        selectedMediaId: prev.selectedMediaId === asset.id ? null : prev.selectedMediaId,
        ...(isCover
          ? {
              featured_image_url: '',
              featured_media_id: null,
              featured_image_caption: '',
              featured_image_credit: '',
              featured_image_alt: '',
              dirty: true,
            }
          : {}),
      };
    });
  };

  const handleOpenDraftPreview = (key: string) => {
    const d = drafts[key];
    if (!d || !currentUser) return;
    const previewSnapshot: Article = {
      id: d.articleId || d.draftArticleId || 'preview_draft',
      author_id: currentUser.id,
      category_id: d.category_id,
      slug: 'preview',
      headline: d.headline || '(Untitled Draft)',
      subtitle: d.subtitle || null,
      body: d.body,
      author_name_snapshot: currentUser.display_name,
      status: d.status,
      priority: 'normal',
      headline_promoted_at: null,
      content_version: d.base_content_version,
      row_version: d.base_row_version,
      revision_note: d.revision_note || null,
      featured_image_url: d.featured_image_url || null,
      featured_image_caption: d.featured_image_caption || null,
      featured_image_credit: d.featured_image_credit || null,
      featured_image_alt: d.featured_image_alt || null,
      keywords: d.keywords,
      created_at: new Date().toISOString(),
      updated_at: d.last_saved_at || new Date().toISOString(),
    };
    setReturnStack({ page: activePage, tab: activeTabId });
    setReviewMediaAssets(d.mediaAssets);
    setActiveReviewArticle(previewSnapshot);
    setActivePage('P10');
  };

  // ---------------------------------------------------------------------------
  // Admin Operations Handlers
  // ---------------------------------------------------------------------------

  const handleOpenAdminReview = async (article: Article) => {
    let latest = article;
    let assets: MediaAsset[] = [];
    try {
      const [fresh, loadedAssets] = await Promise.all([
        fetchArticleForCms(article.id),
        currentUser ? fetchMediaAssetsForArticle(article.id, currentUser) : Promise.resolve([]),
      ]);
      if (fresh) latest = fresh;
      assets = loadedAssets;
    } catch {
      // Use existing snapshot
    }
    setReturnStack({ page: activePage, tab: activeTabId });
    setReviewMediaAssets(assets);
    setActiveReviewArticle(latest);
    setActivePage('P10');
  };

  const handleMarkReviewed = async (article: Article) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    await recordAdminReviewOpened(article, currentUser);
    setReviewedVersions((prev) => ({
      ...prev,
      [article.id]: article.content_version,
    }));
  };

  const handleAdminPriority = async (article: Article, priority: ArticlePriority) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const updated = await adminSetArticlePriority(
      article.id,
      priority,
      article.row_version,
      currentUser
    );
    if (activeReviewArticle?.id === updated.id) {
      setActiveReviewArticle(updated);
    }
    applySavedArticle(updated, currentUser);
    if (article.status === 'published' || updated.status === 'published') await refreshPublishedList(currentUser);
  };

  const handleAdminApprove = async (
    article: Article,
    priority: ArticlePriority
  ): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    const reviewedVer = reviewedVersions[article.id] || article.content_version;
    const updated = await adminApproveAndPublish(
      article.id,
      priority,
      article.row_version,
      reviewedVer,
      currentUser,
      makeRequestKey('pub')
    );
    if (activeReviewArticle?.id === updated.id) {
      setActiveReviewArticle(updated);
    }
    applySavedArticle(updated, currentUser);
    if (article.status === 'published' || updated.status === 'published') await refreshPublishedList(currentUser);
    return true;
  };

  const handleAdminBulkApprove = async (list: Article[]) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { publishedCount: 0, failedItems: list.map(a => ({id:a.id,headline:a.headline,reason:'Active admin required'})) };
    }
    const res = await adminBulkApprove(list, reviewedVersions, currentUser);
    await Promise.all([refreshPublishedList(currentUser), refreshCmsData(currentUser, 'articles')]);
    return res;
  };

  const handleAdminRequestRevision = async (
    article: Article,
    reason: string
  ): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    const updated = await adminRequestRevision(
      article.id,
      reason,
      article.row_version,
      currentUser
    );
    if (activeReviewArticle?.id === updated.id) {
      setActiveReviewArticle(updated);
    }
    applySavedArticle(updated, currentUser);
    return true;
  };

  const handleAdminUnpublish = async (article: Article): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    const updated = await adminUnpublishArticle(
      article.id,
      article.row_version,
      currentUser
    );
    if (activeReviewArticle?.id === updated.id) {
      setActiveReviewArticle(updated);
    }
    applySavedArticle(updated, currentUser);
    if (article.status === 'published' || updated.status === 'published') await refreshPublishedList(currentUser);
    return true;
  };

  const handleAdminRepublish = async (
    article: Article,
    priority: ArticlePriority
  ): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    const updated = await adminApproveAndPublish(
      article.id,
      priority,
      article.row_version,
      article.content_version,
      currentUser,
      makeRequestKey('repub')
    );
    if (activeReviewArticle?.id === updated.id) {
      setActiveReviewArticle(updated);
    }
    applySavedArticle(updated, currentUser);
    if (article.status === 'published' || updated.status === 'published') await refreshPublishedList(currentUser);
    return true;
  };

  const handleAdminMoveToTrash = async (article: Article): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    const updated = await adminMoveArticleToTrash(article.id, article.row_version, currentUser);
    if (activeReviewArticle?.id === article.id) {
      setActiveReviewArticle(null);
    }
    if (activeArticleDetail?.id === article.id) {
      setActiveArticleDetail(null);
    }
    applySavedArticle(updated, currentUser);
    if (article.status === 'published') await refreshPublishedList(currentUser);
    return true;
  };

  const handleAdminRestoreFromTrash = async (article: Article): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    const updated = await adminRestoreArticleFromTrash(article.id, article.row_version, currentUser);
    applySavedArticle(updated, currentUser);
    return true;
  };

  const handleAdminPermanentDelete = async (article: Article): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    await adminPermanentlyDeleteArticle(article.id, currentUser);
    if (auth.currentUser?.uid === currentUser.id) {
      cmsArticleRequest.current++;
      setAdminArticles(prev => prev.filter(a => a.id !== article.id));
      setMyArticles(prev => prev.filter(a => a.id !== article.id));
      setReviewedVersions(prev => { const next = { ...prev }; delete next[article.id]; return next; });
      await refreshPublishedList(currentUser);
    }
    return true;
  };

  const handleAdminUpdateUser = async (
    userId: string,
    role: UserRole,
    isActive: boolean
  ) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const updated = await adminUpdateUserRoleAndActive(userId, role, isActive, currentUser);
    if (userId === currentUser.id && (updated.role !== 'admin' || !updated.is_active)) {
      cmsArticleRequest.current++;
      cmsLoaded.current.clear();
      cmsStarted.current.clear();
      adminFeedChecked.current = null;
      cmsPeopleRequest.current++;
      analyticsRequest.current++;
      clearAdminAnalyticsCache();
      setAnalytics(null);
      setAnalyticsError(false);
      setAnalyticsLoading(false);
      setAdminArticles([]);
      setReviewedVersions({});
      setAllUsers([]);
      setUserInvites([]);
      setCurrentUser(updated);
      if (!updated.is_active) { await handleSignOut(); return; }
      setActiveTabId(updated.role === 'reporter' ? 'my_articles' : 'account');
      setActivePage(updated.role === 'reporter' ? 'P11' : 'P07');
      if (updated.role === 'reporter') await refreshCmsData(updated, 'articles');
      else setMyArticles([]);
      return;
    }
    await refreshCmsData(currentUser, 'people');
  };

  const handleAdminCreateInvite = async (
    email: string,
    displayName: string,
    role: 'reporter' | 'admin'
  ) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    await adminCreateUserInvite(email, displayName, role, currentUser);
    await refreshCmsData(currentUser, 'people');
  };

  const handleAdminDeleteInvite = async (email: string) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    await adminDeleteUserInvite(email);
    await refreshCmsData(currentUser, 'people');
  };

  const handleAdminSaveCategories = async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const updated = await adminSaveCategoryOrder(
      taskState.categoryDraftOrders,
      categories,
      currentUser
    );
    setCategories(updated);
    await refreshPublishedList(currentUser);
  };

  const handleAdminCreateCategory = async (name: string) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const updated = await adminCreateCategory(name, categories, currentUser);
    setCategories(updated);
    await refreshPublishedList(currentUser);
  };

  const handleAdminDeleteCategory = async (categoryId: string) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const updated = await adminDeleteCategory(categoryId, categories, currentUser);
    setCategories(updated);
    await refreshPublishedList(currentUser);
  };

  // ---------------------------------------------------------------------------
  // Determine Shell & Render Active View
  // ---------------------------------------------------------------------------

  const isCmsPage = ['P04', 'P05', 'P06', 'P09', 'P10', 'P11', 'P12', 'P13'].includes(
    activePage
  );

  // Enforce role access on CMS screens
  const canAccessCms =
    currentUser && (currentUser.role === 'reporter' || currentUser.role === 'admin');
  const isAdminOnlyPage = ['P05', 'P06', 'P12', 'P13'].includes(activePage);
  const accessBlocked =
    isCmsPage &&
    (!canAccessCms || (isAdminOnlyPage && currentUser?.role !== 'admin'));

  const cmsTitle = useMemo(() => {
    switch (activePage) {
      case 'P04':
        return 'Create Article';
      case 'P05':
        return 'Article Approval';
      case 'P06':
        return 'Admin Dashboard';
      case 'P09':
        return 'Edit Article';
      case 'P10':
        return currentUser?.role === 'admin' ? 'Editorial Review' : 'Article Preview';
      case 'P11':
        return 'My Articles';
      case 'P12':
        return 'User Management';
      case 'P13':
        return 'Category Management';
      default:
        return 'Editorial Desk';
    }
  }, [activePage, currentUser?.role]);

  const navigateCmsPage = (page: PageId) => {
    setReturnStack(null);
    if (page === 'P04') {
      handleOpenCreateNew();
      return;
    }
    if (page === 'P06') setActiveTabId('dashboard');
    else if (page === 'P05') setActiveTabId('approval');
    else if (page === 'P11') setActiveTabId('my_articles');
    else if (page === 'P12') {
      setTaskState((prev) => ({ ...prev, manageSection: 'users' }));
      setActiveTabId('users');
    } else if (page === 'P13') {
      setTaskState((prev) => ({ ...prev, manageSection: 'categories' }));
      setActiveTabId('users');
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  if (!authReady && isCmsPage) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6 text-sm font-semibold text-gray-600">
        Verifying Rwanda in session...
      </div>
    );
  }

  return (
    <ErrorBoundary onResetHome={() => selectTab('home')}>
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="min-h-screen"
      >
        {accessBlocked || activePage === 'P07' ? (
          <PublicShell
            categories={categories}
            activePage="P07"
            currentUser={currentUser}
            analyticsConsent={analyticsConsent}
            onToggleConsent={(granted) => {
              setAnalyticsConsent(granted);
              setAnalyticsConsentState(granted);
            }}
            onNavigateHome={() => selectTab('home')}
            onNavigateCategory={openCategoryPage}
            onNavigateSearch={() => selectTab('search')}
            onNavigateSignIn={() => selectTab('account')}
            onNavigateCms={() =>
              navigateCmsPage(currentUser?.role === 'admin' ? 'P06' : 'P11')
            }
          >
            <SignInView
              currentUser={currentUser}
              authLoading={authLoading}
              authError={
                accessBlocked
                  ? 'You must be signed in with Reporter or Administrator permissions to access this workspace.'
                  : authError
              }
              onSignInGoogle={handleSignInGoogle}
              onRefreshRole={handleRefreshRole}
              onUpdateDisplayName={handleUpdateDisplayName}
              onUpdatePhoto={handleUpdatePhoto}
              onSignOut={handleSignOut}
              onBackHome={() => selectTab('home')}
              onOpenCms={() =>
                navigateCmsPage(currentUser?.role === 'admin' ? 'P06' : 'P11')
              }
            />
          </PublicShell>
        ) : isCmsPage && currentUser ? (
          <CmsShell
            title={cmsTitle}
            currentUser={currentUser}
            activePage={activePage}
            onNavigatePage={navigateCmsPage}
            onNavigateAccount={() => selectTab('account')}
            onNavigatePublicHome={() => selectTab('home')}
            onSignOut={handleSignOut}
          >
            {activePage === 'P11' && (
              <MyArticlesView
                articles={myArticles}
                categories={categories}
                currentUser={currentUser}
                loading={cmsLoading}
                error={cmsError}
                activeFilter={taskState.myArticlesFilter}
                hasUnsavedNewDraft={hasUnsavedNewDraft}
                onChangeFilter={(f) =>
                  setTaskState((prev) => ({ ...prev, myArticlesFilter: f }))
                }
                onRefresh={() => void refreshCmsData(currentUser, 'articles')}
                onCreateNew={handleOpenCreateNew}
                onEditArticle={(art) => void handleOpenEditArticle(art)}
                onPreviewArticle={async (art) => {
                  setReturnStack({ page: 'P11', tab: 'my_articles' });
                  setActiveReviewArticle(art);
                  setReviewMediaAssets([]);
                  setActivePage('P10');
                  try {
                    const assets = await fetchMediaAssetsForArticle(art.id, currentUser);
                    setReviewMediaAssets(assets);
                  } catch {
                    // Non-fatal
                  }
                }}
              />
            )}

            {(activePage === 'P04' || activePage === 'P09') && (
              <ArticleEditorView
                draftKey={activeDraftKey}
                draft={
                  drafts[activeDraftKey] ||
                  createEmptyDraft(activeDraftKey === 'new' ? null : activeDraftKey)
                }
                categories={categories}
                currentUser={currentUser}
                onUpdateDraft={updateDraft}
                onSaveDraft={handleSaveDraft}
                onSubmitForReview={handleSubmitForReview}
                onUploadMediaFiles={handleUploadMediaFiles}
                onAddYouTubeVideo={handleAddYouTubeVideo}
                onDeleteMediaAsset={handleDeleteMediaAsset}
                onOpenPreview={handleOpenDraftPreview}
                onBackToMyArticles={() => navigateCmsPage('P11')}
              />
            )}

            {activePage === 'P10' && activeReviewArticle && (
              <ArticlePreviewReviewView
                article={activeReviewArticle}
                mediaAssets={reviewMediaAssets}
                categories={categories}
                authorNames={authorNames}
                authorAvatars={authorAvatars}
                currentUser={currentUser}
                isReviewedLatest={
                  reviewedVersions[activeReviewArticle.id] ===
                  activeReviewArticle.content_version
                }
                onMarkReviewed={handleMarkReviewed}
                onChangePriority={handleAdminPriority}
                onApprovePublish={handleAdminApprove}
                onRequestRevision={handleAdminRequestRevision}
                onUnpublish={handleAdminUnpublish}
                onEditInEditor={(art) => void handleOpenEditArticle(art)}
                onBack={() => {
                  if (returnStack) {
                    setActiveTabId(returnStack.tab);
                    setActivePage(returnStack.page);
                    setReturnStack(null);
                  } else {
                    navigateCmsPage(currentUser.role === 'admin' ? 'P05' : 'P11');
                  }
                }}
              />
            )}

            {activePage === 'P06' && currentUser.role === 'admin' && (
              <AdminDashboardView
                articles={adminArticles}
                users={allUsers}
                categories={categories}
                authorNames={authorNames}
                authorAvatars={authorAvatars}
                currentUser={currentUser}
                analytics={analytics}
                analyticsError={analyticsError}
                loading={cmsLoading}
                onRefresh={() => void refreshCmsData(currentUser)}
                analyticsLoading={analyticsLoading}
                onLoadAnalytics={() => void refreshAnalytics(currentUser.id)}
                feedState={feedState}
                feedError={feedError}
                onRebuildFeed={() => void refreshPublishedList(currentUser, true)}
                onJumpToApproval={(tab) => {
                  setTaskState((prev) => ({
                    ...prev,
                    approvalTab: tab,
                    approvalPage: 1,
                  }));
                  navigateCmsPage('P05');
                }}
                onReviewArticle={(art) => void handleOpenAdminReview(art)}
                onNavigatePage={navigateCmsPage}
              />
            )}

            {activePage === 'P05' && currentUser.role === 'admin' && (
              <ArticleApprovalView
                articles={adminArticles}
                categories={categories}
                authorNames={authorNames}
                authorAvatars={authorAvatars}
                currentUser={currentUser}
                reviewedVersions={reviewedVersions}
                activeTab={taskState.approvalTab}
                page={taskState.approvalPage}
                selectedIds={taskState.approvalSelectedIds}
                loading={cmsLoading}
                onChangeTab={(tab) =>
                  setTaskState((prev) => ({
                    ...prev,
                    approvalTab: tab,
                    approvalPage: 1,
                    approvalSelectedIds: [],
                  }))
                }
                onChangePage={(p) =>
                  setTaskState((prev) => ({ ...prev, approvalPage: p }))
                }
                onChangeSelectedIds={(ids) =>
                  setTaskState((prev) => ({ ...prev, approvalSelectedIds: ids }))
                }
                onRefresh={() => void refreshCmsData(currentUser, 'articles')}
                onReviewArticle={(art) => void handleOpenAdminReview(art)}
                onEditArticle={(art) => void handleOpenEditArticle(art)}
                onBulkApprove={handleAdminBulkApprove}
                feedState={feedState}
                feedError={feedError}
                onRebuildFeed={() => void refreshPublishedList(currentUser, true)}
                onQuickPriorityChange={handleAdminPriority}
                onQuickUnpublish={handleAdminUnpublish}
                onQuickRepublish={handleAdminRepublish}
                onMoveToTrash={handleAdminMoveToTrash}
                onRestoreFromTrash={handleAdminRestoreFromTrash}
                onPermanentDelete={handleAdminPermanentDelete}
              />
            )}

            {activePage === 'P12' && currentUser.role === 'admin' && (
              <UserManagementView
                users={allUsers}
                invites={userInvites}
                currentUser={currentUser}
                loading={cmsLoading}
                onRefresh={() => void refreshCmsData(currentUser, 'people')}
                onUpdateUser={handleAdminUpdateUser}
                onCreateInvite={handleAdminCreateInvite}
                onDeleteInvite={handleAdminDeleteInvite}
              />
            )}

            {activePage === 'P13' && currentUser.role === 'admin' && (
              <CategoryManagementView
                categories={categories}
                articles={adminArticles}
                draftOrders={taskState.categoryDraftOrders}
                onChangeOrder={(slug, order) =>
                  setTaskState((prev) => ({
                    ...prev,
                    categoryDraftOrders: {
                      ...prev.categoryDraftOrders,
                      [slug]: order,
                    },
                  }))
                }
                onSaveOrder={handleAdminSaveCategories}
                onCreateCategory={handleAdminCreateCategory}
                onDeleteCategory={handleAdminDeleteCategory}
              />
            )}
          </CmsShell>
        ) : (
          <PublicShell
            categories={categories}
            activePage={activePage}
            activeCategorySlug={taskState.categorySlug}
            currentUser={currentUser}
            analyticsConsent={analyticsConsent}
            onToggleConsent={(granted) => {
              setAnalyticsConsent(granted);
              setAnalyticsConsentState(granted);
            }}
            onNavigateHome={() => selectTab('home')}
            onNavigateCategory={openCategoryPage}
            onNavigateSearch={() => selectTab('search')}
            onNavigateSignIn={() => selectTab('account')}
            onNavigateCms={() =>
              navigateCmsPage(currentUser?.role === 'admin' ? 'P06' : 'P11')
            }
          >
            {activePage === 'P01' && (
              <HomeView
                articles={publishedArticles}
                categories={categories}
                authorNames={authorNames}
                authorAvatars={authorAvatars}
                currentUser={currentUser}
                loading={publicLoading}
                error={publicError}
                onRetry={() => void refreshPublicData()}
                onOpenArticle={(slug) => void openArticleDetail(slug)}
                onOpenCategory={openCategoryPage}
                onOpenSearch={() => selectTab('search')}
              />
            )}

            {activePage === 'P02' && (
              <CategoryView
                categorySlug={taskState.categorySlug}
                articles={publishedArticles}
                categories={categories}
                authorNames={authorNames}
                authorAvatars={authorAvatars}
                currentUser={currentUser}
                displayMode={taskState.categoryDisplayMode}
                visibleLimit={taskState.categoryLimit}
                onChangeDisplayMode={(mode) =>
                  setTaskState((prev) => ({ ...prev, categoryDisplayMode: mode }))
                }
                onLoadMore={() =>
                  setTaskState((prev) => ({
                    ...prev,
                    categoryLimit: prev.categoryLimit + 20,
                  }))
                }
                onOpenArticle={(slug) => void openArticleDetail(slug)}
              />
            )}

            {activePage === 'P08' && (
              <SearchResultsView
                articles={publishedArticles}
                categories={categories}
                authorNames={authorNames}
                authorAvatars={authorAvatars}
                currentUser={currentUser}
                queryText={taskState.searchQuery}
                displayMode={taskState.searchDisplayMode}
                visibleLimit={taskState.searchLimit}
                error={publicError}
                onChangeQuery={(q) =>
                  setTaskState((prev) => ({
                    ...prev,
                    searchQuery: q,
                    searchLimit: 20,
                  }))
                }
                onChangeDisplayMode={(mode) =>
                  setTaskState((prev) => ({ ...prev, searchDisplayMode: mode }))
                }
                onLoadMore={() =>
                  setTaskState((prev) => ({
                    ...prev,
                    searchLimit: prev.searchLimit + 20,
                  }))
                }
                onRetry={() => void refreshPublicData()}
                onOpenArticle={(slug) => void openArticleDetail(slug)}
              />
            )}

            {activePage === 'P03' && activeArticleDetail && (
              <ArticleDetailView
                article={activeArticleDetail}
                mediaAssets={detailMediaAssets}
                categories={categories}
                authorNames={authorNames}
                authorAvatars={authorAvatars}
                comments={detailComments}
                commentsLoading={commentsLoading}
                commentsError={commentsError}
                currentUser={currentUser}
                onOpenCategory={openCategoryPage}
                onNavigateSignIn={() => selectTab('account')}
                onAddComment={handleAddComment}
                onDeleteComment={handleDeleteComment}
                onRetryComments={(id) => void loadDetailExtras(id)}
                onBack={() => {
                  window.location.hash = '';
                  if (returnStack) {
                    setActiveTabId(returnStack.tab);
                    setActivePage(returnStack.page);
                    setReturnStack(null);
                  } else {
                    selectTab('home');
                  }
                }}
              />
            )}

            {activePage === 'P20' && (
              <NotFoundView onReturnHome={() => selectTab('home')} />
            )}
          </PublicShell>
        )}

        {/* Persistent Footer Tab Bar (Connected Navigation + Draft Indicator) */}
        <FooterTabBar
          tabs={footerTabs}
          activeTabId={activeTabId}
          signedIn={Boolean(currentUser)}
          onSelectTab={selectTab}
        />
      </div>
    </ErrorBoundary>
  );
}
