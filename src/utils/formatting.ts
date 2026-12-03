import DOMPurify from 'dompurify';
import { resolveNewsroomAssetUrl } from '../data/seedData';
import { ArticlePriority, ArticleStatus, Category, CategorySlug, MediaAsset } from '../types';

export const KIGALI_TZ = 'Africa/Kigali';

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const utf8Decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { fatal: false }) : null;

export function utf8ByteLength(value: string): number {
  if (!value) return 0;
  if (utf8Encoder) return utf8Encoder.encode(value).length;
  return unescape(encodeURIComponent(value)).length;
}

export function truncateUtf8(value: string, maxBytes: number): string {
  if (!value || maxBytes <= 0) return '';
  if (!utf8Encoder || !utf8Decoder) {
    return value.slice(0, maxBytes);
  }
  const encoded = utf8Encoder.encode(value);
  if (encoded.length <= maxBytes) return value;
  const sliced = encoded.slice(0, maxBytes);
  return utf8Decoder.decode(sliced).replace(/\uFFFD+$/g, '');
}

export function formatKigaliDate(iso?: string | null, includeTime = false): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  if (includeTime) {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: KIGALI_TZ,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: KIGALI_TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatKigaliShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: KIGALI_TZ,
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function getKigaliDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KIGALI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function parseYouTubeUrl(rawUrl: string): {
  videoId: string;
  canonicalUrl: string;
  thumbnailUrl: string;
  embedUrl: string;
} | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let videoId = '';

  if (host === 'youtu.be') {
    videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else if (
      parsed.pathname.startsWith('/embed/') ||
      parsed.pathname.startsWith('/shorts/') ||
      parsed.pathname.startsWith('/live/')
    ) {
      videoId = parsed.pathname.split('/').filter(Boolean)[1] || '';
    }
  } else {
    return null;
  }

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return null;
  }

  return {
    videoId,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
  };
}

export function sanitizeArticleHtml(rawHtml: string): string {
  const clean = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'b',
      'strong',
      'i',
      'em',
      'u',
      'ul',
      'ol',
      'li',
      'h2',
      'blockquote',
      'a',
      'figure',
      'figcaption',
      'img',
      'iframe',
      'div',
      'span',
    ],
    ALLOWED_ATTR: [
      'href',
      'target',
      'rel',
      'class',
      'src',
      'alt',
      'title',
      'contenteditable',
      'data-rw-block',
      'data-media-id',
      'data-media-kind',
      'data-youtube-id',
      'frameborder',
      'allow',
      'allowfullscreen',
      'referrerpolicy',
    ],
    ALLOWED_URI_REGEXP:
      /^(?:(?:https?|mailto|rwmedia):|data:image\/(?:png|jpeg|webp);base64,|\/)/i,
    ALLOW_DATA_ATTR: false,
  });

  if (typeof document === 'undefined') return clean;
  const container = document.createElement('div');
  container.innerHTML = clean;

  // Enforce strict YouTube-only src on any iframes
  container.querySelectorAll('iframe').forEach((iframe) => {
    const src = iframe.getAttribute('src') || '';
    const ok =
      /^https:\/\/www\.youtube-nocookie\.com\/embed\/[a-zA-Z0-9_-]{11}(\?.*)?$/.test(src) ||
      /^https:\/\/www\.youtube\.com\/embed\/[a-zA-Z0-9_-]{11}(\?.*)?$/.test(src);
    if (!ok) {
      iframe.remove();
    } else {
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute(
        'allow',
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
      );
      iframe.setAttribute('allowfullscreen', 'true');
    }
  });

  // Strip foreign Word / Google Docs class bloat (retain only internal rw-* classes)
  container.querySelectorAll('[class]').forEach((el) => {
    const kept = (el.getAttribute('class') || '')
      .split(/\s+/)
      .filter((c) => c.startsWith('rw-'));
    if (kept.length > 0) {
      el.setAttribute('class', kept.join(' '));
    } else {
      el.removeAttribute('class');
    }
  });

  // Strip stray contenteditable attributes on non-media-block nodes
  container.querySelectorAll('[contenteditable]').forEach((el) => {
    if (!el.matches('figure[data-rw-block]')) {
      el.removeAttribute('contenteditable');
    }
  });

  // Unwrap redundant empty/formatting-only spans that carry no attributes (common in Word/Docs paste)
  container.querySelectorAll('span').forEach((span) => {
    if (span.attributes.length === 0 && span.parentNode) {
      const frag = document.createDocumentFragment();
      while (span.firstChild) {
        frag.appendChild(span.firstChild);
      }
      span.parentNode.replaceChild(frag, span);
    }
  });

  return container.innerHTML;
}

