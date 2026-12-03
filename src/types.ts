export type UserRole = 'reader' | 'reporter' | 'admin';

export type CategorySlug = string;

export type ArticleStatus =
  | 'draft'
  | 'pending_review'
  | 'revision_required'
  | 'unpublished'
  | 'published';

export type ArticlePriority = 'normal' | 'important' | 'headline';

export type DisplayMode = 'list' | 'image' | 'grid';

export type MediaAlignment = 'left' | 'center' | 'right';

export type PageId =
  | 'P01' // Home /
  | 'P02' // Category /category/:slug
  | 'P03' // Article Detail /article/:slug
  | 'P04' // Create Article /admin/articles/new
  | 'P05' // Article Approval /admin/articles
  | 'P06' // Admin Dashboard /admin/dashboard
  | 'P07' // Sign In /admin/login
  | 'P08' // Search Results /search
  | 'P09' // Edit Article /admin/articles/:id/edit
  | 'P10' // Article Preview / Review /admin/articles/:id/preview
  | 'P11' // My Articles /admin/my-articles
  | 'P12' // User Management /admin/users
  | 'P13' // Category Management /admin/categories
  | 'P20'; // Page Not Found 404

export interface UserProfile {
  id: string;
  auth_subject: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
  photo_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserInvite {
  email: string;
  display_name: string;
  role: 'reporter' | 'admin';
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: CategorySlug;
  name: string;
  slug: CategorySlug;
  sort_order: number;
  updated_at: string;
}

export interface Article {
  id: string;
  author_id: string;
  category_id: CategorySlug;
  slug: string;
  headline: string;
  subtitle?: string | null;
  body: string;
  // Public feed summaries carry searchable text; fetch source document for detail.
  feed_summary?: boolean;
  search_text?: string;
  author_name_snapshot: string;
  status: ArticleStatus;
  priority: ArticlePriority;
  headline_promoted_at?: string | null;
  content_version: number;
  row_version: number;
  last_reviewed_version?: number | null;
  revision_note?: string | null;
  featured_image_url?: string | null;
  // Client-only preview; never persist this as a featured image.
  list_thumbnail_url?: string | null;
  featured_image_caption?: string | null;
  featured_image_credit?: string | null;
  featured_image_alt?: string | null;
  keywords: string[];
  created_at: string;
  updated_at: string;
  submitted_at?: string | null;
  published_at?: string | null;
  is_deleted?: boolean;
  deleted_at?: string | null;
  deleted_by?: string | null;
  trash_expires_at?: string | null;
}

export interface MediaAsset {
  id: string;
  article_id: string;
  uploaded_by: string;
  object_key: string;
  kind?: 'photo' | 'video';
  purpose: 'featured' | 'body';
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'video/youtube';
  byte_size: number;
  width?: number | null;
  height?: number | null;
  caption?: string | null;
  credit?: string | null;
  alt_text?: string | null;
  youtube_id?: string | null;
  youtube_url?: string | null;
  thumbnail_url?: string | null;
  upload_state: 'uploading' | 'ready' | 'failed';
  data_url?: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ArticleComment {
  id: string;
  article_id: string;
  parent_comment_id?: string | null;
  author_id: string;
  author_name_snapshot: string;
  author_role_snapshot: UserRole;
  author_photo_url?: string | null;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface ArticleReview {
  id: string;
  article_id: string;
  admin_id: string;
  content_version: number;
  event: 'viewed' | 'revision_requested' | 'published';
  note?: string | null;
  decided_priority?: ArticlePriority | null;
  created_at: string;
}

export interface AuditEvent {
  id: string;
  actor_id?: string | null;
  article_id?: string | null;
  action: string;
  target_type: string;
  target_id?: string | null;
  request_key?: string | null;
  old_status?: string | null;
  new_status?: string | null;
  old_priority?: string | null;
  new_priority?: string | null;
  content_version?: number | null;
  result: 'success' | 'failure';
  created_at: string;
}

export interface AnalyticsSummary {
  totalDailyPV: number;
  dailySeries: { date: string; label: string; views: number }[];
  articleViews: { article_id: string; title: string; views: number }[];
  visitorBreakdown: {
    newCount: number;
    returningCount: number;
    unknownCount: number;
    consentEnabled: boolean;
  };
  deviceBreakdown: {
    mobile: number;
    desktop: number;
    tablet: number;
    unknown: number;
  };
  lastUpdated: string;
}

export interface EditorDraftState {
  articleId: string | null; // null until saved in Firestore
  draftArticleId: string; // stable art_... ID used immediately to isolate article media_assets
  category_id: CategorySlug;
  headline: string;
  subtitle: string;
  body: string;
  keywords: string[];
  featured_image_url: string;
  featured_image_caption: string;
  featured_image_credit: string;
  featured_image_alt: string;
  featured_media_id?: string | null;
  mediaAssets: MediaAsset[];
  selectedMediaId: string | null;
  drawerOpen: boolean;
  drawerTab: 'photos' | 'videos';
  upload_state: 'idle' | 'uploading' | 'ready' | 'failed';
  upload_progress: number;
  upload_error?: string | null;
  dirty: boolean;
  save_status: 'idle' | 'saving' | 'saved' | 'error';
  save_error?: string | null;
  last_saved_at?: string | null;
  base_row_version: number;
  base_content_version: number;
  status: ArticleStatus;
  revision_note?: string | null;
}

export interface TabTaskState {
  homeScrollY: number;
  categorySlug: CategorySlug;
  categoryDisplayMode: DisplayMode;
  categoryLimit: number;
  categoryScrollY: number;
  searchQuery: string;
  searchDisplayMode: DisplayMode;
  searchLimit: number;
  approvalTab: 'pending_review' | 'published' | 'unpublished' | 'revision_required' | 'all' | 'trash';
  approvalPage: number;
  approvalSelectedIds: string[];
  myArticlesFilter: 'all' | ArticleStatus;
  manageSection: 'users' | 'categories';
  categoryDraftOrders: Record<string, number>;
}
