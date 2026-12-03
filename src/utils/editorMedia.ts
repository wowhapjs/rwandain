import type { MediaAsset } from '../types';
import { buildMediaBlockHtml, dehydrateMediaUrlsForStorage } from './formatting';

export const MEDIA_BLOCK = 'figure[data-rw-block], figure.rw-photo-left, figure.rw-photo-center, figure.rw-photo-right';
export const isPhoto = (asset: MediaAsset) => asset.kind !== 'video' && asset.mime_type !== 'video/youtube';
export function mediaId(block: Element): string | null {
  return block.getAttribute('data-media-id') || block.querySelector('img')?.getAttribute('data-media-id') || null;
}
export function readPhotoText(block: Element) {
  const fig = block.querySelector('figcaption');
  return { caption: (fig?.querySelector('.rw-caption-text')?.textContent ?? fig?.textContent ?? '').slice(0,240),
    credit: (fig?.querySelector('.rw-credit-text')?.textContent ?? '').slice(0,120) };
}
export function writePhotoText(block: Element, caption: string, credit: string) {
  let fig = block.querySelector('figcaption');
  if (!fig) { fig = document.createElement('figcaption'); block.appendChild(fig); }
  fig.className = 'rw-figcaption';
  fig.replaceChildren();
  for (const [cls,value] of [['rw-caption-text',caption.slice(0,240)],['rw-credit-text',credit.slice(0,120)]]) {
    const span=document.createElement('span'); span.className=cls; span.textContent=value; fig.appendChild(span);
  }
}
// Editor-only input elements are never serialized into article HTML.
export function decorateEditorMedia(root: ParentNode, assets: MediaAsset[], locked: boolean) {
  for (const block of root.querySelectorAll<HTMLElement>(MEDIA_BLOCK)) {
    if (block.querySelector('.rw-editor-controls')) continue;
    if (locked) continue;
    const asset=assets.find(a=>a.id===mediaId(block));
    const video=block.getAttribute('data-rw-block')?.startsWith('video-') || block.getAttribute('data-media-kind')==='video';
    const controls=document.createElement('div'); controls.className='rw-editor-controls'; controls.contentEditable='false';
    if (!video) {
      const existing=readPhotoText(block);
      const hasCanonical=!!block.querySelector('.rw-caption-text');
      const caption=hasCanonical ? existing.caption : existing.caption || asset?.caption || '';
      const credit=hasCanonical ? existing.credit : asset?.credit || '';
      writePhotoText(block,caption,credit);
      for (const [kind,value,max] of [['caption',caption,240],['credit',credit,120]] as const) {
        const label=document.createElement('label'); label.textContent=kind==='caption'?'Caption':'Photo credit';
        const input=document.createElement('input'); input.type='text'; input.className='rw-editor-photo-input';
        input.dataset.photoField=kind; input.value=value; input.maxLength=max; input.placeholder=kind==='caption'?'Add a caption…':'Photographer / source';
        label.appendChild(input); controls.appendChild(label);
      }
    }
    const remove=document.createElement('button'); remove.type='button'; remove.className='rw-editor-remove';
    remove.textContent='Remove from story'; remove.setAttribute('aria-label','Remove media from story'); controls.appendChild(remove);
    block.appendChild(controls);
  }
}
export function serializeEditorBody(root: HTMLElement): string {
  const clone=root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.rw-editor-controls').forEach(el=>el.remove());
  clone.querySelectorAll('[data-selected]').forEach(el=>el.removeAttribute('data-selected'));
  clone.querySelectorAll('figcaption').forEach(fig=>{if(!fig.textContent?.trim()&&!fig.querySelector('.rw-caption-text'))fig.remove();});
  return dehydrateMediaUrlsForStorage(clone.innerHTML);
}
export function findPhotoBlock(root: ParentNode | null, id: string | null | undefined): HTMLElement | undefined {
  if (!root || !id) return undefined;
  return Array.from(root.querySelectorAll<HTMLElement>(MEDIA_BLOCK)).find(b=>mediaId(b)===id && !b.getAttribute('data-rw-block')?.startsWith('video-'));
}
// Insert at a saved caret, split the containing paragraph when necessary, never
// delete selected prose, and insert all images in one ordered DOM operation.
export function insertMediaBatch(root: HTMLElement, range: Range | null, assets: MediaAsset[], align: 'left'|'center'|'right'='center'): Range | null {
  if (!assets.length) return null;
  const r=range && root.contains(range.commonAncestorContainer) ? range.cloneRange() : document.createRange();
  if (!range || !root.contains(range.commonAncestorContainer)) {r.selectNodeContents(root);r.collapse(false);} else r.collapse(true);
  const fragment=document.createDocumentFragment();
  for(const asset of assets){const t=document.createElement('template');t.innerHTML=buildMediaBlockHtml(asset,align);if(t.content.firstElementChild)fragment.appendChild(t.content.firstElementChild);}
  const spacer=document.createElement('p');spacer.appendChild(document.createElement('br'));fragment.appendChild(spacer);
  const anchor=r.startContainer.nodeType===Node.ELEMENT_NODE ? r.startContainer as Element : r.startContainer.parentElement;
  const media=anchor?.closest(MEDIA_BLOCK);
  if(media && root.contains(media)){media.after(fragment);}
  else {
    let top: Node=r.startContainer;
    while(top.parentNode && top.parentNode!==root && top!==root)top=top.parentNode;
    if(top===root)r.insertNode(fragment);
    else if(top instanceof HTMLElement && /^(P|DIV|H2|BLOCKQUOTE|UL|OL)$/.test(top.tagName)){
      const tail=document.createRange();tail.selectNodeContents(top);tail.setStart(r.startContainer,r.startOffset);
      const rest=tail.extractContents();const after=top.cloneNode(false) as HTMLElement;after.appendChild(rest);
      top.parentNode!.insertBefore(fragment,top.nextSibling);if(after.textContent?.trim() || after.querySelector('img,figure,br'))spacer.after(after);
      if(!top.textContent?.trim()&&!top.querySelector('img,figure,br'))top.remove();
    } else if(top.nodeType===Node.TEXT_NODE && top.parentNode===root){r.insertNode(fragment);} else if(top.parentNode===root){top.parentNode!.insertBefore(fragment,top.nextSibling);} else r.insertNode(fragment);
  }
  const next=document.createRange();next.setStart(spacer,0);next.collapse(true);return next;
}
export function removeMediaBlock(root:HTMLElement,block:HTMLElement):Range|null{
  if(!root.contains(block))return null;
  const p=document.createElement('p');p.appendChild(document.createElement('br'));block.replaceWith(p);
  const r=document.createRange();r.setStart(p,0);r.collapse(true);return r;
}

// Coordinates are relative to the layout viewport; visualViewport offsets
// account for scrolling/panning and mobile keyboards.
export function computeDrawerViewport(layoutWidth:number,layoutHeight:number,visible:{width:number;height:number;offsetTop:number;offsetLeft:number}|null) {
  const height=visible?.height ?? layoutHeight;
  const top=visible?.offsetTop ?? 0;
  const keyboard=height < layoutHeight-120;
  const margin=Math.min(keyboard?8:56,Math.max(0,(height-44)/2));
  return {top:top+margin,height:Math.max(44,height-margin*2),right:Math.max(0,layoutWidth-(visible?.offsetLeft??0)-(visible?.width??layoutWidth))};
}