/**
 * Replaces embedded base64 data URLs with lightweight rwmedia://<id> tokens
 * so articles can include many multi-aligned images without exceeding Firestore 1MB limit.
 */
export function dehydrateMediaUrlsForStorage(
  rawHtml: string,
  knownAssets: MediaAsset[] = []
): string {
  const clean = sanitizeArticleHtml(rawHtml);
  if (typeof document === 'undefined') return clean;
  const container = document.createElement('div');
  container.innerHTML = clean;

  const dataUrlToAsset = new Map<string, MediaAsset>();
  for (const asset of knownAssets) {
    if (asset.data_url) {
      dataUrlToAsset.set(asset.data_url, asset);
    }
  }

  container.querySelectorAll('figure[data-rw-block]').forEach((fig) => {
    fig.removeAttribute('data-selected');
    let mediaId = fig.getAttribute('data-media-id');
    const img = fig.querySelector('img');
    if (img && !mediaId) {
      mediaId = img.getAttribute('data-media-id');
      if (!mediaId) {
        const src = img.getAttribute('src') || '';
        const matched = dataUrlToAsset.get(src);
        if (matched) {
          mediaId = matched.id;
        }
      }
      if (mediaId) {
        fig.setAttribute('data-media-id', mediaId);
      }
    }
    if (img && mediaId) {
      img.setAttribute('data-media-id', mediaId);
      img.setAttribute('src', `rwmedia://${mediaId}`);
    }
  });

  container.querySelectorAll('img').forEach((img) => {
    let mediaId = img.getAttribute('data-media-id');
    if (!mediaId) {
      const src = img.getAttribute('src') || '';
      const matched = dataUrlToAsset.get(src);
      if (matched) {
        mediaId = matched.id;
        img.setAttribute('data-media-id', mediaId);
      }
    }
    if (mediaId) {
      img.setAttribute('src', `rwmedia://${mediaId}`);
    }
  });

  return container.innerHTML;
}

/**
 * Finds any remaining inline data:image/... URIs inside editor HTML, compresses & uploads them
 * as article-scoped media_assets, and replaces them with lightweight rwmedia://<id> blocks.
 */
export async function extractInlineDataImagesFromHtml(
  rawHtml: string,
  knownAssets: MediaAsset[],
  uploadInlineImage: (params: {
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    byteSize: number;
    width: number;
    height: number;
    altText: string;
  }) => Promise<MediaAsset>
): Promise<{ dehydratedHtml: string; newAssets: MediaAsset[] }> {
  const initial = dehydrateMediaUrlsForStorage(rawHtml, knownAssets);
  if (typeof document === 'undefined' || !initial.includes('data:image/')) {
    return { dehydratedHtml: initial, newAssets: [] };
  }

  const container = document.createElement('div');
  container.innerHTML = initial;
  const imgs = Array.from(container.querySelectorAll('img')).filter((img) =>
    (img.getAttribute('src') || '').startsWith('data:image/')
  );
  if (imgs.length === 0) {
    return { dehydratedHtml: container.innerHTML, newAssets: [] };
  }

  const createdBySrc = new Map<string, MediaAsset>();
  const newAssets: MediaAsset[] = [];

  for (const img of imgs) {
    const src = img.getAttribute('src') || '';
    if (!src.startsWith('data:image/')) continue;

    let asset =
      knownAssets.find((a) => a.data_url === src) || createdBySrc.get(src);
    if (!asset) {
      const compressed = await compressImageDataUrl(src);
      const alt = (img.getAttribute('alt') || 'Article photo').slice(0, 200);
      asset = await uploadInlineImage({
        dataUrl: compressed.dataUrl,
        mimeType: compressed.mimeType,
        byteSize: compressed.byteSize,
        width: compressed.width,
        height: compressed.height,
        altText: alt,
      });
      createdBySrc.set(src, asset);
      newAssets.push(asset);
    }

    const parentFig = img.closest('figure[data-rw-block]');
    if (parentFig) {
      parentFig.setAttribute('data-media-id', asset.id);
      parentFig.setAttribute('data-media-kind', 'photo');
      img.setAttribute('data-media-id', asset.id);
      img.setAttribute('src', `rwmedia://${asset.id}`);
    } else {
      const fig = document.createElement('figure');
      fig.className = 'rw-block rw-photo-center';
      fig.setAttribute('data-rw-block', 'photo-center');
      fig.setAttribute('data-media-id', asset.id);
      fig.setAttribute('data-media-kind', 'photo');
      fig.setAttribute('contenteditable', 'false');

      const newImg = document.createElement('img');
      newImg.setAttribute('src', `rwmedia://${asset.id}`);
      newImg.setAttribute('data-media-id', asset.id);
      newImg.setAttribute(
        'alt',
        (img.getAttribute('alt') || asset.alt_text || 'Article photo').slice(0, 200)
      );
      newImg.setAttribute('referrerpolicy', 'no-referrer');
      fig.appendChild(newImg);
      img.replaceWith(fig);
    }
  }

  return { dehydratedHtml: container.innerHTML, newAssets };
}

