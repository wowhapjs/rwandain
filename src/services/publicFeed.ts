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

// The payload stores encoded image strings, so the budget counts Base64 characters
// (not decoded binary bytes). External image URLs remain URLs without extra DB reads.
export interface ImageBudget { width: number; maxBytes: number; quality: number }
const AVATAR: ImageBudget = {width:96,maxBytes:5000,quality:.75};
const HERO: ImageBudget = {width:960,maxBytes:180000,quality:.86};
const IMPORTANT: ImageBudget = {width:640,maxBytes:65000,quality:.82};
const NORMAL: ImageBudget = {width:400,maxBytes:28000,quality:.78};
const bytes = (value: string) => new TextEncoder().encode(value).length;
export async function smallPublicImage(value: string | null | undefined, budget: ImageBudget = AVATAR): Promise<string | null> {
  const src = imageUrl(value);
  if (!src || budget.maxBytes <= 0) return null;
  if (!src.startsWith('data:')) return bytes(JSON.stringify(src)) <= budget.maxBytes ? src : null;
  const img = new Image();
  try {
    await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error('Invalid image'));img.src=src;});
    const originalWidth=img.naturalWidth,originalHeight=img.naturalHeight;
    if(!originalWidth||!originalHeight)return null;
    // Keep a small source intact if it is already within the requested bounds.
    if(originalWidth<=budget.width && bytes(JSON.stringify(src))<=budget.maxBytes)return src;
    const canvas=document.createElement('canvas');
    const widths=[budget.width,Math.round(budget.width*.8),Math.round(budget.width*.6),Math.round(budget.width*.4),160,96,64]
      .filter((w,i,all)=>w>0&&w<=budget.width&&all.indexOf(w)===i);
    for(const width of widths){
      const scale=Math.min(1,width/originalWidth,1440/originalHeight);
      canvas.width=Math.max(1,Math.round(originalWidth*scale));canvas.height=Math.max(1,Math.round(originalHeight*scale));
      const ctx=canvas.getContext('2d');if(!ctx)return null;ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const quality of [budget.quality,.72,.60,.48,.35]){
        const result=canvas.toDataURL('image/webp',quality);
        if(bytes(JSON.stringify(result))<=budget.maxBytes && imageUrl(result))return result;
      }
    }
  } catch { /* A corrupt or unencodable image must not take down the whole feed. */ }
  return null;
}

export async function buildFeedPayload(
  bundle: PublicBundle,
  thumbnail: typeof smallPublicImage = smallPublicImage,
): Promise<string> {
  const articles: Article[] = [];
  const sources = new Map<string,string|null>();
  for (const a of bundle.articles) {
    if (a.status !== 'published' || a.is_deleted) continue;
    sources.set(a.id,imageUrl(a.featured_image_url) || imageUrl(a.list_thumbnail_url) || imageUrl(extractFirstBodyMediaRef(a.body)?.src));
    articles.push({
      id: a.id, author_id: a.author_id, category_id: a.category_id, slug: a.slug,
      headline: a.headline, subtitle: a.subtitle ?? null, body: '',
      search_text: stripHtmlToText(a.body), feed_summary: true,
      author_name_snapshot: a.author_name_snapshot, status: 'published', priority: a.priority,
      headline_promoted_at: a.headline_promoted_at ?? null,
      content_version: a.content_version, row_version: a.row_version,
      featured_image_url: null, list_thumbnail_url: null,
      featured_image_alt: a.featured_image_alt ?? null,
      keywords: a.keywords, created_at: a.created_at, updated_at: a.updated_at,
      published_at: a.published_at ?? null, is_deleted: false,
    });
  }
  const names: Record<string, string> = Object.create(null);
  const avatars: Record<string, string | null> = Object.create(null);
  for (const uid of new Set(articles.map(a => a.author_id))) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) continue;
    if (Object.prototype.hasOwnProperty.call(bundle.names, uid)) names[uid] = bundle.names[uid];
    if (Object.prototype.hasOwnProperty.call(bundle.avatars, uid)) avatars[uid] = null;
  }
  const categories = bundle.categories.map(c => ({id:c.id,name:c.name,slug:c.slug,sort_order:c.sort_order,updated_at:c.updated_at}));
  const pack=()=>JSON.stringify({articles,categories,names,avatars});
  let remaining=FEED_MAX_BYTES-bytes(pack());
  if(remaining<0)throw new Error('Public feed text exceeds 750 KB. Keep the legacy reader until the feed is sharded.');
  // Exactly the same hero/order selection as HomeView, independent of photo availability.
  const headlines=articles.filter(a=>a.priority==='headline').sort((a,b)=>
    new Date(b.headline_promoted_at||b.published_at||b.updated_at).getTime()-new Date(a.headline_promoted_at||a.published_at||a.updated_at).getTime());
  const hero=headlines[0]||articles.find(a=>a.priority==='important')||articles[0];
  const prioritized=[...headlines.filter(a=>a!==hero),...articles.filter(a=>a!==hero&&a.priority==='important')];
  const ordered=[...(hero?[hero]:[]),...prioritized,...articles.filter(a=>a!==hero&&!prioritized.includes(a))].filter(a=>sources.get(a.id));
  for(let i=0;i<ordered.length;i++){
    const article=ordered[i];const preset=article===hero?HERO:prioritized.includes(article)?IMPORTANT:NORMAL;
    const left=ordered.length-i-1;
    // Preserve small images for later articles even with a crowded feed. Hero gets first allocation.
    const reserve=Math.min(left*3500,Math.floor(remaining*.65));
    const budget=Math.max(0,Math.min(preset.maxBytes,remaining-reserve));
    const value=await thumbnail(sources.get(article.id),{...preset,maxBytes:budget});
    const cost=value?bytes(JSON.stringify(value))-4:0;
    if(value && cost<=remaining && cost<=budget){article.list_thumbnail_url=value;remaining-=cost;}
  }
  for(const uid of Object.keys(avatars)){
    const value=await thumbnail(bundle.avatars[uid],{...AVATAR,maxBytes:Math.max(0,Math.min(AVATAR.maxBytes,remaining))});
    const cost=value?bytes(JSON.stringify(value))-4:0;
    if(value&&cost<=remaining){avatars[uid]=value;remaining-=cost;}
  }
  const payload=pack();
  if(bytes(payload)>FEED_MAX_BYTES)throw new Error('Public feed exceeds 750 KB. Keep the legacy reader until the feed is sharded.');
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
