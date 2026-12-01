import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { INITIAL_CATEGORIES, resolveNewsroomAssetUrl, SAMPLE_ARTICLES } from '../data/seedData';
import {
  AnalyticsSummary,
  Article,
  ArticleComment,
  ArticlePriority,
  ArticleStatus,
  Category,
  CategorySlug,
  MediaAsset,
  UserInvite,
  UserProfile,
  UserRole,
} from '../types';
import {
  createSlug,
  dehydrateMediaUrlsForStorage,
  detectDeviceType,
  extractFirstBodyMediaRef,
  getKigaliDateKey,
  normalizeKeyword,
  parseYouTubeUrl,
  sanitizeArticleHtml,
  setDynamicCategories,
  truncateUtf8,
  utf8ByteLength,
} from '../utils/formatting';

export const BOOTSTRAP_ADMIN_EMAILS = [
  'wowhapjs@gmail.com',
  'wowhapjs2@gmail.com',
  'wowhapjs3@gmail.com',
];

export function isBootstrapAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return BOOTSTRAP_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function logArticleFlow(
  stage: string,
  details: Record<string, unknown> = {},
  level: 'info' | 'warn' | 'error' = 'info'
): void {
  const payload = {
    ts: new Date().toISOString(),
    stage,
    authUid: auth.currentUser?.uid ?? null,
    authEmail: auth.currentUser?.email ?? null,
    emailVerified: auth.currentUser?.emailVerified ?? null,
    ...details,
  };
  if (level === 'error') {
    console.error(`[RwandaIn:ArticleFlow] ${stage}`, payload);
  } else if (level === 'warn') {
    console.warn(`[RwandaIn:ArticleFlow] ${stage}`, payload);
  } else {
    console.info(`[RwandaIn:ArticleFlow] ${stage}`, payload);
  }
}