// Stored media references are identifiers, not browser-loadable URLs.
export function getMediaReferenceId(src?: string | null): string | undefined {
  return /^rwmedia:\/\/([a-zA-Z0-9_-]{1,128})$/i.exec(src || '')?.[1];
}

// Only return actual photo URLs. Never use another asset as a substitute for a missing ID.
export function resolveArticleImageSrc(
  src: string | null | undefined,
  mediaAssets: MediaAsset[] = []
): string | null {
  if (!src) return null;
  const mediaId = getMediaReferenceId(src);
  const asset = mediaId ? mediaAssets.find((m) => m.id === mediaId) : undefined;
  if (mediaId && (!asset || asset.kind === 'video' || asset.mime_type === 'video/youtube')) {
    return null;
  }
  const resolved = resolveNewsroomAssetUrl(mediaId ? asset?.data_url : src);
  if (!resolved) return null;
  // Values read from Firestore must remain within the permitted image URL schemes.
  return /^(?:https?:\/\/|data:image\/(?:png|jpeg|webp);base64,|\/(?!\/))/i.test(resolved)
    ? resolved
    : null;
}

/**
 * Show a standalone cover only when the same photo is not already rendered in
 * the article body. Compare the hydrated image sources, not captions, alt text
 * or file names: old articles may store Base64, while newer ones use rwmedia IDs.
 * An unresolved body reference must not suppress an otherwise available cover.
 */
export function resolveStandaloneArticleCover(
  cover: string | null | undefined,
  hydratedBody: string,
  mediaAssets: MediaAsset[] = []
): string | null {
  const coverSrc = resolveArticleImageSrc(cover, mediaAssets);
  if (!coverSrc || !hydratedBody || typeof document === 'undefined') return coverSrc;

  // Template content is inert: checking for a duplicate does not load images.
  const template = document.createElement('template');
  template.innerHTML = hydratedBody;
  const comparableUrl = (src: string): string => {
    // Keep data URLs exact and avoid parsing a large Base64 string as a URL.
    if (/^data:/i.test(src)) return src;
    try { return new URL(src, document.baseURI).href; }
    catch { return src; }
  };
  const coverKey = comparableUrl(coverSrc);
  for (const img of Array.from(template.content.querySelectorAll('img[src]'))) {
    // A video poster is not an inline photo, even if it uses the same URL.
    if (img.closest('[data-media-kind="video"], [data-rw-block^="video-"], .rw-video-preview, .rw-video-left, .rw-video-center, .rw-video-right')) continue;
    const src = img.getAttribute('src');
    if (!src || getMediaReferenceId(src)) continue;
    const bodySrc = resolveArticleImageSrc(src);
    if (bodySrc && comparableUrl(bodySrc) === coverKey) return null;
  }
  return coverSrc;
}

