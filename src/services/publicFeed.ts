import type { Article, Category } from '../types';
import { extractFirstBodyMediaRef, resolveArticleImageSrc, stripHtmlToText } from '../utils/formatting';

export const FEED_VERSION = 1;
// Leave substantial space for document metadata and UTF-8 encoding overhead.
export const FEED_MAX_BYTES = 750_000;
export interface PublicBundle {
  articles: Article[];
  categories: Category[];
  names: Record<string, string>;
  avatars: Record<string, string | null>;
  source: 'feed' | 'legacy';
}

function imageUrl(value: string | null | undefined): string | null {
  return resolveArticleImageSrc(value);
}

// Compress only already-local image data. External URLs are not fetched by the builder.
export async function smallPublicImage(value: string | null | undefined): Promise<string | null> {
  const src = imageUrl(value);
  if (!src || !src.startsWith('data:') || src.length <= 3500) return src;
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('A public thumbnail could not be decoded.'));
    img.src = src;
  });
  for (const width of [192, 144, 96, 64]) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, width / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Thumbnail encoding unavailable.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/webp', 0.5);
    if (result.length <= 3500 && imageUrl(result)) return result;
  }
  throw new Error('A public thumbnail exceeds the feed budget.');
}

export async function buildFeedPayload(
  bundle: PublicBundle,
  thumbnail: typeof smallPublicImage = smallPublicImage,
): Promise<string> {
  const articles: Article[] = [];
  for (const a of bundle.articles) {
    if (a.status !== 'published' || a.is_deleted) continue;
    const src = imageUrl(a.featured_image_url) || imageUrl(a.list_thumbnail_url) ||
      imageUrl(extractFirstBodyMediaRef(a.body)?.src);
    // Never serialize the full source article object or the original Base64 photo.
    // Search text retains full existing search semantics; detail always reads the source.
    articles.push({
      id: a.id, author_id: a.author_id, category_id: a.category_id, slug: a.slug,
      headline: a.headline, subtitle: a.subtitle ?? null, body: '',
      search_text: stripHtmlToText(a.body), feed_summary: true,
      author_name_snapshot: a.author_name_snapshot, status: 'published', priority: a.priority,
      headline_promoted_at: a.headline_promoted_at ?? null,
      content_version: a.content_version, row_version: a.row_version,
      featured_image_url: null, list_thumbnail_url: await thumbnail(src),
      featured_image_alt: a.featured_image_alt ?? null,
      keywords: a.keywords, created_at: a.created_at, updated_at: a.updated_at,
      published_at: a.published_at ?? null, is_deleted: false,
    });
  }
  const names: Record<string, string> = Object.create(null);
  const avatars: Record<string, string | null> = Object.create(null);
  // Limit author metadata to authors visible in the feed. Other comments use their snapshots.
  for (const uid of new Set(articles.map(a => a.author_id))) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) continue;
    if (Object.prototype.hasOwnProperty.call(bundle.names, uid)) names[uid] = bundle.names[uid];
    if (Object.prototype.hasOwnProperty.call(bundle.avatars, uid)) avatars[uid] = await thumbnail(bundle.avatars[uid]);
  }
  const categories = bundle.categories.map(c => ({id:c.id,name:c.name,slug:c.slug,sort_order:c.sort_order,updated_at:c.updated_at}));
  const payload = JSON.stringify({articles, categories, names, avatars});
  if (new TextEncoder().encode(payload).length > FEED_MAX_BYTES) {
    throw new Error('Public feed exceeds 750 KB. Keep the legacy reader until the feed is sharded.');
  }
  return payload;
}

export function parseFeedPayload(value: unknown): PublicBundle | null {
  if (typeof value !== 'string' || new TextEncoder().encode(value).length > FEED_MAX_BYTES) return null;
  try {
    const b = JSON.parse(value);
    if (!b || !Array.isArray(b.articles) || b.articles.length > 120 || !Array.isArray(b.categories) ||
        !b.names || typeof b.names !== 'object' || Array.isArray(b.names) ||
        !b.avatars || typeof b.avatars !== 'object' || Array.isArray(b.avatars)) return null;
    if (b.articles.some((a: Article) => !a || a.status !== 'published' || a.is_deleted !== false ||
        a.feed_summary !== true || a.body !== '' || typeof a.id !== 'string' || typeof a.slug !== 'string' ||
        typeof a.headline !== 'string' || typeof a.search_text !== 'string' || !Array.isArray(a.keywords))) return null;
    return { articles: b.articles, categories: b.categories, names: b.names, avatars: b.avatars, source: 'feed' };
  } catch { return null; }
}