function toIsoString(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

function mapArticleDoc(id: string, data: Record<string, unknown>): Article {
  return {
    id,
    author_id: String(data.author_id || ''),
    category_id: (data.category_id as CategorySlug) || 'common',
    slug: String(data.slug || id),
    headline: String(data.headline || ''),
    subtitle: data.subtitle ? String(data.subtitle) : null,
    body: String(data.body || ''),
    author_name_snapshot: String(data.author_name_snapshot || 'Staff Reporter'),
    status: (data.status as ArticleStatus) || 'draft',
    priority: (data.priority as ArticlePriority) || 'normal',
    headline_promoted_at: toIsoString(data.headline_promoted_at),
    content_version: Number(data.content_version || 1),
    row_version: Number(data.row_version || 1),
    last_reviewed_version:
      data.last_reviewed_version !== undefined && data.last_reviewed_version !== null
        ? Number(data.last_reviewed_version)
        : null,
    revision_note: data.revision_note ? String(data.revision_note) : null,
    featured_image_url: resolveNewsroomAssetUrl(
      data.featured_image_url ? String(data.featured_image_url) : null
    ),
    featured_image_caption: data.featured_image_caption ? String(data.featured_image_caption) : null,
    featured_image_credit: data.featured_image_credit ? String(data.featured_image_credit) : null,
    featured_image_alt: data.featured_image_alt ? String(data.featured_image_alt) : null,
    keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
    created_at: toIsoString(data.created_at) || new Date().toISOString(),
    updated_at: toIsoString(data.updated_at) || new Date().toISOString(),
    submitted_at: toIsoString(data.submitted_at),
    published_at: toIsoString(data.published_at),
    is_deleted: Boolean(data.is_deleted),
    deleted_at: toIsoString(data.deleted_at),
    deleted_by: data.deleted_by ? String(data.deleted_by) : null,
    trash_expires_at: toIsoString(data.trash_expires_at),
  };
}

function mapMediaDoc(id: string, d: Record<string, unknown>): MediaAsset {
  const mime = String(d.mime_type || 'image/jpeg');
  return {
    id,
    article_id: String(d.article_id || ''),
    uploaded_by: String(d.uploaded_by || ''),
    object_key: String(d.object_key || ''),
    kind: d.kind === 'video' || mime === 'video/youtube' ? 'video' : 'photo',
    purpose: d.purpose === 'featured' ? 'featured' : 'body',
    mime_type:
      mime === 'image/png' || mime === 'image/webp' || mime === 'video/youtube'
        ? mime
        : 'image/jpeg',
    byte_size: Number(d.byte_size || 0),
    width: d.width !== undefined && d.width !== null ? Number(d.width) : null,
    height: d.height !== undefined && d.height !== null ? Number(d.height) : null,
    caption: d.caption ? String(d.caption) : null,
    credit: d.credit ? String(d.credit) : null,
    alt_text: d.alt_text ? String(d.alt_text) : null,
    youtube_id: d.youtube_id ? String(d.youtube_id) : null,
    youtube_url: d.youtube_url ? String(d.youtube_url) : null,
    thumbnail_url: d.thumbnail_url ? String(d.thumbnail_url) : null,
    upload_state: d.upload_state === 'failed' || d.upload_state === 'uploading' ? d.upload_state : 'ready',
    data_url: d.data_url ? String(d.data_url) : null,
    is_published: Boolean(d.is_published),
    created_at: toIsoString(d.created_at) || new Date().toISOString(),
    updated_at: toIsoString(d.updated_at) || new Date().toISOString(),
  };
}

function mapCommentDoc(id: string, d: Record<string, unknown>): ArticleComment {
  return {
    id,
    article_id: String(d.article_id || ''),
    parent_comment_id: d.parent_comment_id ? String(d.parent_comment_id) : null,
    author_id: String(d.author_id || ''),
    author_name_snapshot: String(d.author_name_snapshot || 'Reader'),
    author_role_snapshot: (d.author_role_snapshot as UserRole) || 'reader',
    author_photo_url: d.author_photo_url ? String(d.author_photo_url) : null,
    body: String(d.body || ''),
    created_at: toIsoString(d.created_at) || new Date().toISOString(),
    updated_at: toIsoString(d.updated_at) || new Date().toISOString(),
  };
}

function mapUserDoc(id: string, data: Record<string, unknown>): UserProfile {
  return {
    id,
    auth_subject: String(data.auth_subject || id),
    email: String(data.email || ''),
    display_name: String(data.display_name || 'User'),
    role: (data.role as UserRole) || 'reader',
    is_active: data.is_active !== false,
    photo_url: data.photo_url ? String(data.photo_url) : null,
    created_at: toIsoString(data.created_at) || new Date().toISOString(),
    updated_at: toIsoString(data.updated_at) || new Date().toISOString(),
  };
}

export function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

async function writeAuditEvent(params: {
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
}) {
  const id = makeId('aud');
  try {
    await setDoc(doc(db, 'audit_events', id), {
      id,
      actor_id: params.actor_id ?? null,
      article_id: params.article_id ?? null,
      action: params.action,
      target_type: params.target_type,
      target_id: params.target_id ?? null,
      request_key: params.request_key ?? null,
      old_status: params.old_status ?? null,
      new_status: params.new_status ?? null,
      old_priority: params.old_priority ?? null,
      new_priority: params.new_priority ?? null,
      content_version: params.content_version ?? null,
      result: params.result,
      created_at: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit event skipped:', err);
  }
}

async function setArticleMediaPublishState(articleId: string, isPublished: boolean): Promise<void> {
  try {
    const q = query(collection(db, 'media_assets'), where('article_id', '==', articleId));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.update(d.ref, {
        is_published: isPublished,
        updated_at: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    console.warn('Media asset publish flag sync skipped:', err);
  }
}

async function syncPublicAuthorProfile(
  userId: string,
  displayName: string,
  photoUrl?: string | null
): Promise<void> {
  const clean = truncateUtf8(displayName.trim(), 240) || 'User';
  const cleanPhoto = photoUrl ? photoUrl.slice(0, 60000) : null;
  try {
    await setDoc(doc(db, 'author_profiles', userId), {
      id: userId,
      display_name: clean,
      photo_url: cleanPhoto,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Public author profile sync skipped:', err);
  }
}

export async function fetchPublicAuthorDirectory(): Promise<{
  names: Record<string, string>;
  avatars: Record<string, string | null>;
}> {
  try {
    const snap = await getDocs(collection(db, 'author_profiles'));
    const names: Record<string, string> = {};
    const avatars: Record<string, string | null> = {};
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const name = String(data.display_name || '').trim();
      if (name) {
        names[d.id] = name;
      }
      if (Object.prototype.hasOwnProperty.call(data, 'photo_url')) {
        avatars[d.id] = data.photo_url ? String(data.photo_url) : null;
      }
    }
    return { names, avatars };
  } catch {
    return { names: {}, avatars: {} };
  }
}

export async function fetchPublicAuthorNames(): Promise<Record<string, string>> {
  const dir = await fetchPublicAuthorDirectory();
  return dir.names;
}

// ---------------------------------------------------------------------------
// Authentication & User Profile Sync
// ---------------------------------------------------------------------------

const inFlightUserProfiles = new Map<string, Promise<UserProfile>>();

export async function signInWithGoogleAndSync(): Promise<UserProfile> {
  const result = await signInWithPopup(auth, googleProvider);
  const fbUser = result.user;
  if (!fbUser || !fbUser.email) {
    throw new Error('Google sign-in did not return an email address.');
  }
  return ensureUserProfile(
    fbUser.uid,
    fbUser.email,
    fbUser.displayName || fbUser.email.split('@')[0],
    fbUser.photoURL
  );
}

async function ensureUserProfileInternal(
  uid: string,
  email: string,
  displayName: string,
  photoUrl?: string | null
): Promise<UserProfile> {
  const normalizedEmail = email.trim().toLowerCase();
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDocFromServer(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (snap.exists()) {
    const existing = mapUserDoc(snap.id, snap.data() as Record<string, unknown>);
    if (!existing.is_active) {
      await signOut(auth);
      throw new Error('This account has been deactivated. Contact an administrator.');
    }
    if (isBootstrapAdminEmail(normalizedEmail) && existing.role !== 'admin') {
      try {
        await updateDoc(userRef, { role: 'admin', updated_at: serverTimestamp() });
        const refreshed = await getDocFromServer(userRef);
        const mapped = mapUserDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
        void syncPublicAuthorProfile(mapped.id, mapped.display_name, mapped.photo_url);
        return mapped;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }
    void syncPublicAuthorProfile(existing.id, existing.display_name, existing.photo_url);
    return existing;
  }

  let assignedRole: UserRole = 'reader';
  if (isBootstrapAdminEmail(normalizedEmail)) {
    assignedRole = 'admin';
  } else {
    try {
      const inviteSnap = await getDocFromServer(doc(db, 'user_invites', normalizedEmail));
      if (inviteSnap.exists()) {
        const inviteData = inviteSnap.data() as Partial<UserInvite>;
        if (inviteData.role === 'reporter' || inviteData.role === 'admin') {
          assignedRole = inviteData.role;
        }
      }
    } catch {
      assignedRole = 'reader';
    }
  }

  const initialName = truncateUtf8(displayName.trim(), 240) || 'Reader';
  const safePhoto = photoUrl ? photoUrl.slice(0, 60000) : null;

  try {
    await runTransaction(db, async (tx) => {
      const txSnap = await tx.get(userRef);
      if (txSnap.exists()) {
        return;
      }
      tx.set(userRef, {
        id: uid,
        auth_subject: uid,
        email: normalizedEmail,
        display_name: initialName,
        role: assignedRole,
        is_active: true,
        photo_url: safePhoto,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    });

    const createdSnap = await getDocFromServer(userRef);
    const createdProfile = mapUserDoc(createdSnap.id, createdSnap.data() as Record<string, unknown>);
    if (!createdProfile.is_active) {
      await signOut(auth);
      throw new Error('This account has been deactivated. Contact an administrator.');
    }
    void syncPublicAuthorProfile(
      createdProfile.id,
      createdProfile.display_name,
      createdProfile.photo_url
    );
    return createdProfile;
  } catch (err) {
    // If another concurrent listener created the doc just before us, read it cleanly
    try {
      const fallbackSnap = await getDocFromServer(userRef);
      if (fallbackSnap.exists()) {
        const existing = mapUserDoc(
          fallbackSnap.id,
          fallbackSnap.data() as Record<string, unknown>
        );
        if (!existing.is_active) {
          await signOut(auth);
          throw new Error('This account has been deactivated. Contact an administrator.');
        }
        void syncPublicAuthorProfile(existing.id, existing.display_name, existing.photo_url);
        return existing;
      }
    } catch (innerErr) {
      if (innerErr instanceof Error && innerErr.message.includes('deactivated')) {
        throw innerErr;
      }
    }
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }
}

export function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  photoUrl?: string | null
): Promise<UserProfile> {
  const existingPromise = inFlightUserProfiles.get(uid);
  if (existingPromise) {
    return existingPromise;
  }
  const promise = ensureUserProfileInternal(uid, email, displayName, photoUrl).finally(() => {
    inFlightUserProfiles.delete(uid);
  });
  inFlightUserProfiles.set(uid, promise);
  return promise;
}

export async function refreshUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDocFromServer(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function updateOwnDisplayName(userId: string, newDisplayName: string): Promise<UserProfile> {
  const cleanName = truncateUtf8(newDisplayName.trim(), 240);
  if (cleanName.length < 1) {
    throw new Error('Display name cannot be empty.');
  }
  const ref = doc(db, 'users', userId);
  let updatedProfile: UserProfile;
  try {
    await updateDoc(ref, {
      display_name: cleanName,
      updated_at: serverTimestamp(),
    });
    const refreshed = await getDocFromServer(ref);
    updatedProfile = mapUserDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await syncPublicAuthorProfile(
      updatedProfile.id,
      updatedProfile.display_name,
      updatedProfile.photo_url
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }

  // Best-effort snapshot sync on authored articles (excluding editorial seed samples) & comments
  // Small chunks of 8 stay well within Firestore security-rule get() limits per batch.
  try {
    const [artSnap, cmtSnap] = await Promise.all([
      getDocs(query(collection(db, 'articles'), where('author_id', '==', userId))),
      getDocs(query(collection(db, 'comments'), where('author_id', '==', userId))),
    ]);

    const pendingOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    for (const d of artSnap.docs) {
      if (d.id.startsWith('seed_')) continue;
      const data = d.data() as Record<string, unknown>;
      if (String(data.author_name_snapshot || '') !== cleanName) {
        const nextRowVersion = Number(data.row_version || 1) + 1;
        pendingOps.push((b) =>
          b.update(d.ref, {
            author_name_snapshot: cleanName,
            row_version: nextRowVersion,
            updated_at: serverTimestamp(),
          })
        );
      }
    }
    for (const d of cmtSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      if (String(data.author_name_snapshot || '') !== cleanName) {
        pendingOps.push((b) =>
          b.update(d.ref, {
            author_name_snapshot: cleanName,
            updated_at: serverTimestamp(),
          })
        );
      }
    }

    for (let i = 0; i < pendingOps.length; i += 8) {
      const batch = writeBatch(db);
      for (const apply of pendingOps.slice(i, i + 8)) {
        apply(batch);
      }
      await batch.commit();
    }
  } catch (err) {
    console.warn('Background snapshot backfill skipped (live author_profiles still active):', err);
  }

  return updatedProfile;
}

export async function updateOwnPhotoUrl(
  userId: string,
  photoUrl: string | null
): Promise<UserProfile> {
  const cleanPhoto = photoUrl ? photoUrl.slice(0, 60000) : null;
  const ref = doc(db, 'users', userId);
  let updatedProfile: UserProfile;
  try {
    await updateDoc(ref, {
      photo_url: cleanPhoto,
      updated_at: serverTimestamp(),
    });
    const refreshed = await getDocFromServer(ref);
    updatedProfile = mapUserDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await syncPublicAuthorProfile(
      updatedProfile.id,
      updatedProfile.display_name,
      updatedProfile.photo_url
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }

  try {
    const cmtSnap = await getDocs(
      query(collection(db, 'comments'), where('author_id', '==', userId))
    );
    const pendingOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    for (const d of cmtSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const curPhoto = data.author_photo_url ? String(data.author_photo_url) : null;
      if (curPhoto !== cleanPhoto) {
        pendingOps.push((b) =>
          b.update(d.ref, {
            author_photo_url: cleanPhoto,
            updated_at: serverTimestamp(),
          })
        );
      }
    }
    for (let i = 0; i < pendingOps.length; i += 8) {
      const batch = writeBatch(db);
      for (const apply of pendingOps.slice(i, i + 8)) {
        apply(batch);
      }
      await batch.commit();
    }
  } catch (err) {
    console.warn('Background comment avatar backfill skipped (live author_profiles still active):', err);
  }

  return updatedProfile;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

// ---------------------------------------------------------------------------
// Initial Seed (Admin-only, idempotent)
// ---------------------------------------------------------------------------

let inFlightSeedPromise: Promise<boolean> | null = null;

export async function seedInitialNewsroomIfEmpty(adminUser: UserProfile): Promise<boolean> {
  if (adminUser.role !== 'admin') return false;
  if (inFlightSeedPromise) return inFlightSeedPromise;

  inFlightSeedPromise = (async () => {
    const catQuery = query(collection(db, 'categories'), limit(1));
    const catSnap = await getDocs(catQuery);

    const pubQuery = query(collection(db, 'articles'), where('status', '==', 'published'), limit(1));
    const pubSnap = await getDocs(pubQuery);

    if (!catSnap.empty && !pubSnap.empty) {
      return false;
    }

    const batch = writeBatch(db);
    if (catSnap.empty) {
      for (const cat of INITIAL_CATEGORIES) {
        const ref = doc(db, 'categories', cat.id);
        batch.set(ref, {
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
          sort_order: cat.sort_order,
          updated_at: serverTimestamp(),
        });
      }
    }

    if (pubSnap.empty && isBootstrapAdminEmail(adminUser.email)) {
      const actorUid = auth.currentUser?.uid || adminUser.id;
      for (const sample of SAMPLE_ARTICLES) {
        const ref = doc(db, 'articles', sample.id);
        batch.set(ref, {
          id: sample.id,
          author_id: actorUid,
          category_id: sample.category_id,
          slug: sample.slug,
          headline: sample.headline,
          subtitle: sample.subtitle ?? null,
          body: sanitizeArticleHtml(sample.body),
          author_name_snapshot: sample.author_name_snapshot,
          status: sample.status,
          priority: sample.priority,
          headline_promoted_at: sample.priority === 'headline' ? serverTimestamp() : null,
          content_version: sample.content_version,
          row_version: sample.row_version,
          last_reviewed_version: sample.last_reviewed_version ?? 0,
          revision_note: sample.revision_note ?? null,
          featured_image_url: sample.featured_image_url ?? null,
          featured_image_caption: sample.featured_image_caption ?? null,
          featured_image_credit: sample.featured_image_credit ?? null,
          featured_image_alt: sample.featured_image_alt ?? null,
          keywords: sample.keywords,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
          submitted_at: sample.submitted_at ? serverTimestamp() : null,
          published_at: sample.status === 'published' ? serverTimestamp() : null,
        });
      }
    }

    await batch.commit();
    return true;
  })().finally(() => {
    inFlightSeedPromise = null;
  });

  return inFlightSeedPromise;
}

// ---------------------------------------------------------------------------
// Public Queries (Published Only) & Comments
// ---------------------------------------------------------------------------

export async function fetchCategories(): Promise<Category[]> {
  try {
    const snap = await getDocs(collection(db, 'categories'));
    if (snap.empty) {
      setDynamicCategories(INITIAL_CATEGORIES);
      return [...INITIAL_CATEGORIES];
    }
    const items: Category[] = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          name: String(data.name || d.id),
          slug: String(data.slug || d.id),
          sort_order: Number(data.sort_order || 1),
          updated_at: toIsoString(data.updated_at) || new Date().toISOString(),
        };
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    setDynamicCategories(items);
    return items;
  } catch {
    setDynamicCategories(INITIAL_CATEGORIES);
    return [...INITIAL_CATEGORIES];
  }
}

export async function fetchPublishedArticles(): Promise<{ articles: Article[]; fromSeedFallback: boolean }> {
  try {
    const q = query(
      collection(db, 'articles'),
      where('status', '==', 'published'),
      limit(120)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return {
        articles: SAMPLE_ARTICLES.filter((a) => a.status === 'published' && !a.is_deleted),
        fromSeedFallback: true,
      };
    }
    const list = snap.docs
      .map((d) => mapArticleDoc(d.id, d.data() as Record<string, unknown>))
      .filter((a) => !a.is_deleted)
      .sort((a, b) => {
        const ta = new Date(a.published_at || a.updated_at).getTime();
        const tb = new Date(b.published_at || b.updated_at).getTime();
        return tb - ta;
      });

    // Hydrate cover thumbnail fallback from published media_assets if featured_image_url is empty or rwmedia://
    const needsMediaIds: string[] = [];
    for (const art of list) {
      if (!art.featured_image_url || art.featured_image_url.startsWith('rwmedia://')) {
        const ref = extractFirstBodyMediaRef(art.body);
        if (ref?.src && !ref.src.startsWith('rwmedia://')) {
          art.featured_image_url = resolveNewsroomAssetUrl(ref.src);
        } else {
          needsMediaIds.push(art.id);
        }
      }
    }

    if (needsMediaIds.length > 0) {
      const assetsByArticle = new Map<string, MediaAsset[]>();
      for (let i = 0; i < needsMediaIds.length; i += 10) {
        const chunk = needsMediaIds.slice(i, i + 10);
        try {
          const mediaSnap = await getDocs(
            query(
              collection(db, 'media_assets'),
              where('is_published', '==', true),
              where('article_id', 'in', chunk)
            )
          );
          for (const md of mediaSnap.docs) {
            const mapped = mapMediaDoc(md.id, md.data() as Record<string, unknown>);
            const arr = assetsByArticle.get(mapped.article_id) || [];
            arr.push(mapped);
            assetsByArticle.set(mapped.article_id, arr);
          }
        } catch {
          // Non-fatal fallback
        }
      }

      for (const art of list) {
        if (art.featured_image_url && !art.featured_image_url.startsWith('rwmedia://')) continue;
        const assets = (assetsByArticle.get(art.id) || []).filter(
          (a) => a.kind !== 'video' && a.mime_type !== 'video/youtube' && Boolean(a.data_url)
        );
        if (assets.length === 0) continue;
        const explicitId = art.featured_image_url?.startsWith('rwmedia://')
          ? art.featured_image_url.slice('rwmedia://'.length)
          : extractFirstBodyMediaRef(art.body)?.mediaId;
        const matched = (explicitId && assets.find((a) => a.id === explicitId)) || assets[0];
        if (matched?.data_url) {
          art.featured_image_url = matched.data_url;
          if (!art.featured_image_alt && matched.alt_text) {
            art.featured_image_alt = matched.alt_text;
          }
        }
      }
    }

    return { articles: list, fromSeedFallback: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'articles?status=published');
  }
}

export async function fetchPublishedArticleBySlug(slug: string): Promise<Article | null> {
  try {
    const q = query(
      collection(db, 'articles'),
      where('status', '==', 'published'),
      where('slug', '==', slug),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      const mapped = mapArticleDoc(d.id, d.data() as Record<string, unknown>);
      if (mapped.is_deleted) return null;
      return mapped;
    }
    const fallback = SAMPLE_ARTICLES.find((a) => a.status === 'published' && !a.is_deleted && a.slug === slug);
    return fallback || null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `articles/slug/${slug}`);
  }
}

export async function fetchCommentsForArticle(articleId: string): Promise<ArticleComment[]> {
  try {
    const q = query(
      collection(db, 'comments'),
      where('article_id', '==', articleId)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCommentDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `comments?article_id=${articleId}`);
  }
}

export async function createArticleComment(params: {
  articleId: string;
  user: UserProfile;
  body: string;
  parentCommentId?: string | null;
}): Promise<ArticleComment> {
  const cleanBody = truncateUtf8(params.body.trim(), 2800);
  if (!cleanBody) {
    throw new Error('Comment text cannot be empty.');
  }
  const actorUid = auth.currentUser?.uid || params.user.id;
  const commentId = makeId('cmt');
  const ref = doc(db, 'comments', commentId);
  try {
    await setDoc(ref, {
      id: commentId,
      article_id: params.articleId,
      parent_comment_id: params.parentCommentId || null,
      author_id: actorUid,
      author_name_snapshot: truncateUtf8(params.user.display_name.trim(), 240) || 'Reader',
      author_role_snapshot: params.user.role,
      author_photo_url: params.user.photo_url ? params.user.photo_url.slice(0, 60000) : null,
      body: cleanBody,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    const snap = await getDocFromServer(ref);
    return mapCommentDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `comments/${commentId}`);
  }
}

export async function deleteArticleComment(commentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'comments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `comments/${commentId}`);
  }
}

// ---------------------------------------------------------------------------
// Reporter & Writer Operations (Reporters & Admins authoring articles)
// ---------------------------------------------------------------------------

export async function fetchMyArticles(userId: string): Promise<Article[]> {
  try {
    const q = query(collection(db, 'articles'), where('author_id', '==', userId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapArticleDoc(d.id, d.data() as Record<string, unknown>))
      .filter((a) => !a.is_deleted)
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `articles?author_id=${userId}`);
  }
}

export async function fetchArticleForCms(articleId: string): Promise<Article | null> {
  try {
    const snap = await getDocFromServer(doc(db, 'articles', articleId));
    if (!snap.exists()) return null;
    return mapArticleDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `articles/${articleId}`);
  }
}

export const MAX_ARTICLE_BODY_STORAGE_LENGTH = 250000;

export interface SaveArticleInput {
  articleId: string | null;
  draftArticleId: string;
  author: UserProfile;
  category_id: CategorySlug;
  headline: string;
  subtitle: string;
  body: string;
  knownMediaAssets?: MediaAsset[];
  keywords: string[];
  featured_image_url: string;
  featured_image_caption: string;
  featured_image_credit: string;
  featured_image_alt: string;
  expectedRowVersion?: number;
}

function isValidStoredSlug(slug: string): boolean {
  return slug.length >= 3 && slug.length <= 160 && /^[a-z0-9-]+$/.test(slug);
}

function getSafeRowAndContentVersions(rawData: Record<string, unknown>): {
  hasValidRowVer: boolean;
  rawRowVer: number;
  rawContentVer: number;
} {
  const hasValidRowVer =
    typeof rawData.row_version === 'number' &&
    Number.isInteger(rawData.row_version) &&
    rawData.row_version >= 1;
  const rawRowVer = hasValidRowVer ? Number(rawData.row_version) : 0;
  const hasValidContentVer =
    typeof rawData.content_version === 'number' &&
    Number.isInteger(rawData.content_version) &&
    rawData.content_version >= 1;
  const rawContentVer = hasValidContentVer ? Number(rawData.content_version) : 1;
  return { hasValidRowVer, rawRowVer, rawContentVer };
}

interface ArticlePayloadValidationResult {
  passed: boolean;
  failures: string[];
  checks: Record<string, unknown>;
}

function validateArticlePayloadForRules(params: {
  mode: 'draft' | 'submit';
  actorUid: string;
  author: UserProfile;
  categoryId: string;
  headline: string;
  subtitle: string | null;
  storedBody: string;
  authorNameSnapshot: string;
  featuredImageUrl: string | null;
  caption: string | null;
  credit: string | null;
  alt: string | null;
  keywords: string[];
}): ArticlePayloadValidationResult {
  const failures: string[] = [];
  const headlineChars = params.headline.length;
  const bodyChars = params.storedBody.length;
  const headlineBytes = utf8ByteLength(params.headline);
  const subtitleBytes = params.subtitle ? utf8ByteLength(params.subtitle) : 0;
  const bodyBytes = utf8ByteLength(params.storedBody);
  const authorSnapBytes = utf8ByteLength(params.authorNameSnapshot);
  const coverBytes = params.featuredImageUrl ? utf8ByteLength(params.featuredImageUrl) : 0;
  const captionBytes = params.caption ? utf8ByteLength(params.caption) : 0;
  const creditBytes = params.credit ? utf8ByteLength(params.credit) : 0;
  const altBytes = params.alt ? utf8ByteLength(params.alt) : 0;

  const fbUser = auth.currentUser;
  const authReady = Boolean(fbUser && fbUser.uid === params.actorUid);
  const emailVerified = Boolean(fbUser?.emailVerified);
  const isStaff = params.author.role === 'reporter' || params.author.role === 'admin';
  const isActive = params.author.is_active !== false;
  const isBootstrapAdmin = isBootstrapAdminEmail(fbUser?.email || params.author.email);
  const validCategory =
    typeof params.categoryId === 'string' &&
    params.categoryId.length >= 2 &&
    params.categoryId.length <= 40 &&
    /^[a-z0-9][a-z0-9-]*$/.test(params.categoryId);

  if (!fbUser) failures.push('Firebase Auth currentUser is null.');
  if (fbUser && !fbUser.emailVerified) failures.push('Firebase Auth emailVerified is false.');
  if (!isStaff) failures.push(`User role "${params.author.role}" is not reporter or admin.`);
  if (!isActive) failures.push('User account is_active is false.');
  if (!validCategory) failures.push(`Invalid category_id "${params.categoryId}".`);
  if (headlineBytes > 600) failures.push(`Headline exceeds 600 bytes (${headlineBytes}).`);
  if (params.mode === 'submit' && headlineChars < 3) {
    failures.push(`Headline must be at least 3 characters on submit (${headlineChars}).`);
  }
  if (subtitleBytes > 1200) failures.push(`Subtitle exceeds 1200 bytes (${subtitleBytes}).`);
  if (bodyBytes > MAX_ARTICLE_BODY_STORAGE_LENGTH) {
    failures.push(`Body exceeds max storage size (${bodyBytes} > ${MAX_ARTICLE_BODY_STORAGE_LENGTH}).`);
  }
  if (params.mode === 'submit' && (bodyChars < 10 || bodyBytes < 10)) {
    failures.push(`Body must be at least 10 characters on submit (${bodyChars} chars).`);
  }
  if (authorSnapBytes < 1 || authorSnapBytes > 240) {
    failures.push(`author_name_snapshot out of range (${authorSnapBytes}).`);
  }
  if (coverBytes > 400000) failures.push(`featured_image_url exceeds 400000 bytes (${coverBytes}).`);
  if (captionBytes > 720) failures.push(`featured_image_caption exceeds 720 bytes (${captionBytes}).`);
  if (creditBytes > 360) failures.push(`featured_image_credit exceeds 360 bytes (${creditBytes}).`);
  if (altBytes > 720) failures.push(`featured_image_alt exceeds 720 bytes (${altBytes}).`);
  if (params.keywords.length > 20) failures.push(`Too many keywords (${params.keywords.length}).`);
  if (params.keywords.some((k) => utf8ByteLength(k) > 120 || utf8ByteLength(k) < 1)) {
    failures.push('One or more keywords violate 1..120 byte limit.');
  }

  const checks: Record<string, unknown> = {
    mode: params.mode,
    actorUid: params.actorUid,
    authReady,
    emailVerified,
    userRole: params.author.role,
    userIsActive: isActive,
    isBootstrapAdmin,
    categoryId: params.categoryId,
    validCategory,
    headlineChars,
    headlineBytes,
    subtitleBytes,
    bodyChars,
    bodyBytes,
    authorSnapBytes,
    coverBytes,
    captionBytes,
    creditBytes,
    altBytes,
    keywordsCount: params.keywords.length,
    firstKeywordBytes: params.keywords[0] ? utf8ByteLength(params.keywords[0]) : 0,
  };

  logArticleFlow(
    `${params.mode}.preflight_validation`,
    { passed: failures.length === 0, failures, checks },
    failures.length === 0 ? 'info' : 'error'
  );

  return { passed: failures.length === 0, failures, checks };
}

export async function saveReporterDraft(input: SaveArticleInput): Promise<Article> {
  const actorUid = auth.currentUser?.uid || input.author.id;
  logArticleFlow('save_draft.start', {
    articleId: input.articleId,
    draftArticleId: input.draftArticleId,
    expectedRowVersion: input.expectedRowVersion ?? null,
    authorId: input.author.id,
    authorRole: input.author.role,
    actorUid,
    categoryId: input.category_id,
    knownMediaAssetsCount: input.knownMediaAssets?.length ?? 0,
  });

  const storedBody = dehydrateMediaUrlsForStorage(input.body, input.knownMediaAssets);
  if (utf8ByteLength(storedBody) > MAX_ARTICLE_BODY_STORAGE_LENGTH) {
    const errMsg = `Article body exceeds maximum storage size (${MAX_ARTICLE_BODY_STORAGE_LENGTH.toLocaleString()} bytes). Attach large photos through the Media Drawer instead of pasting raw text formatting.`;
    logArticleFlow('save_draft.validation_error', { reason: errMsg, bodyBytes: utf8ByteLength(storedBody) }, 'error');
    throw new Error(errMsg);
  }
  if (input.featured_image_url && utf8ByteLength(input.featured_image_url) > 400000) {
    const errMsg = 'Cover image exceeds maximum size limit (400KB). Please choose a smaller photo.';
    logArticleFlow('save_draft.validation_error', { reason: errMsg, coverBytes: utf8ByteLength(input.featured_image_url) }, 'error');
    throw new Error(errMsg);
  }

  const safeHeadline = truncateUtf8(input.headline.trim(), 580);
  const safeSubtitle = input.subtitle.trim() ? truncateUtf8(input.subtitle.trim(), 1100) : null;
  const safeCaption = input.featured_image_caption.trim()
    ? truncateUtf8(input.featured_image_caption.trim(), 680)
    : null;
  const safeCredit = input.featured_image_credit.trim()
    ? truncateUtf8(input.featured_image_credit.trim(), 340)
    : null;
  const safeAlt = input.featured_image_alt.trim()
    ? truncateUtf8(input.featured_image_alt.trim(), 680)
    : null;
  const safeAuthorSnap = truncateUtf8(input.author.display_name.trim(), 220) || 'Staff Reporter';

  const uniqueKeywords = Array.from(
    new Set(
      input.keywords
        .map((kw) => truncateUtf8(normalizeKeyword(kw), 100))
        .filter(Boolean)
    )
  ).slice(0, 20);

  const preflight = validateArticlePayloadForRules({
    mode: 'draft',
    actorUid,
    author: input.author,
    categoryId: input.category_id,
    headline: safeHeadline,
    subtitle: safeSubtitle,
    storedBody,
    authorNameSnapshot: safeAuthorSnap,
    featuredImageUrl: input.featured_image_url || null,
    caption: safeCaption,
    credit: safeCredit,
    alt: safeAlt,
    keywords: uniqueKeywords,
  });

  if (!preflight.passed) {
    throw new Error(`Validation failed before save: ${preflight.failures.join(' ')}`);
  }

  // Resolve target doc ID: if articleId is not yet recorded locally, verify whether draftArticleId
  // already exists in Firestore (e.g. from a prior partial save or restored local draft).
  let resolvedExistingId: string | null = input.articleId;
  let newId = input.draftArticleId || makeId('art');

  if (!resolvedExistingId) {
    try {
      logArticleFlow('save_draft.probe_existing', { probeDocId: newId });
      const probeSnap = await getDocFromServer(doc(db, 'articles', newId));
      if (probeSnap.exists()) {
        const probeData = probeSnap.data() as Record<string, unknown>;
        const probeArticle = mapArticleDoc(probeSnap.id, probeData);
        const canUpdateExisting =
          !probeArticle.is_deleted &&
          (probeArticle.author_id === actorUid || input.author.role === 'admin') &&
          (input.author.role === 'admin' ||
            probeArticle.status === 'draft' ||
            probeArticle.status === 'revision_required' ||
            probeArticle.status === 'unpublished');
        logArticleFlow('save_draft.probe_result', {
          probeDocId: newId,
          exists: true,
          probeAuthorId: probeArticle.author_id,
          probeStatus: probeArticle.status,
          probeIsDeleted: Boolean(probeArticle.is_deleted),
          canUpdateExisting,
        });
        if (canUpdateExisting) {
          resolvedExistingId = probeSnap.id;
        } else {
          newId = makeId('art');
        }
      } else {
        logArticleFlow('save_draft.probe_result', { probeDocId: newId, exists: false });
      }
    } catch (probeErr) {
      logArticleFlow(
        'save_draft.probe_fallback',
        {
          probeDocId: newId,
          reason: probeErr instanceof Error ? probeErr.message : String(probeErr),
        },
        'warn'
      );
      newId = makeId('art');
    }
  }

  if (!resolvedExistingId) {
    const slug = createSlug(safeHeadline || 'draft-story', newId.slice(-6));
    const articleRef = doc(db, 'articles', newId);
    const createPayload = {
      id: newId,
      author_id: actorUid,
      category_id: input.category_id,
      slug,
      headline: safeHeadline,
      subtitle: safeSubtitle,
      body: storedBody,
      author_name_snapshot: safeAuthorSnap,
      status: 'draft',
      priority: 'normal',
      headline_promoted_at: null,
      content_version: 1,
      row_version: 1,
      last_reviewed_version: 0,
      revision_note: null,
      featured_image_url: input.featured_image_url || null,
      featured_image_caption: safeCaption,
      featured_image_credit: safeCredit,
      featured_image_alt: safeAlt,
      keywords: uniqueKeywords,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      submitted_at: null,
      published_at: null,
    };

    logArticleFlow('save_draft.create_attempt', {
      path: `articles/${newId}`,
      slug,
      slugLength: slug.length,
      slugValid: isValidStoredSlug(slug),
      payloadKeys: Object.keys(createPayload),
      preflightChecks: preflight.checks,
    });

    try {
      await setDoc(articleRef, createPayload);
      const created = await getDocFromServer(articleRef);
      logArticleFlow('save_draft.create_success', {
        articleId: created.id,
        status: created.data()?.status,
        row_version: created.data()?.row_version,
        content_version: created.data()?.content_version,
      });
      await writeAuditEvent({
        actor_id: actorUid,
        article_id: newId,
        action: 'create_draft',
        target_type: 'article',
        target_id: newId,
        new_status: 'draft',
        new_priority: 'normal',
        content_version: 1,
        result: 'success',
      });
      return mapArticleDoc(created.id, created.data() as Record<string, unknown>);
    } catch (err) {
      logArticleFlow(
        'save_draft.create_failed',
        {
          path: `articles/${newId}`,
          error: err instanceof Error ? err.message : String(err),
          preflightChecks: preflight.checks,
        },
        'error'
      );
      handleFirestoreError(err, OperationType.CREATE, `articles/${newId}`, {
        failedStep: 'saveReporterDraft.create',
        ruleHint: 'Verify user is an active reporter or admin with verified Google email.',
        preflightChecks: preflight.checks,
      });
    }
  }

  const articleRef = doc(db, 'articles', resolvedExistingId);
  let wasPublished = false;
  let currentStep = 'tx.start';
  let debugTxSnapshot: Record<string, unknown> = {};
  let debugUpdateMeta: Record<string, unknown> = {};

  try {
    await runTransaction(db, async (tx) => {
      currentStep = 'tx.get';
      const snap = await tx.get(articleRef);
      if (!snap.exists()) {
        logArticleFlow('save_draft.tx_missing', { articleId: resolvedExistingId }, 'error');
        throw new Error('Article not found.');
      }

      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      const isOwner = existing.author_id === actorUid;
      const isAdminEditor = input.author.role === 'admin';
      const { hasValidRowVer, rawRowVer, rawContentVer } = getSafeRowAndContentVersions(rawData);

      debugTxSnapshot = {
        articleId: existing.id,
        serverAuthorId: existing.author_id,
        actorUid,
        isOwner,
        isAdminEditor,
        isBootstrapAdmin: isBootstrapAdminEmail(auth.currentUser?.email || input.author.email),
        serverStatus: existing.status,
        serverPriority: existing.priority,
        serverIsDeleted: Boolean(existing.is_deleted),
        serverRowVersion: rawData.row_version ?? null,
        serverContentVersion: rawData.content_version ?? null,
        expectedRowVersion: input.expectedRowVersion ?? null,
        hasValidRowVer,
        hasCreatedAt: Boolean(rawData.created_at),
        hasAuthorSnap: typeof rawData.author_name_snapshot === 'string' && rawData.author_name_snapshot.length >= 1 && rawData.author_name_snapshot.length <= 240,
        hasPublishedAt: Boolean(rawData.published_at),
        hasSubmittedAt: Boolean(rawData.submitted_at),
        serverKeys: Object.keys(rawData),
      };

      logArticleFlow('save_draft.tx_snapshot', debugTxSnapshot);

      currentStep = 'tx.ownership_status_check';
      if (!isOwner && !isAdminEditor) {
        throw new Error('Access denied.');
      }
      if (
        !isAdminEditor &&
        existing.status !== 'draft' &&
        existing.status !== 'revision_required' &&
        existing.status !== 'unpublished'
      ) {
        throw new Error('Cannot edit article while pending review or published.');
      }
      if (existing.is_deleted) {
        throw new Error('Restore article from Trash before editing.');
      }

      currentStep = 'tx.row_version_check';
      if (
        input.articleId &&
        input.expectedRowVersion &&
        hasValidRowVer &&
        rawData.row_version !== input.expectedRowVersion
      ) {
        throw new Error('CONFLICT: Article has changed. Reload.');
      }

      wasPublished = existing.status === 'published';
      const candidateSlug =
        (existing.published_at || existing.submitted_at) && isValidStoredSlug(existing.slug)
          ? existing.slug
          : createSlug(safeHeadline || existing.headline, existing.id.slice(-6));

      const updateFields = {
        category_id: input.category_id,
        slug: candidateSlug,
        headline: safeHeadline,
        subtitle: safeSubtitle,
        body: storedBody,
        featured_image_url: input.featured_image_url || null,
        featured_image_caption: safeCaption,
        featured_image_credit: safeCredit,
        featured_image_alt: safeAlt,
        keywords: uniqueKeywords,
        content_version: rawContentVer + 1,
        row_version: Math.max(1, rawRowVer + 1),
        updated_at: serverTimestamp(),
      };

      const expectedRuleBranch = isAdminEditor
        ? 'Action 3 (Admin direct edit)'
        : 'Action 1 (Owner draft/revision/unpublished edit)';

      debugUpdateMeta = {
        expectedRuleBranch,
        categoryId: input.category_id,
        candidateSlug,
        slugValid: isValidStoredSlug(candidateSlug),
        nextContentVersion: updateFields.content_version,
        nextRowVersion: updateFields.row_version,
        headlineBytes: utf8ByteLength(safeHeadline),
        bodyBytes: utf8ByteLength(storedBody),
        coverBytes: updateFields.featured_image_url
          ? utf8ByteLength(updateFields.featured_image_url)
          : 0,
        keywordsCount: uniqueKeywords.length,
        affectedKeys: Object.keys(updateFields),
      };

      logArticleFlow('save_draft.tx_update_attempt', {
        ...debugUpdateMeta,
        ...debugTxSnapshot,
      });

      currentStep = 'tx.update';
      tx.update(articleRef, updateFields);
    });

    logArticleFlow('save_draft.tx_commit_success', {
      articleId: resolvedExistingId,
      wasPublished,
      ...debugUpdateMeta,
    });

    if (wasPublished) {
      currentStep = 'sync_media_publish_state';
      await setArticleMediaPublishState(resolvedExistingId, true);
    }

    currentStep = 'getDocFromServer_after_save';
    const refreshed = await getDocFromServer(articleRef);
    const mapped = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    logArticleFlow('save_draft.complete', {
      articleId: mapped.id,
      status: mapped.status,
      row_version: mapped.row_version,
      content_version: mapped.content_version,
    });
    return mapped;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      logArticleFlow('save_draft.conflict', { currentStep, ...debugTxSnapshot }, 'warn');
      throw err;
    }
    const ruleHint =
      debugTxSnapshot.isOwner === false && debugTxSnapshot.isAdminEditor === false
        ? 'Actor UID does not match article author_id and role is not admin.'
        : !isBootstrapAdminEmail(auth.currentUser?.email) &&
            input.author.role !== 'admin' &&
            input.author.role !== 'reporter'
          ? `Role "${input.author.role}" lacks staff writer permission.`
          : `Check Firestore rules for ${String(debugUpdateMeta.expectedRuleBranch || 'article update')}.`;
    logArticleFlow(
      'save_draft.failed',
      {
        failedStep: currentStep,
        error: err instanceof Error ? err.message : String(err),
        ruleHint,
        updateMeta: debugUpdateMeta,
        txSnapshot: debugTxSnapshot,
        preflightChecks: preflight.checks,
      },
      'error'
    );
    handleFirestoreError(err, OperationType.UPDATE, `articles/${resolvedExistingId}`, {
      failedStep: `saveReporterDraft.${currentStep}`,
      ruleHint,
      updateMeta: debugUpdateMeta,
      txSnapshot: debugTxSnapshot,
      preflightChecks: preflight.checks,
    });
  }
}

export async function submitReporterArticle(
  input: SaveArticleInput,
  requestKey: string
): Promise<Article> {
  const actorUid = auth.currentUser?.uid || input.author.id;
  logArticleFlow('submit.start', {
    requestKey,
    articleId: input.articleId,
    draftArticleId: input.draftArticleId,
    expectedRowVersion: input.expectedRowVersion ?? null,
    authorId: input.author.id,
    authorRole: input.author.role,
    actorUid,
    categoryId: input.category_id,
    knownMediaAssetsCount: input.knownMediaAssets?.length ?? 0,
  });

  const storedBody = dehydrateMediaUrlsForStorage(input.body, input.knownMediaAssets);
  const safeHeadline = truncateUtf8(input.headline.trim(), 580);
  if (safeHeadline.length < 3) {
    const errMsg = 'Headline must be at least 3 characters.';
    logArticleFlow('submit.validation_error', { reason: errMsg, headlineLength: safeHeadline.length }, 'error');
    throw new Error(errMsg);
  }
  if (storedBody.length < 10 || utf8ByteLength(storedBody) < 10) {
    const errMsg = 'Article body is too short.';
    logArticleFlow('submit.validation_error', { reason: errMsg, bodyChars: storedBody.length, bodyBytes: utf8ByteLength(storedBody) }, 'error');
    throw new Error(errMsg);
  }
  if (utf8ByteLength(storedBody) > MAX_ARTICLE_BODY_STORAGE_LENGTH) {
    const errMsg = `Article body exceeds maximum storage size (${MAX_ARTICLE_BODY_STORAGE_LENGTH.toLocaleString()} bytes). Attach large photos through the Media Drawer instead of pasting raw text formatting.`;
    logArticleFlow('submit.validation_error', { reason: errMsg, bodyBytes: utf8ByteLength(storedBody) }, 'error');
    throw new Error(errMsg);
  }
  if (input.featured_image_url && utf8ByteLength(input.featured_image_url) > 400000) {
    const errMsg = 'Cover image exceeds maximum size limit (400KB). Please choose a smaller photo.';
    logArticleFlow('submit.validation_error', { reason: errMsg, coverBytes: utf8ByteLength(input.featured_image_url) }, 'error');
    throw new Error(errMsg);
  }

  const safeSubtitle = input.subtitle.trim() ? truncateUtf8(input.subtitle.trim(), 1100) : null;
  const safeCaption = input.featured_image_caption.trim()
    ? truncateUtf8(input.featured_image_caption.trim(), 680)
    : null;
  const safeCredit = input.featured_image_credit.trim()
    ? truncateUtf8(input.featured_image_credit.trim(), 340)
    : null;
  const safeAlt = input.featured_image_alt.trim()
    ? truncateUtf8(input.featured_image_alt.trim(), 680)
    : null;
  const safeAuthorSnap = truncateUtf8(input.author.display_name.trim(), 220) || 'Staff Reporter';
  const uniqueKeywords = Array.from(
    new Set(
      input.keywords
        .map((kw) => truncateUtf8(normalizeKeyword(kw), 100))
        .filter(Boolean)
    )
  ).slice(0, 20);

  const preflight = validateArticlePayloadForRules({
    mode: 'submit',
    actorUid,
    author: input.author,
    categoryId: input.category_id,
    headline: safeHeadline,
    subtitle: safeSubtitle,
    storedBody,
    authorNameSnapshot: safeAuthorSnap,
    featuredImageUrl: input.featured_image_url || null,
    caption: safeCaption,
    credit: safeCredit,
    alt: safeAlt,
    keywords: uniqueKeywords,
  });

  if (!preflight.passed) {
    throw new Error(`Validation failed before submit: ${preflight.failures.join(' ')}`);
  }

  let targetExistingId: string | null = input.articleId;
  let newId = input.draftArticleId || makeId('art');

  if (!targetExistingId) {
    try {
      logArticleFlow('submit.probe_existing', { probeDocId: newId });
      const probeSnap = await getDocFromServer(doc(db, 'articles', newId));
      if (probeSnap.exists()) {
        const probeArticle = mapArticleDoc(probeSnap.id, probeSnap.data() as Record<string, unknown>);
        const canSubmitExisting =
          !probeArticle.is_deleted &&
          (probeArticle.author_id === actorUid || input.author.role === 'admin') &&
          (probeArticle.status === 'draft' ||
            probeArticle.status === 'revision_required' ||
            probeArticle.status === 'unpublished');
        logArticleFlow('submit.probe_result', {
          probeDocId: newId,
          exists: true,
          probeAuthorId: probeArticle.author_id,
          probeStatus: probeArticle.status,
          canSubmitExisting,
        });
        if (canSubmitExisting) {
          targetExistingId = probeSnap.id;
        } else {
          newId = makeId('art');
        }
      } else {
        logArticleFlow('submit.probe_result', { probeDocId: newId, exists: false });
      }
    } catch (probeErr) {
      logArticleFlow(
        'submit.probe_fallback',
        {
          probeDocId: newId,
          reason: probeErr instanceof Error ? probeErr.message : String(probeErr),
        },
        'warn'
      );
      newId = makeId('art');
    }
  }

  // Atomic direct creation in pending_review when this article has never been saved to Firestore
  if (!targetExistingId) {
    const slug = createSlug(safeHeadline, newId.slice(-6));
    const articleRef = doc(db, 'articles', newId);
    const createPayload = {
      id: newId,
      author_id: actorUid,
      category_id: input.category_id,
      slug,
      headline: safeHeadline,
      subtitle: safeSubtitle,
      body: storedBody,
      author_name_snapshot: safeAuthorSnap,
      status: 'pending_review',
      priority: 'normal',
      headline_promoted_at: null,
      content_version: 1,
      row_version: 1,
      last_reviewed_version: 0,
      revision_note: null,
      featured_image_url: input.featured_image_url || null,
      featured_image_caption: safeCaption,
      featured_image_credit: safeCredit,
      featured_image_alt: safeAlt,
      keywords: uniqueKeywords,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      submitted_at: serverTimestamp(),
      published_at: null,
    };

    logArticleFlow('submit.create_attempt', {
      path: `articles/${newId}`,
      slug,
      slugValid: isValidStoredSlug(slug),
      payloadKeys: Object.keys(createPayload),
      preflightChecks: preflight.checks,
    });

    try {
      await setDoc(articleRef, createPayload);

      const createdSnap = await getDocFromServer(articleRef);
      const created = mapArticleDoc(createdSnap.id, createdSnap.data() as Record<string, unknown>);
      logArticleFlow('submit.create_success', {
        articleId: created.id,
        status: created.status,
        row_version: created.row_version,
        content_version: created.content_version,
      });
      await writeAuditEvent({
        actor_id: actorUid,
        article_id: created.id,
        action: 'submit_for_review',
        target_type: 'article',
        target_id: created.id,
        request_key: requestKey,
        old_status: 'new',
        new_status: 'pending_review',
        content_version: created.content_version,
        result: 'success',
      });
      return created;
    } catch (err) {
      logArticleFlow(
        'submit.create_failed',
        {
          path: `articles/${newId}`,
          error: err instanceof Error ? err.message : String(err),
          preflightChecks: preflight.checks,
        },
        'error'
      );
      handleFirestoreError(err, OperationType.CREATE, `articles/${newId}`, {
        failedStep: 'submitReporterArticle.create',
        ruleHint: 'Verify user is an active reporter or admin with verified Google email.',
        preflightChecks: preflight.checks,
      });
    }
  }

  const articleRef = doc(db, 'articles', targetExistingId);
  let oldStatus: ArticleStatus = 'draft';
  let currentStep = 'tx.start';
  let debugTxSnapshot: Record<string, unknown> = {};
  let debugUpdateMeta: Record<string, unknown> = {};

  try {
    await runTransaction(db, async (tx) => {
      currentStep = 'tx.get';
      const snap = await tx.get(articleRef);
      if (!snap.exists()) {
        logArticleFlow('submit.tx_missing', { articleId: targetExistingId }, 'error');
        throw new Error('Article not found.');
      }
      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      oldStatus = existing.status;
      const isOwner = existing.author_id === actorUid;
      const isAdminEditor = input.author.role === 'admin';
      const { hasValidRowVer, rawRowVer, rawContentVer } = getSafeRowAndContentVersions(rawData);

      debugTxSnapshot = {
        articleId: existing.id,
        serverAuthorId: existing.author_id,
        actorUid,
        isOwner,
        isAdminEditor,
        isBootstrapAdmin: isBootstrapAdminEmail(auth.currentUser?.email || input.author.email),
        serverStatus: existing.status,
        serverPriority: existing.priority,
        serverIsDeleted: Boolean(existing.is_deleted),
        serverRowVersion: rawData.row_version ?? null,
        serverContentVersion: rawData.content_version ?? null,
        expectedRowVersion: input.expectedRowVersion ?? null,
        hasValidRowVer,
        hasCreatedAt: Boolean(rawData.created_at),
        hasAuthorSnap: typeof rawData.author_name_snapshot === 'string' && rawData.author_name_snapshot.length >= 1 && rawData.author_name_snapshot.length <= 240,
        hasPublishedAt: Boolean(rawData.published_at),
        serverKeys: Object.keys(rawData),
      };

      logArticleFlow('submit.tx_snapshot', debugTxSnapshot);

      currentStep = 'tx.ownership_status_check';
      if (!isOwner && !isAdminEditor) {
        throw new Error('Access denied.');
      }
      if (existing.is_deleted) {
        throw new Error('Restore article from Trash before submitting.');
      }
      if (
        existing.status !== 'draft' &&
        existing.status !== 'revision_required' &&
        existing.status !== 'unpublished'
      ) {
        throw new Error('Only Draft, Revision Required, or Unpublished articles can be submitted.');
      }

      currentStep = 'tx.row_version_check';
      if (
        input.expectedRowVersion &&
        hasValidRowVer &&
        rawData.row_version !== input.expectedRowVersion &&
        input.articleId
      ) {
        throw new Error('CONFLICT: Article has changed. Reload.');
      }

      const nextSlug =
        existing.submitted_at && isValidStoredSlug(existing.slug)
          ? existing.slug
          : createSlug(safeHeadline, existing.id.slice(-6));

      const updateFields = {
        category_id: input.category_id,
        slug: nextSlug,
        headline: safeHeadline,
        subtitle: safeSubtitle,
        body: storedBody,
        featured_image_url: input.featured_image_url || null,
        featured_image_caption: safeCaption,
        featured_image_credit: safeCredit,
        featured_image_alt: safeAlt,
        keywords: uniqueKeywords,
        status: 'pending_review',
        priority: 'normal',
        content_version: rawContentVer + 1,
        row_version: Math.max(1, rawRowVer + 1),
        submitted_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      debugUpdateMeta = {
        expectedRuleBranch: 'Action 2 (Submit/Resubmit for Review)',
        categoryId: input.category_id,
        nextSlug,
        slugValid: isValidStoredSlug(nextSlug),
        nextContentVersion: updateFields.content_version,
        nextRowVersion: updateFields.row_version,
        headlineChars: safeHeadline.length,
        headlineBytes: utf8ByteLength(safeHeadline),
        bodyChars: storedBody.length,
        bodyBytes: utf8ByteLength(storedBody),
        coverBytes: updateFields.featured_image_url
          ? utf8ByteLength(updateFields.featured_image_url)
          : 0,
        keywordsCount: uniqueKeywords.length,
        affectedKeys: Object.keys(updateFields),
      };

      logArticleFlow('submit.tx_update_attempt', {
        ...debugUpdateMeta,
        ...debugTxSnapshot,
      });

      currentStep = 'tx.update';
      tx.update(articleRef, updateFields);
    });

    logArticleFlow('submit.tx_commit_success', {
      articleId: targetExistingId,
      oldStatus,
      ...debugUpdateMeta,
    });

    currentStep = 'getDocFromServer_after_submit';
    const refreshed = await getDocFromServer(articleRef);
    const updated = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await writeAuditEvent({
      actor_id: actorUid,
      article_id: updated.id,
      action: 'submit_for_review',
      target_type: 'article',
      target_id: updated.id,
      request_key: requestKey,
      old_status: oldStatus,
      new_status: 'pending_review',
      content_version: updated.content_version,
      result: 'success',
    });
    logArticleFlow('submit.complete', {
      articleId: updated.id,
      status: updated.status,
      row_version: updated.row_version,
      content_version: updated.content_version,
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      logArticleFlow('submit.conflict', { currentStep, ...debugTxSnapshot }, 'warn');
      throw err;
    }
    const ruleHint =
      debugTxSnapshot.isOwner === false && debugTxSnapshot.isAdminEditor === false
        ? 'Actor UID does not match article author_id and role is not admin.'
        : debugTxSnapshot.hasPublishedAt
          ? 'published_at must be null when submitting under Action 2.'
          : 'Check Firestore rules Action 2 (Submit/Resubmit) requirements.';
    logArticleFlow(
      'submit.failed',
      {
        failedStep: currentStep,
        error: err instanceof Error ? err.message : String(err),
        ruleHint,
        updateMeta: debugUpdateMeta,
        txSnapshot: debugTxSnapshot,
        preflightChecks: preflight.checks,
      },
      'error'
    );
    handleFirestoreError(err, OperationType.UPDATE, `articles/${targetExistingId}`, {
      failedStep: `submitReporterArticle.${currentStep}`,
      ruleHint,
      updateMeta: debugUpdateMeta,
      txSnapshot: debugTxSnapshot,
      preflightChecks: preflight.checks,
    });
  }
}

// ---------------------------------------------------------------------------
// Article-Scoped Media Assets (Photos & YouTube Videos)
// ---------------------------------------------------------------------------

export async function fetchMediaAssetsForArticle(
  articleId: string,
  user: UserProfile
): Promise<MediaAsset[]> {
  try {
    const q =
      user.role === 'admin'
        ? query(collection(db, 'media_assets'), where('article_id', '==', articleId))
        : query(
            collection(db, 'media_assets'),
            where('article_id', '==', articleId),
            where('uploaded_by', '==', user.id)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapMediaDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `media_assets?article_id=${articleId}`);
  }
}

export async function fetchPublishedMediaAssetsForArticle(
  articleId: string
): Promise<MediaAsset[]> {
  try {
    const q = query(
      collection(db, 'media_assets'),
      where('article_id', '==', articleId),
      where('is_published', '==', true)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapMediaDoc(d.id, d.data() as Record<string, unknown>));
  } catch {
    return [];
  }
}

export async function saveMediaAssetRecord(params: {
  articleId: string;
  uploaderId: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  byteSize: number;
  width: number;
  height: number;
  dataUrl: string;
  caption: string;
  credit: string;
  altText: string;
}): Promise<MediaAsset> {
  const actorUid = auth.currentUser?.uid || params.uploaderId;
  const mediaId = makeId('med');
  const ref = doc(db, 'media_assets', mediaId);
  const dataUrlBytes = utf8ByteLength(params.dataUrl);
  logArticleFlow('media.upload_attempt', {
    mediaId,
    articleId: params.articleId,
    actorUid,
    mimeType: params.mimeType,
    byteSize: params.byteSize,
    dataUrlBytes,
    width: params.width,
    height: params.height,
  });
  try {
    await setDoc(ref, {
      id: mediaId,
      article_id: params.articleId,
      uploaded_by: actorUid,
      object_key: `articles/${params.articleId}/${mediaId}`.slice(0, 256),
      kind: 'photo',
      purpose: 'body',
      mime_type: params.mimeType,
      byte_size: params.byteSize,
      width: params.width,
      height: params.height,
      caption: params.caption.trim() ? truncateUtf8(params.caption.trim(), 680) : null,
      credit: params.credit.trim() ? truncateUtf8(params.credit.trim(), 340) : null,
      alt_text: params.altText.trim() ? truncateUtf8(params.altText.trim(), 680) : null,
      youtube_id: null,
      youtube_url: null,
      thumbnail_url: null,
      upload_state: 'ready',
      data_url: params.dataUrl,
      is_published: false,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    const snap = await getDocFromServer(ref);
    logArticleFlow('media.upload_success', { mediaId, articleId: params.articleId });
    return mapMediaDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    logArticleFlow(
      'media.upload_failed',
      {
        mediaId,
        articleId: params.articleId,
        dataUrlBytes,
        error: err instanceof Error ? err.message : String(err),
      },
      'error'
    );
    handleFirestoreError(err, OperationType.CREATE, `media_assets/${mediaId}`, {
      failedStep: 'saveMediaAssetRecord.create',
      articleId: params.articleId,
      dataUrlBytes,
    });
  }
}

export async function saveYouTubeMediaAssetRecord(params: {
  articleId: string;
  uploaderId: string;
  rawUrl: string;
}): Promise<MediaAsset> {
  const parsed = parseYouTubeUrl(params.rawUrl);
  if (!parsed) {
    throw new Error('Only valid YouTube links (youtube.com or youtu.be) are allowed.');
  }
  const actorUid = auth.currentUser?.uid || params.uploaderId;
  const mediaId = makeId('vid');
  const ref = doc(db, 'media_assets', mediaId);
  try {
    await setDoc(ref, {
      id: mediaId,
      article_id: params.articleId,
      uploaded_by: actorUid,
      object_key: `articles/${params.articleId}/${mediaId}`.slice(0, 256),
      kind: 'video',
      purpose: 'body',
      mime_type: 'video/youtube',
      byte_size: 0,
      width: 1280,
      height: 720,
      caption: null,
      credit: 'YouTube',
      alt_text: 'YouTube video',
      youtube_id: parsed.videoId,
      youtube_url: parsed.canonicalUrl,
      thumbnail_url: parsed.thumbnailUrl,
      upload_state: 'ready',
      data_url: null,
      is_published: false,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    const snap = await getDocFromServer(ref);
    return mapMediaDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `media_assets/${mediaId}`);
  }
}

export async function removeMediaAssetRecord(mediaId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'media_assets', mediaId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `media_assets/${mediaId}`);
  }
}

// ---------------------------------------------------------------------------
// Admin Editorial Review & Publishing Operations
// ---------------------------------------------------------------------------

export async function fetchAllArticlesForAdmin(): Promise<Article[]> {
  try {
    const snap = await getDocs(collection(db, 'articles'));
    return snap.docs
      .map((d) => mapArticleDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => {
        const ta = new Date(a.submitted_at || a.updated_at).getTime();
        const tb = new Date(b.submitted_at || b.updated_at).getTime();
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'articles');
  }
}

export async function fetchReviewedArticleVersions(): Promise<Record<string, number>> {
  try {
    const q = query(collection(db, 'article_reviews'), where('event', '==', 'viewed'));
    const snap = await getDocs(q);
    const map: Record<string, number> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const artId = String(data.article_id || '');
      const ver = Number(data.content_version || 0);
      if (!map[artId] || ver > map[artId]) {
        map[artId] = ver;
      }
    }
    return map;
  } catch {
    return {};
  }
}

export async function recordAdminReviewOpened(
  article: Article,
  adminUser: UserProfile
): Promise<void> {
  const reviewId = makeId('rev');
  try {
    await setDoc(doc(db, 'article_reviews', reviewId), {
      id: reviewId,
      article_id: article.id,
      admin_id: adminUser.id,
      content_version: article.content_version,
      event: 'viewed',
      note: null,
      decided_priority: null,
      created_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `article_reviews/${reviewId}`);
  }
}

export async function adminSetArticlePriority(
  articleId: string,
  priority: ArticlePriority,
  expectedRowVersion: number,
  adminUser: UserProfile
): Promise<Article> {
  const ref = doc(db, 'articles', articleId);
  let oldPriority: ArticlePriority = 'normal';
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Article not found.');
      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      if (existing.is_deleted) {
        throw new Error('Restore article from Trash before changing priority.');
      }
      oldPriority = existing.priority;
      if (
        existing.status !== 'pending_review' &&
        existing.status !== 'revision_required' &&
        existing.status !== 'unpublished' &&
        existing.status !== 'published'
      ) {
        throw new Error(
          'Priority can only be changed on Pending Review, Revision Required, Unpublished, or Published articles.'
        );
      }
      const { hasValidRowVer, rawRowVer } = getSafeRowAndContentVersions(rawData);
      if (hasValidRowVer && rawData.row_version !== expectedRowVersion) {
        throw new Error('CONFLICT: Article has changed. Refresh and review again.');
      }
      tx.update(ref, {
        priority,
        headline_promoted_at: priority === 'headline' ? serverTimestamp() : null,
        row_version: Math.max(1, rawRowVer + 1),
        updated_at: serverTimestamp(),
      });
    });

    const refreshed = await getDocFromServer(ref);
    const updated = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await writeAuditEvent({
      actor_id: adminUser.id,
      article_id: updated.id,
      action: 'set_priority',
      target_type: 'article',
      target_id: updated.id,
      old_priority: oldPriority,
      new_priority: priority,
      content_version: updated.content_version,
      result: 'success',
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `articles/${articleId}`);
  }
}

export async function adminApproveAndPublish(
  articleId: string,
  priority: ArticlePriority,
  expectedRowVersion: number,
  reviewedContentVersion: number,
  adminUser: UserProfile,
  requestKey: string
): Promise<Article> {
  const ref = doc(db, 'articles', articleId);
  const reviewId = makeId('rev');
  try {
    const oldStatus = await runTransaction(db, async (tx): Promise<ArticleStatus> => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Article not found.');
      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      if (existing.is_deleted) {
        throw new Error('Restore article from Trash before publishing.');
      }
      if (
        existing.status !== 'pending_review' &&
        existing.status !== 'revision_required' &&
        existing.status !== 'unpublished'
      ) {
        throw new Error(
          'Only Pending Review, Revision Required, or Unpublished articles can be published here.'
        );
      }
      const { hasValidRowVer, rawRowVer, rawContentVer } = getSafeRowAndContentVersions(rawData);
      if (hasValidRowVer && rawData.row_version !== expectedRowVersion) {
        throw new Error('CONFLICT: Article has changed. Refresh and review again.');
      }
      if (reviewedContentVersion !== rawContentVer) {
        throw new Error('CONFLICT: Content changed since review. Open Review Article again.');
      }

      tx.update(ref, {
        status: 'published',
        priority,
        headline_promoted_at: priority === 'headline' ? serverTimestamp() : null,
        last_reviewed_version: rawContentVer,
        revision_note: null,
        published_at: serverTimestamp(),
        row_version: Math.max(1, rawRowVer + 1),
        updated_at: serverTimestamp(),
      });

      tx.set(doc(db, 'article_reviews', reviewId), {
        id: reviewId,
        article_id: existing.id,
        admin_id: adminUser.id,
        content_version: rawContentVer,
        event: 'published',
        note: null,
        decided_priority: priority,
        created_at: serverTimestamp(),
      });
      return existing.status;
    });

    await setArticleMediaPublishState(articleId, true);

    const refreshed = await getDocFromServer(ref);
    const updated = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await writeAuditEvent({
      actor_id: adminUser.id,
      article_id: updated.id,
      action: oldStatus === 'unpublished' ? 'republish' : 'approve_publish',
      target_type: 'article',
      target_id: updated.id,
      request_key: requestKey,
      old_status: oldStatus,
      new_status: 'published',
      new_priority: priority,
      content_version: updated.content_version,
      result: 'success',
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `articles/${articleId}`);
  }
}

export async function adminBulkApprove(
  articles: Article[],
  reviewedVersions: Record<string, number>,
  adminUser: UserProfile
): Promise<{
  publishedCount: number;
  failedItems: { id: string; headline: string; reason: string }[];
}> {
  let publishedCount = 0;
  const failedItems: { id: string; headline: string; reason: string }[] = [];

  for (const art of articles) {
    const revVer = reviewedVersions[art.id] || 0;
    if (art.status !== 'pending_review') {
      failedItems.push({ id: art.id, headline: art.headline, reason: 'Not pending review' });
      continue;
    }
    if (revVer !== art.content_version) {
      failedItems.push({
        id: art.id,
        headline: art.headline,
        reason: 'Latest version not reviewed',
      });
      continue;
    }
    try {
      await adminApproveAndPublish(
        art.id,
        art.priority,
        art.row_version,
        revVer,
        adminUser,
        makeId(`bulk_${art.id}`)
      );
      publishedCount += 1;
    } catch (err) {
      failedItems.push({
        id: art.id,
        headline: art.headline,
        reason: err instanceof Error ? err.message.replace(/^CONFLICT:\s*/, '') : 'Approval failed',
      });
    }
  }

  return { publishedCount, failedItems };
}

export async function adminRequestRevision(
  articleId: string,
  reason: string,
  expectedRowVersion: number,
  adminUser: UserProfile
): Promise<Article> {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new Error('Revision reason is required (at least 3 characters).');
  }
  const ref = doc(db, 'articles', articleId);
  const reviewId = makeId('rev');

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Article not found.');
      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      if (existing.is_deleted) {
        throw new Error('Article is in Trash.');
      }
      if (existing.status !== 'pending_review') {
        throw new Error('Only Pending Review articles can be returned for revision.');
      }
      const { hasValidRowVer, rawRowVer, rawContentVer } = getSafeRowAndContentVersions(rawData);
      if (hasValidRowVer && rawData.row_version !== expectedRowVersion) {
        throw new Error('CONFLICT: Article has changed. Refresh and review again.');
      }

      tx.update(ref, {
        status: 'revision_required',
        priority: 'normal',
        headline_promoted_at: null,
        revision_note: truncateUtf8(cleanReason, 2800),
        last_reviewed_version: rawContentVer,
        row_version: Math.max(1, rawRowVer + 1),
        updated_at: serverTimestamp(),
      });

      tx.set(doc(db, 'article_reviews', reviewId), {
        id: reviewId,
        article_id: existing.id,
        admin_id: adminUser.id,
        content_version: rawContentVer,
        event: 'revision_requested',
        note: truncateUtf8(cleanReason, 2800),
        decided_priority: 'normal',
        created_at: serverTimestamp(),
      });
    });

    const refreshed = await getDocFromServer(ref);
    const updated = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await writeAuditEvent({
      actor_id: adminUser.id,
      article_id: updated.id,
      action: 'request_revision',
      target_type: 'article',
      target_id: updated.id,
      old_status: 'pending_review',
      new_status: 'revision_required',
      new_priority: 'normal',
      content_version: updated.content_version,
      result: 'success',
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `articles/${articleId}`);
  }
}

export async function adminUnpublishArticle(
  articleId: string,
  expectedRowVersion: number,
  adminUser: UserProfile
): Promise<Article> {
  const ref = doc(db, 'articles', articleId);
  let oldPriority: ArticlePriority = 'normal';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Article not found.');
      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      if (existing.is_deleted) {
        throw new Error('Article is in Trash.');
      }
      oldPriority = existing.priority;
      if (existing.status !== 'published') {
        throw new Error('Only published articles can be unpublished.');
      }
      const { hasValidRowVer, rawRowVer } = getSafeRowAndContentVersions(rawData);
      if (hasValidRowVer && rawData.row_version !== expectedRowVersion) {
        throw new Error('CONFLICT: Article has changed. Refresh and review again.');
      }

      tx.update(ref, {
        status: 'unpublished',
        priority: 'normal',
        headline_promoted_at: null,
        published_at: null,
        row_version: Math.max(1, rawRowVer + 1),
        updated_at: serverTimestamp(),
      });
    });

    await setArticleMediaPublishState(articleId, false);

    const refreshed = await getDocFromServer(ref);
    const updated = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await writeAuditEvent({
      actor_id: adminUser.id,
      article_id: updated.id,
      action: 'unpublish',
      target_type: 'article',
      target_id: updated.id,
      old_status: 'published',
      new_status: 'unpublished',
      old_priority: oldPriority,
      new_priority: 'normal',
      content_version: updated.content_version,
      result: 'success',
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `articles/${articleId}`);
  }
}

const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function adminMoveArticleToTrash(
  articleId: string,
  expectedRowVersion: number,
  adminUser: UserProfile
): Promise<Article> {
  const ref = doc(db, 'articles', articleId);
  let oldStatus: ArticleStatus = 'draft';
  let oldPriority: ArticlePriority = 'normal';

  try {
    const expiresAt = Timestamp.fromMillis(Date.now() + TRASH_RETENTION_MS);
    const actorUid = auth.currentUser?.uid || adminUser.id;
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Article not found.');
      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      if (existing.is_deleted) {
        throw new Error('Article is already in Trash.');
      }
      const hasValidRowVer =
        typeof rawData.row_version === 'number' && Number.isInteger(rawData.row_version);
      if (hasValidRowVer && rawData.row_version !== expectedRowVersion) {
        throw new Error('CONFLICT: Article has changed. Refresh and try again.');
      }
      const rawRowVer = hasValidRowVer ? Number(rawData.row_version) : 0;
      oldStatus = existing.status;
      oldPriority = existing.priority;

      tx.update(ref, {
        is_deleted: true,
        deleted_at: serverTimestamp(),
        deleted_by: actorUid,
        trash_expires_at: expiresAt,
        status: 'draft',
        priority: 'normal',
        headline_promoted_at: null,
        published_at: null,
        row_version: Math.max(1, rawRowVer + 1),
        updated_at: serverTimestamp(),
      });
    });

    await setArticleMediaPublishState(articleId, false);

    const refreshed = await getDocFromServer(ref);
    const updated = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await writeAuditEvent({
      actor_id: adminUser.id,
      article_id: updated.id,
      action: 'move_to_trash',
      target_type: 'article',
      target_id: updated.id,
      old_status: oldStatus,
      new_status: 'trash',
      old_priority: oldPriority,
      new_priority: 'normal',
      content_version: updated.content_version,
      result: 'success',
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `articles/${articleId}`);
  }
}

export async function adminRestoreArticleFromTrash(
  articleId: string,
  expectedRowVersion: number,
  adminUser: UserProfile
): Promise<Article> {
  const ref = doc(db, 'articles', articleId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Article not found.');
      const rawData = snap.data() as Record<string, unknown>;
      const existing = mapArticleDoc(snap.id, rawData);
      if (!existing.is_deleted) {
        throw new Error('Article is not in Trash.');
      }
      const hasValidRowVer =
        typeof rawData.row_version === 'number' && Number.isInteger(rawData.row_version);
      if (hasValidRowVer && rawData.row_version !== expectedRowVersion) {
        throw new Error('CONFLICT: Article has changed. Refresh and try again.');
      }
      const rawRowVer = hasValidRowVer ? Number(rawData.row_version) : 0;

      tx.update(ref, {
        is_deleted: false,
        deleted_at: null,
        deleted_by: null,
        trash_expires_at: null,
        status: 'draft',
        priority: 'normal',
        row_version: Math.max(1, rawRowVer + 1),
        updated_at: serverTimestamp(),
      });
    });

    const refreshed = await getDocFromServer(ref);
    const updated = mapArticleDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
    await writeAuditEvent({
      actor_id: adminUser.id,
      article_id: updated.id,
      action: 'restore_from_trash',
      target_type: 'article',
      target_id: updated.id,
      old_status: 'trash',
      new_status: 'draft',
      content_version: updated.content_version,
      result: 'success',
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `articles/${articleId}`);
  }
}

export async function adminPermanentlyDeleteArticle(
  articleId: string,
  adminUser: UserProfile
): Promise<void> {
  const ref = doc(db, 'articles', articleId);
  try {
    const snap = await getDocFromServer(ref);
    if (!snap.exists()) return;
    const existing = mapArticleDoc(snap.id, snap.data() as Record<string, unknown>);
    if (!existing.is_deleted) {
      throw new Error('Move article to Trash before permanently deleting it.');
    }

    const [mediaSnap, commentsSnap, keywordsSnap] = await Promise.all([
      getDocs(query(collection(db, 'media_assets'), where('article_id', '==', articleId))),
      getDocs(query(collection(db, 'comments'), where('article_id', '==', articleId))),
      getDocs(query(collection(db, 'article_keywords'), where('article_id', '==', articleId))),
    ]);

    const deleteRefs = [
      ...mediaSnap.docs.map((d) => d.ref),
      ...commentsSnap.docs.map((d) => d.ref),
      ...keywordsSnap.docs.map((d) => d.ref),
      ref,
    ];

    for (let i = 0; i < deleteRefs.length; i += 400) {
      const batch = writeBatch(db);
      for (const r of deleteRefs.slice(i, i + 400)) {
        batch.delete(r);
      }
      await batch.commit();
    }

    await writeAuditEvent({
      actor_id: adminUser.id,
      article_id: articleId,
      action: 'permanent_delete',
      target_type: 'article',
      target_id: articleId,
      old_status: 'trash',
      new_status: 'deleted',
      content_version: existing.content_version,
      result: 'success',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `articles/${articleId}`);
  }
}

export async function adminPurgeExpiredTrash(
  adminUser: UserProfile,
  articles: Article[]
): Promise<number> {
  const now = Date.now();
  const expired = articles.filter(
    (a) =>
      a.is_deleted === true &&
      a.trash_expires_at &&
      new Date(a.trash_expires_at).getTime() <= now
  );
  let purged = 0;
  for (const item of expired) {
    try {
      await adminPermanentlyDeleteArticle(item.id, adminUser);
      purged += 1;
    } catch (err) {
      console.warn('Auto-purge skipped for', item.id, err);
    }
  }
  return purged;
}

// ---------------------------------------------------------------------------
// Admin User & Category Management (P12 / P13)
// ---------------------------------------------------------------------------

export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs
      .map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.email.localeCompare(b.email));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchUserInvites(): Promise<UserInvite[]> {
  try {
    const snap = await getDocs(collection(db, 'user_invites'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        email: String(data.email || d.id),
        display_name: String(data.display_name || ''),
        role: data.role === 'admin' ? 'admin' : 'reporter',
        created_by: String(data.created_by || ''),
        created_at: toIsoString(data.created_at) || new Date().toISOString(),
        updated_at: toIsoString(data.updated_at) || new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'user_invites');
  }
}

export async function adminUpdateUserRoleAndActive(
  targetUserId: string,
  role: UserRole,
  isActive: boolean,
  adminUser: UserProfile
): Promise<UserProfile> {
  const ref = doc(db, 'users', targetUserId);
  try {
    await updateDoc(ref, {
      role,
      is_active: isActive,
      updated_at: serverTimestamp(),
    });
    const refreshed = await getDocFromServer(ref);
    await writeAuditEvent({
      actor_id: adminUser.id,
      action: 'update_user_access',
      target_type: 'user',
      target_id: targetUserId,
      new_status: `${role}:${isActive ? 'active' : 'inactive'}`,
      result: 'success',
    });
    return mapUserDoc(refreshed.id, refreshed.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
  }
}

export async function adminCreateUserInvite(
  email: string,
  displayName: string,
  role: 'reporter' | 'admin',
  adminUser: UserProfile
): Promise<UserInvite> {
  const normalized = email.trim().toLowerCase();
  const ref = doc(db, 'user_invites', normalized);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        display_name: truncateUtf8(displayName.trim(), 220),
        role,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: normalized,
        display_name: truncateUtf8(displayName.trim(), 220),
        role,
        created_by: adminUser.id,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    const snap = await getDocFromServer(ref);
    const data = snap.data() as Record<string, unknown>;
    await writeAuditEvent({
      actor_id: adminUser.id,
      action: 'invite_user',
      target_type: 'user_invite',
      target_id: normalized,
      new_status: role,
      result: 'success',
    });
    return {
      email: String(data.email),
      display_name: String(data.display_name),
      role: data.role === 'admin' ? 'admin' : 'reporter',
      created_by: String(data.created_by),
      created_at: toIsoString(data.created_at) || new Date().toISOString(),
      updated_at: toIsoString(data.updated_at) || new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `user_invites/${normalized}`);
  }
}

export async function adminDeleteUserInvite(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  try {
    await deleteDoc(doc(db, 'user_invites', normalized));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `user_invites/${normalized}`);
  }
}

export async function adminSaveCategoryOrder(
  orders: Record<string, number>,
  categories: Category[],
  adminUser: UserProfile
): Promise<Category[]> {
  const count = categories.length;
  if (count === 0) {
    throw new Error('No categories available to order.');
  }
  const values = categories.map((c) => orders[c.slug]);
  const validSet = new Set(values);
  if (validSet.size !== count || values.some((v) => v < 1 || v > count || !Number.isInteger(v))) {
    throw new Error(`Category orders must be unique numbers from 1 to ${count}.`);
  }

  try {
    const batch = writeBatch(db);
    for (const cat of categories) {
      const ref = doc(db, 'categories', cat.id);
      batch.set(
        ref,
        {
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
          sort_order: orders[cat.slug],
          updated_at: serverTimestamp(),
        },
        { merge: false }
      );
    }
    await batch.commit();
    await writeAuditEvent({
      actor_id: adminUser.id,
      action: 'update_category_order',
      target_type: 'category',
      result: 'success',
    });
    return await fetchCategories();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'categories');
  }
}

export async function adminCreateCategory(
  name: string,
  existingCategories: Category[],
  adminUser: UserProfile
): Promise<Category[]> {
  const cleanName = truncateUtf8(name.trim().replace(/\s+/g, ' '), 110);
  if (cleanName.length < 2) {
    throw new Error('Category name must be at least 2 characters.');
  }
  if (existingCategories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`Category "${cleanName}" already exists.`);
  }

  let baseSlug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 34);
  if (baseSlug.length < 2) {
    baseSlug = `section-${Math.random().toString(36).slice(2, 6)}`;
  }

  let slug = baseSlug;
  let suffix = 2;
  const takenSlugs = new Set(existingCategories.map((c) => c.slug));
  while (takenSlugs.has(slug)) {
    slug = `${baseSlug.slice(0, 35)}-${suffix}`;
    suffix += 1;
  }

  const nextOrder =
    existingCategories.reduce((max, c) => Math.max(max, c.sort_order), 0) + 1;

  try {
    await setDoc(doc(db, 'categories', slug), {
      id: slug,
      name: cleanName,
      slug,
      sort_order: Math.min(100, nextOrder),
      updated_at: serverTimestamp(),
    });
    await writeAuditEvent({
      actor_id: adminUser.id,
      action: 'create_category',
      target_type: 'category',
      target_id: slug,
      result: 'success',
    });
    return await fetchCategories();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `categories/${slug}`);
  }
}