/** Resolve stored media references in the original article layout. */
export function hydrateMediaUrlsForDisplay(
  rawHtml: string,
  mediaAssets: MediaAsset[],
  mode: 'editor' | 'published'
): string {
  const clean = sanitizeArticleHtml(rawHtml);
  if (typeof document === 'undefined') return clean;
  const mediaMap = new Map(mediaAssets.map((m) => [m.id, m]));
  const container = document.createElement('div');
  container.innerHTML = clean;

  // Recover photo blocks saved with only rw-photo-* classes. The token itself
  // is sufficient to identify an asset even when data-* attributes were lost.
  container.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    const fig = img.closest('figure');
    const blockType = fig?.getAttribute('data-rw-block') || '';
    const isVideo = blockType.startsWith('video-') ||
      fig?.getAttribute('data-media-kind') === 'video' ||
      Array.from(fig?.classList || []).some((c) => c.startsWith('rw-video-'));
    if (isVideo) return;

    const tokenId = getMediaReferenceId(src);
    const mediaId = tokenId || img.getAttribute('data-media-id') || fig?.getAttribute('data-media-id');
    const resolved = tokenId
      ? resolveArticleImageSrc(src, mediaAssets)
      : !src && mediaId
        ? resolveArticleImageSrc(`rwmedia://${mediaId}`, mediaAssets)
        : resolveArticleImageSrc(src);

    if (resolved) {
      img.setAttribute('src', resolved);
      img.setAttribute('referrerpolicy', 'no-referrer');
    } else if ((/^rwmedia:/i.test(src) || (!src && mediaId)) && mode === 'published') {
      // Do not send an internal URI to the browser or show a raw filename.
      // A subsequent media fetch will re-render this from the original body.
      const placeholder = document.createElement('span');
      placeholder.setAttribute('role', 'img');
      placeholder.setAttribute('aria-label', 'Article image unavailable');
      placeholder.textContent = 'Image unavailable';
      img.replaceWith(placeholder);
      return;
    }

    if (mode === 'editor' && mediaId) {
      // Restore metadata needed for selection, alignment and dehydrate-on-save.
      img.setAttribute('data-media-id', mediaId);
      if (fig) {
        const align = ['left', 'center', 'right'].find((a) => fig.classList.contains(`rw-photo-${a}`));
        if (align && !blockType) fig.setAttribute('data-rw-block', `photo-${align}`);
        if (align || blockType.startsWith('photo-')) {
          fig.setAttribute('data-media-id', mediaId);
          fig.setAttribute('data-media-kind', 'photo');
        }
      }
    }
  });

  container.querySelectorAll('figure[data-rw-block]').forEach((fig) => {
    const blockType = fig.getAttribute('data-rw-block') || '';
    const mediaId = fig.getAttribute('data-media-id') || '';
    const media = mediaMap.get(mediaId);

    if (mode === 'editor') {
      fig.setAttribute('contenteditable', 'false');
    } else {
      fig.removeAttribute('contenteditable');
    }

    if (blockType.startsWith('video-')) {
      const ytId = fig.getAttribute('data-youtube-id') || media?.youtube_id || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
        fig.innerHTML =
          mode === 'editor'
            ? `<div class="rw-video-preview"><img src="https://i.ytimg.com/vi/${ytId}/hqdefault.jpg" alt="YouTube video" referrerpolicy="no-referrer" /><span class="rw-video-badge">YouTube</span></div>`
            : `<div class="rw-video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${ytId}" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
      }
    }
  });

  return container.innerHTML;
}

export function buildMediaBlockHtml(asset: MediaAsset, align: 'left' | 'center' | 'right'): string {
  const isVideo = asset.kind === 'video' || asset.mime_type === 'video/youtube';
  if (isVideo && asset.youtube_id) {
    const safeId = asset.youtube_id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
    const blockClass = `rw-block rw-video-${align}`;
    return `<figure class="${blockClass}" data-rw-block="video-${align}" data-media-id="${asset.id}" data-media-kind="video" data-youtube-id="${safeId}" contenteditable="false"><div class="rw-video-preview"><img src="https://i.ytimg.com/vi/${safeId}/hqdefault.jpg" alt="YouTube video" referrerpolicy="no-referrer" /><span class="rw-video-badge">YouTube</span></div></figure>`;
  }

  const blockClass = `rw-block rw-photo-${align}`;
  const src = asset.data_url || `rwmedia://${asset.id}`;
  const safeAlt = (asset.alt_text || asset.caption || 'Article photo')
    .replace(/["<>]/g, '')
    .slice(0, 200);
  const captionHtml = asset.caption
    ? `<figcaption class="rw-figcaption">${asset.caption.replace(/[<>]/g, '')}</figcaption>`
    : '';
  return `<figure class="${blockClass}" data-rw-block="photo-${align}" data-media-id="${asset.id}" data-media-kind="photo" contenteditable="false"><img src="${src}" data-media-id="${asset.id}" alt="${safeAlt}" referrerpolicy="no-referrer" />${captionHtml}</figure>`;
}

export function stripHtmlToText(html: string): string {
  const clean = sanitizeArticleHtml(html);
  const tmp = typeof document !== 'undefined' ? document.createElement('div') : null;
  if (!tmp) {
    return clean.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  tmp.innerHTML = clean;
  return (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
}

export function extractFirstBodyMediaRef(
  html: string
): { mediaId?: string; src?: string } | null {
  if (!html) return null;
  if (typeof document !== 'undefined') {
    const clean = sanitizeArticleHtml(html);
    const container = document.createElement('div');
    container.innerHTML = clean;
    for (const img of Array.from(container.querySelectorAll('img'))) {
      const fig = img.closest('figure');
      const block = fig?.getAttribute('data-rw-block') || '';
      if (fig?.getAttribute('data-media-kind') === 'video' || block.startsWith('video-') ||
          Array.from(fig?.classList || []).some((c) => c.startsWith('rw-video-'))) continue;
      const src = img.getAttribute('src') || undefined;
      const mediaId = getMediaReferenceId(src) || img.getAttribute('data-media-id') || fig?.getAttribute('data-media-id') || undefined;
      if (src || mediaId) return { mediaId, src };
    }
    return null;
  }
  const idMatch = html.match(/data-media-id=["']([a-zA-Z0-9_-]+)["']/);
  const srcMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (idMatch || srcMatch) {
    return {
      mediaId: getMediaReferenceId(srcMatch?.[1]) || idMatch?.[1],
      src: srcMatch?.[1],
    };
  }
  return null;
}

export function getTrashRemainingDays(trashExpiresAt?: string | null): number | null {
  if (!trashExpiresAt) return null;
  const exp = new Date(trashExpiresAt).getTime();
  if (Number.isNaN(exp)) return null;
  const diff = exp - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function formatUserFacingError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.replace(/^CONFLICT:\s*/, '').trim();
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          const scope = parsed.path
            ? ` (${parsed.operationType || 'write'} on ${parsed.path})`
            : '';
          return `Missing or insufficient permissions for this action${scope}. Refresh the page and verify your account role.`;
        }
        return parsed.error;
      }
    } catch {
      // Fall through to raw message
    }
  }
  return raw;
}

export function countWords(html: string): number {
  const text = stripHtmlToText(html);
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

export function createSlug(headline: string, idSuffix?: string): string {
  const base = headline
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90)
    .replace(/^-+|-+$/g, '');
  const cleanBase = base.length >= 3 ? base : 'rwanda-in-story';
  const rawSuffix = (idSuffix || Math.random().toString(36).slice(2, 7))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8);
  const suffix = rawSuffix || 'story1';
  return `${cleanBase}-${suffix}`.slice(0, 150);
}

export function normalizeKeyword(kw: string): string {
  return kw.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
}

export function getStatusLabel(status: ArticleStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'pending_review':
      return 'Pending Review';
    case 'revision_required':
      return 'Revision Required';
    case 'unpublished':
      return 'Unpublished';
    case 'published':
      return 'Published';
  }
}

export function getPriorityLabel(priority: ArticlePriority): string {
  switch (priority) {
    case 'normal':
      return 'Normal';
    case 'important':
      return 'Important';
    case 'headline':
      return 'Headline';
  }
}

const dynamicCategoryNames: Record<string, string> = {
  common: 'Common',
  sports: 'Sports',
  life: 'Life',
  culture: 'Culture',
  people: 'People',
};

export function setDynamicCategories(categories: Category[]): void {
  for (const key of Object.keys(dynamicCategoryNames)) {
    delete dynamicCategoryNames[key];
  }
  for (const cat of categories) {
    dynamicCategoryNames[cat.slug] = cat.name;
  }
}

export function getCategoryLabel(slug: CategorySlug, categories?: Category[]): string {
  if (categories && categories.length > 0) {
    const found = categories.find((c) => c.slug === slug || c.id === slug);
    if (found) return found.name;
  }
  if (dynamicCategoryNames[slug]) {
    return dynamicCategoryNames[slug];
  }
  if (!slug) return 'News';
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function resolveAuthorName(
  authorId: string,
  fallbackSnapshot: string,
  authorNames?: Record<string, string>,
  currentUser?: { id: string; display_name: string } | null,
  articleId?: string
): string {
  if (articleId && articleId.startsWith('seed_')) {
    return fallbackSnapshot;
  }
  if (currentUser && currentUser.id === authorId && currentUser.display_name.trim()) {
    return currentUser.display_name;
  }
  if (authorId && authorNames && authorNames[authorId]) {
    return authorNames[authorId];
  }
  return fallbackSnapshot;
}

export function resolveAuthorAvatar(
  authorId: string,
  fallbackPhotoUrl?: string | null,
  authorAvatars?: Record<string, string | null>,
  currentUser?: { id: string; photo_url?: string | null } | null,
  articleId?: string
): string | null {
  if (articleId && articleId.startsWith('seed_')) {
    return null;
  }
  if (currentUser && currentUser.id === authorId && currentUser.photo_url !== undefined) {
    return currentUser.photo_url || null;
  }
  if (authorId && authorAvatars && Object.prototype.hasOwnProperty.call(authorAvatars, authorId)) {
    return authorAvatars[authorId] || null;
  }
  return fallbackPhotoUrl || null;
}

export function detectDeviceType(): 'mobile' | 'desktop' | 'tablet' | 'unknown' {
  if (typeof window === 'undefined') return 'unknown';
  const ua = navigator.userAgent.toLowerCase();
  const width = window.innerWidth;
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua) || width < 768) {
    return 'mobile';
  }
  if (width >= 768) return 'desktop';
  return 'unknown';
}

export async function compressImageDataUrl(dataUrl: string): Promise<{
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png';
  byteSize: number;
  width: number;
  height: number;
}> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode pasted image.'));
    el.src = dataUrl;
  });

  const maxWidth = 960;
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image processing unavailable.');

  ctx.drawImage(img, 0, 0, width, height);

  let outUrl = canvas.toDataURL('image/webp', 0.8);
  let mimeType: 'image/webp' | 'image/jpeg' | 'image/png' = 'image/webp';
  if (!outUrl.startsWith('data:image/webp') || outUrl.length > 360000) {
    outUrl = canvas.toDataURL('image/jpeg', 0.76);
    mimeType = 'image/jpeg';
  }
  if (outUrl.length > 380000) {
    outUrl = canvas.toDataURL('image/jpeg', 0.58);
  }
  if (outUrl.length > 395000) {
    throw new Error('Compressed image still exceeds storage size limit. Try a smaller photo.');
  }

  return {
    dataUrl: outUrl,
    mimeType,
    byteSize: Math.round((outUrl.length * 3) / 4),
    width,
    height,
  };
}

