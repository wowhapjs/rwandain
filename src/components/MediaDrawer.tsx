import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, ImagePlus, Image as ImageIcon, PlaySquare, X } from 'lucide-react';
import { MediaAlignment, MediaAsset } from '../types';
import { computeDrawerViewport } from '../utils/editorMedia';

function AlignIcon({
  align,
  active,
}: {
  align: MediaAlignment;
  active: boolean;
}) {
  const color = active ? '#111111' : '#8C8C8C';

  if (align === 'left') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="2.5" y="4" width="9" height="9" rx="1" stroke={color} strokeWidth="1.8" />
        <path
          d="M14 6.2H21.5M14 10.5H21.5M2.5 16.2H21.5M2.5 20H18"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (align === 'center') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3 4.2H21" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <rect x="4.5" y="7.2" width="15" height="9.6" rx="1" fill={color} />
        <path d="M3 19.8H21" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="12.5" y="4" width="9" height="9" rx="1" stroke={color} strokeWidth="1.8" />
      <path
        d="M2.5 6.2H10M2.5 10.5H10M2.5 16.2H21.5M6 20H21.5"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface MediaDrawerProps {
  open: boolean;
  tab: 'photos' | 'videos';
  assets: MediaAsset[];
  selectedMediaId: string | null;
  coverImageUrl: string;
  coverMediaId: string | null;
  uploadState: 'idle' | 'uploading' | 'ready' | 'failed';
  uploadProgress: number;
  uploadError?: string | null;
  locked: boolean;
  onCaptureCursor: () => void;
  onToggleOpen: () => void;
  onChangeTab: (tab: 'photos' | 'videos') => void;
  onSelectCard: (mediaId: string) => void;
  onUploadFiles: (files: FileList) => Promise<void>;
  onAddYouTubeUrl: (url: string) => Promise<void>;
  onInsertMedia: (asset: MediaAsset, align: MediaAlignment) => void;
  onDeleteAttachment: (asset: MediaAsset) => Promise<void>;
}

export function MediaDrawer({
  open,
  tab,
  assets,
  selectedMediaId,
  coverImageUrl,
  coverMediaId,
  uploadState,
  uploadProgress,
  uploadError,
  locked,
  onCaptureCursor,
  onToggleOpen,
  onChangeTab,
  onSelectCard,
  onUploadFiles,
  onAddYouTubeUrl,
  onInsertMedia,
  onDeleteAttachment,
}: MediaDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ytInput, setYtInput] = useState('');
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytBusy, setYtBusy] = useState(false);

  const [viewport, setViewport] = useState({top:56,height:0,right:0});
  useEffect(()=>{
    const vv=window.visualViewport;
    const update=()=>{
      setViewport(computeDrawerViewport(window.innerWidth,window.innerHeight,vv??null));
    };
    update();vv?.addEventListener('resize',update);vv?.addEventListener('scroll',update);window.addEventListener('resize',update);window.addEventListener('scroll',update,{passive:true});
    return()=>{vv?.removeEventListener('resize',update);vv?.removeEventListener('scroll',update);window.removeEventListener('resize',update);window.removeEventListener('scroll',update);};
  },[]);
  const photoAssets = assets.filter((a) => a.kind !== 'video' && a.mime_type !== 'video/youtube');
  const videoAssets = assets.filter((a) => a.kind === 'video' || a.mime_type === 'video/youtube');
  const visibleAssets = tab === 'photos' ? photoAssets : videoAssets;

  const handleAddVideo = async () => {
    setYtError(null);
    if (!ytInput.trim()) {
      setYtError('Paste a YouTube link first.');
      return;
    }
    setYtBusy(true);
    try {
      await onAddYouTubeUrl(ytInput);
      setYtInput('');
    } catch (err) {
      setYtError(err instanceof Error ? err.message : 'Invalid YouTube link.');
    } finally {
      setYtBusy(false);
    }
  };

  return createPortal(
    <div
      style={{top:viewport.top,height:viewport.height||'calc(100dvh - 112px)',right:viewport.right}}
      data-no-swipe="true"
      className={`fixed z-30 flex items-center pointer-events-none transition-transform duration-200 ease-out ${
        open ? 'translate-x-0' : 'translate-x-[300px]'
      }`}
    >
      {/* Right Edge Drawer Handle: 28x32 visual inside >=44x44 touch target */}
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          onCaptureCursor();
        }}
        onClick={onToggleOpen}
        aria-label={open ? 'Close media drawer' : 'Open media drawer'}
        aria-expanded={open}
        className="pointer-events-auto min-w-[44px] min-h-[44px] flex items-center justify-end focus:outline-none"
      >
        <span className="w-[40px] h-[44px] bg-[#5684FF] text-white rounded-l-md shadow-md flex items-center justify-center">
          {open ? <ChevronRight className="w-4 h-4" /> : <ImagePlus className="w-5 h-5" />}
        </span>
      </button>

      {/* 300px Slide-In Panel */}
      <aside
        aria-label="Article Media Drawer"
        className="pointer-events-auto w-[300px] h-full bg-white border-l border-gray-200 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="p-6 flex-1 overflow-y-auto space-y-5">
          {/* Top Tools: ONLY Photos and Videos (56x68px touch targets, 24x24px icons) */}
          <div className="flex items-center gap-3 border-b border-gray-200 pb-4">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onCaptureCursor();
              }}
              onClick={() => onChangeTab('photos')}
              className={`w-[56px] h-[68px] rounded-xl flex flex-col items-center justify-center gap-1.5 border transition-colors ${
                tab === 'photos'
                  ? 'border-[#5A78F0] bg-blue-50/60 text-[#202B33]'
                  : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300'
              }`}
            >
              <ImageIcon className="w-6 h-6" />
              <span className="text-[11px] font-bold">Photos</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onCaptureCursor();
              }}
              onClick={() => onChangeTab('videos')}
              className={`w-[56px] h-[68px] rounded-xl flex flex-col items-center justify-center gap-1.5 border transition-colors ${
                tab === 'videos'
                  ? 'border-[#5A78F0] bg-blue-50/60 text-[#202B33]'
                  : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300'
              }`}
            >
              <PlaySquare className="w-6 h-6" />
              <span className="text-[11px] font-bold">Videos</span>
            </button>
          </div>

          {/* Photos Tab Controls */}
          {tab === 'photos' ? (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void onUploadFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                disabled={locked || uploadState === 'uploading'}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onCaptureCursor();
                }}
                onClick={() => fileInputRef.current?.click()}
                className="w-[252px] h-[44px] rounded-lg bg-[#5684FF] text-white text-sm font-bold hover:opacity-95 disabled:opacity-50 flex items-center justify-center"
              >
                {uploadState === 'uploading'
                  ? `Uploading (${uploadProgress}%)...`
                  : 'Upload Photos'}
              </button>

              {uploadError && (
                <p role="alert" className="text-xs text-red-700 leading-snug">
                  {uploadError}
                </p>
              )}
            </div>
          ) : (
            /* Videos Tab Controls: YouTube link only */
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  disabled={locked || ytBusy}
                  value={ytInput}
                  onChange={(e) => {
                    setYtInput(e.target.value);
                    setYtError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddVideo();
                    }
                  }}
                  placeholder="YouTube URL"
                  aria-label="YouTube video URL"
                  className="w-[174px] h-[44px] px-2.5 rounded-lg border border-gray-300 text-xs text-[#202B33] focus:outline-none focus:border-[#5A78F0]"
                />
                <button
                  type="button"
                  disabled={locked || ytBusy}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onCaptureCursor();
                  }}
                  onClick={() => void handleAddVideo()}
                  className="w-[72px] h-[44px] rounded-lg bg-[#202B33] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {ytBusy ? '...' : 'Add'}
                </button>
              </div>
              {ytError && (
                <p role="alert" className="text-xs text-red-700 leading-snug">
                  {ytError}
                </p>
              )}
            </div>
          )}

          {/* Article-Scoped Attachment Cards (80x84px) */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-gray-500 tabular-nums">
              {tab === 'photos' ? `Photos (${photoAssets.length})` : `Videos (${videoAssets.length})`}
            </p>

            {visibleAssets.length === 0 ? (
              <p className="text-xs text-gray-400 py-4">
                {tab === 'photos'
                  ? 'No photos attached to this article yet.'
                  : 'No YouTube videos added to this article yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {visibleAssets.map((asset) => {
                  const isSelected = selectedMediaId === asset.id;
                  const isPhoto = asset.kind !== 'video' && asset.mime_type !== 'video/youtube';
                  const thumb = isPhoto ? asset.data_url : asset.thumbnail_url;
                  const isCover = isPhoto && (coverMediaId ? coverMediaId === asset.id : Boolean(asset.data_url && coverImageUrl === asset.data_url));

                  return (
                    <div
                      key={asset.id}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onCaptureCursor();
                      }}
                      role="button" tabIndex={locked ? -1 : 0}
                      aria-label={isPhoto ? `Select photo ${asset.alt_text || asset.id} as cover` : `Select video ${asset.id}`}
                      onKeyDown={e=>{if(!locked && e.target===e.currentTarget && (e.key==='Enter'||e.key===' ')){e.preventDefault();onSelectCard(asset.id);}}}
                      onClick={() => {if(!locked)onSelectCard(asset.id);}}
                      className={`relative w-[80px] h-[84px] rounded-md overflow-hidden bg-white border-2 transition-colors flex flex-col cursor-pointer ${
                        isSelected ? 'border-[#5A78F0]' : 'border-gray-200 hover:border-[#5A78F0]/60'
                      }`}
                    >
                      {/* Thumbnail Area: 80x56px */}
                      <div className="relative w-full h-[56px] bg-gray-100 shrink-0 overflow-hidden">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={asset.alt_text || 'Attachment'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}

                        {isCover && (
                          <span className="absolute top-0.5 left-0.5 px-1.5 py-0.5 text-[9px] font-extrabold rounded-sm bg-[#5684FF] text-white">Cover ✓</span>
                        )}

                        {!locked && !asset.is_published && (isSelected || !isPhoto) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onDeleteAttachment(asset);
                            }}
                            aria-label="Remove attachment"
                            className="absolute top-0.5 right-0.5 w-4 h-4 bg-black/70 text-white rounded-xs flex items-center justify-center hover:bg-red-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Bottom Alignment Bar: 80x28px, 3 equal SVG buttons (~26.6x28px) */}
                      <div className="w-full h-[28px] bg-white border-t border-gray-200 grid grid-cols-3 divide-x divide-gray-200">
                        {(['left', 'center', 'right'] as MediaAlignment[]).map((align) => (
                          <button
                            key={align}
                            type="button"
                            disabled={locked}
                            aria-label={`Insert ${align} aligned`}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              onCaptureCursor();
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onInsertMedia(asset, align);
                            }}
                            className="h-[28px] flex items-center justify-center bg-white hover:bg-blue-50 active:bg-blue-100 disabled:opacity-40"
                          >
                            <AlignIcon
                              align={align}
                              active={isSelected && align === 'center'}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>,
    document.body
  );
}