export async function adminDeleteCategory(
  categoryId: string,
  existingCategories: Category[],
  adminUser: UserProfile
): Promise<Category[]> {
  if (existingCategories.length <= 1) {
    throw new Error('At least one category must remain.');
  }

  // Verify zero articles (active or trashed) use this category
  const artSnap = await getDocs(
    query(collection(db, 'articles'), where('category_id', '==', categoryId), limit(1))
  );
  if (!artSnap.empty) {
    throw new Error(
      'Cannot delete this category because articles exist in it. Move or permanently delete those articles first.'
    );
  }

  try {
    await deleteDoc(doc(db, 'categories', categoryId));

    const remaining = existingCategories
      .filter((c) => c.id !== categoryId)
      .sort((a, b) => a.sort_order - b.sort_order);

    if (remaining.length > 0) {
      const batch = writeBatch(db);
      remaining.forEach((cat, idx) => {
        batch.update(doc(db, 'categories', cat.id), {
          sort_order: idx + 1,
          updated_at: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    await writeAuditEvent({
      actor_id: adminUser.id,
      action: 'delete_category',
      target_type: 'category',
      target_id: categoryId,
      result: 'success',
    });
    return await fetchCategories();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

// ---------------------------------------------------------------------------
// Public Analytics Recording & Dashboard Aggregation
// ---------------------------------------------------------------------------

const VISITOR_CONSENT_KEY = 'rwandain_analytics_consent';
const VISITOR_ID_KEY = 'rwandain_visitor_key';
const VISITOR_FIRST_DAY_KEY = 'rwandain_visitor_first_day';

export function getAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(VISITOR_CONSENT_KEY) === 'granted';
}

export function setAnalyticsConsent(granted: boolean): void {
  if (typeof window === 'undefined') return;
  if (granted) {
    window.localStorage.setItem(VISITOR_CONSENT_KEY, 'granted');
  } else {
    window.localStorage.setItem(VISITOR_CONSENT_KEY, 'denied');
    window.localStorage.removeItem(VISITOR_ID_KEY);
    window.localStorage.removeItem(VISITOR_FIRST_DAY_KEY);
  }
}

export async function recordPublicPageView(
  pageType: 'home' | 'category' | 'search' | 'article_detail',
  articleId?: string,
  articleTitle?: string
): Promise<void> {
  try {
    const todayKey = getKigaliDateKey();
    const eventId = makeId('pv');
    const consent = getAnalyticsConsent();

    let visitorKey: string | null = null;
    let visitorKind: 'new' | 'returning' | 'unknown' = 'unknown';

    if (consent && typeof window !== 'undefined') {
      let existingKey = window.localStorage.getItem(VISITOR_ID_KEY);
      const firstDay = window.localStorage.getItem(VISITOR_FIRST_DAY_KEY);
      if (!existingKey) {
        existingKey = makeId('vis');
        window.localStorage.setItem(VISITOR_ID_KEY, existingKey);
        window.localStorage.setItem(VISITOR_FIRST_DAY_KEY, todayKey);
        visitorKind = 'new';
      } else {
        visitorKind = firstDay === todayKey ? 'new' : 'returning';
      }
      visitorKey = existingKey;
    }

    await setDoc(doc(db, 'analytics_events', eventId), {
      event_id: eventId,
      event_type: 'page_view',
      occurred_at: serverTimestamp(),
      date_key: todayKey,
      page_type: pageType,
      article_id: articleId ? articleId.slice(0, 128) : null,
      article_title: articleTitle ? truncateUtf8(articleTitle, 580) : null,
      visitor_key: visitorKey,
      visitor_kind: visitorKind,
      device_type: detectDeviceType(),
    });
  } catch {
    // Analytics errors never block public reading
  }
}

export async function fetchAdminAnalytics(): Promise<AnalyticsSummary> {
  const days: { date: string; label: string; views: number }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = getKigaliDateKey(d);
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Kigali',
      weekday: 'narrow',
    }).format(d);
    days.push({ date: key, label: weekday, views: 0 });
  }

  const oldestDate = days[0].date;

  try {
    const q = query(
      collection(db, 'analytics_events'),
      where('date_key', '>=', oldestDate),
      orderBy('date_key', 'asc')
    );
    const snap = await getDocs(q);

    const dayIndex = new Map(days.map((d, idx) => [d.date, idx]));
    const articleCounts = new Map<string, { title: string; views: number }>();
    const newVisitors = new Set<string>();
    const returningVisitors = new Set<string>();
    let unknownCount = 0;
    const devices = { mobile: 0, desktop: 0, tablet: 0, unknown: 0 };

    for (const docSnap of snap.docs) {
      const ev = docSnap.data();
      const dk = String(ev.date_key || '');
      const idx = dayIndex.get(dk);
      if (idx !== undefined) {
        days[idx].views += 1;
      }

      if (ev.page_type === 'article_detail' && ev.article_id) {
        const aid = String(ev.article_id);
        const cur = articleCounts.get(aid) || {
          title: String(ev.article_title || aid),
          views: 0,
        };
        cur.views += 1;
        articleCounts.set(aid, cur);
      }

      const vKind = String(ev.visitor_kind || 'unknown');
      const vKey = ev.visitor_key ? String(ev.visitor_key) : docSnap.id;
      if (vKind === 'new') newVisitors.add(vKey);
      else if (vKind === 'returning') returningVisitors.add(vKey);
      else unknownCount += 1;

      const dev = String(ev.device_type || 'unknown');
      if (dev === 'mobile') devices.mobile += 1;
      else if (dev === 'desktop') devices.desktop += 1;
      else if (dev === 'tablet') devices.tablet += 1;
      else devices.unknown += 1;
    }

    const articleViews = Array.from(articleCounts.entries())
      .map(([article_id, info]) => ({ article_id, title: info.title, views: info.views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);

    return {
      totalDailyPV: snap.size,
      dailySeries: days,
      articleViews,
      visitorBreakdown: {
        newCount: newVisitors.size,
        returningCount: returningVisitors.size,
        unknownCount,
        consentEnabled: newVisitors.size + returningVisitors.size > 0,
      },
      deviceBreakdown: devices,
      lastUpdated: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'analytics_events');
  }
}