export async function compressAndStripExifImage(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png';
  byteSize: number;
  width: number;
  height: number;
}> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];
  if (file.type && !allowed.includes(file.type) && !file.type.startsWith('image/')) {
    throw new Error('Unsupported file format. Please choose JPG, PNG, or WebP.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image exceeds 10MB limit.');
  }

  onProgress?.(20);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image.'));
      el.src = objectUrl;
    });

    onProgress?.(55);

    const maxWidth = 960;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processing unavailable.');

    ctx.drawImage(img, 0, 0, width, height);
    onProgress?.(80);

    let dataUrl = canvas.toDataURL('image/webp', 0.8);
    let mimeType: 'image/webp' | 'image/jpeg' | 'image/png' = 'image/webp';
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 360000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.76);
      mimeType = 'image/jpeg';
    }
    if (dataUrl.length > 380000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.58);
    }
    if (dataUrl.length > 395000) {
      throw new Error('Compressed image still exceeds storage size limit. Try a smaller photo.');
    }

    onProgress?.(100);
    return {
      dataUrl,
      mimeType,
      byteSize: Math.round((dataUrl.length * 3) / 4),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressAvatarImage(file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Unsupported file format. Please choose JPG, PNG, or WebP.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image exceeds 10MB limit.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image.'));
      el.src = objectUrl;
    });

    const targetSize = 160;
    const minDim = Math.max(1, Math.min(img.width, img.height));
    const sx = Math.max(0, Math.floor((img.width - minDim) / 2));
    const sy = Math.max(0, Math.floor((img.height - minDim) / 2));

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processing unavailable.');

    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 45000) {
      dataUrl = canvas.toDataURL('image/webp', 0.65);
    }
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 45000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    if (dataUrl.length > 45000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.58);
    }
    if (dataUrl.length > 55000) {
      throw new Error('Compressed thumbnail still exceeds storage limit. Try a smaller photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
