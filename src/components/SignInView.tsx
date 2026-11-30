import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Edit3,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { UserProfile } from '../types';
import { compressAvatarImage } from '../utils/formatting';
import { AuthorAvatar, RwandaInLogo } from './BrandMark';

interface SignInViewProps {
  currentUser: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  onSignInGoogle: () => Promise<void>;
  onRefreshRole: () => Promise<void>;
  onUpdateDisplayName: (newName: string) => Promise<void>;
  onUpdatePhoto: (photoUrl: string | null) => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackHome: () => void;
  onOpenCms: () => void;
}

export function SignInView({
  currentUser,
  authLoading,
  authError,
  onSignInGoogle,
  onRefreshRole,
  onUpdateDisplayName,
  onUpdatePhoto,
  onSignOut,
  onBackHome,
  onOpenCms,
}: SignInViewProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(currentUser?.display_name || '');
  const [nameBusy, setNameBusy] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setNameInput(currentUser?.display_name || '');
    setEditingName(false);
    setNameMsg(null);
    setPhotoMsg(null);
  }, [currentUser?.id, currentUser?.display_name]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setNameMsg({ type: 'err', text: 'Display name cannot be empty.' });
      return;
    }
    setNameBusy(true);
    setNameMsg(null);
    try {
      await onUpdateDisplayName(nameInput.trim());
      setEditingName(false);
      setNameMsg({ type: 'ok', text: 'Display name saved.' });
    } catch (err) {
      setNameMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save display name.',
      });
    } finally {
      setNameBusy(false);
    }
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setPhotoMsg(null);
    try {
      const dataUrl = await compressAvatarImage(file);
      await onUpdatePhoto(dataUrl);
      setPhotoMsg({ type: 'ok', text: 'Profile thumbnail updated.' });
    } catch (err) {
      setPhotoMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to upload thumbnail.',
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoBusy(true);
    setPhotoMsg(null);
    try {
      await onUpdatePhoto(null);
      setPhotoMsg({ type: 'ok', text: 'Profile thumbnail removed.' });
    } catch (err) {
      setPhotoMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to remove thumbnail.',
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <div className="min-h-[82vh] bg-[#F7F7F7] flex flex-col justify-center px-4 py-8 pb-24">
      <div className="max-w-md w-full mx-auto bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center justify-between">
          <RwandaInLogo variant="color" className="h-8" />
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-gray-600 hover:bg-gray-100 inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Edition</span>
          </button>
        </div>

        {!currentUser ? (
          <>
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-[#202B33] tracking-tight">
                Rwanda in Account
              </h1>
              <p className="text-sm text-gray-600 leading-relaxed">
                Sign in with your Google account to comment on articles. Newcomers start as Readers; administrators can upgrade verified staff accounts to Reporter or Administrator.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={onSignInGoogle}
              disabled={authLoading}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#202B33] text-white font-semibold text-sm flex items-center justify-center gap-2.5 hover:opacity-95 disabled:opacity-60 transition-opacity"
            >
              <LogIn className="w-4 h-4" />
              <span>{authLoading ? 'Signing in with Google...' : 'Continue with Google'}</span>
            </button>

            <p className="text-xs text-gray-500 leading-relaxed">
              By signing in, your active Google account email is registered with Rwanda in so you can participate in discussions and editors can manage newsroom roles securely.
            </p>
          </>
        ) : (
          <div className="space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#439839]">
                Account &amp; Role Status
              </p>

              {/* Profile Thumbnail Upload & Preview */}
              <div className="flex items-center gap-4 p-3.5 rounded-xl bg-[#F7F7F7] border border-gray-200">
                <AuthorAvatar
                  src={currentUser.photo_url}
                  name={currentUser.display_name}
                  size="lg"
                  fallbackInitials
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-semibold text-gray-700">
                    Profile Thumbnail
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePickPhoto}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[34px] px-3 rounded-lg bg-[#202B33] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {photoBusy
                          ? 'Uploading...'
                          : currentUser.photo_url
                          ? 'Change Photo'
                          : 'Upload Photo'}
                      </span>
                    </button>
                    {currentUser.photo_url && (
                      <button
                        type="button"
                        disabled={photoBusy}
                        onClick={() => void handleRemovePhoto()}
                        className="min-h-[34px] px-2.5 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {photoMsg && (
                <p
                  role={photoMsg.type === 'err' ? 'alert' : 'status'}
                  className={`text-xs flex items-center gap-1.5 ${
                    photoMsg.type === 'err' ? 'text-red-700' : 'text-[#439839]'
                  }`}
                >
                  {photoMsg.type === 'ok' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{photoMsg.text}</span>
                </p>
              )}

              {!editingName ? (
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-xl font-bold text-[#202B33] truncate">
                    {currentUser.display_name}
                  </h1>
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(currentUser.display_name);
                      setEditingName(true);
                      setNameMsg(null);
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg border border-gray-300 text-xs font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center gap-1 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Name</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSaveName} className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Your display name"
                      aria-label="Edit display name"
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-gray-300 text-sm font-semibold text-[#202B33]"
                    />
                    <button
                      type="submit"
                      disabled={nameBusy}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#5684FF] text-white text-xs font-bold disabled:opacity-60"
                    >
                      {nameBusy ? 'Saving...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      disabled={nameBusy}
                      className="min-h-[40px] px-2.5 rounded-lg border border-gray-300 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {nameMsg && (
                <p
                  role={nameMsg.type === 'err' ? 'alert' : 'status'}
                  className={`text-xs flex items-center gap-1.5 ${
                    nameMsg.type === 'err' ? 'text-red-700' : 'text-[#439839]'
                  }`}
                >
                  {nameMsg.type === 'ok' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{nameMsg.text}</span>
                </p>
              )}

              <p className="text-sm text-gray-600 break-all">{currentUser.email}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F7F7] border border-gray-200 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-600">Assigned Role</span>
                <span className="font-bold uppercase tracking-wide text-[#202B33]">
                  {currentUser.role}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-600">Account Status</span>
                <span className="font-semibold text-[#439839]">
                  {currentUser.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>

            {currentUser.role === 'reader' ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-2">
                <p className="font-semibold">Reader Account Active</p>
                <p className="text-xs leading-relaxed text-amber-800">
                  You can post comments and replies on published stories. Ask an administrator to upgrade{' '}
                  <span className="font-semibold">{currentUser.email}</span> to Reporter or Admin in User Management for editorial access, then tap Refresh Role.
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenCms}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#5684FF] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  Open {currentUser.role === 'admin' ? 'Admin Dashboard' : 'My Articles'}
                </span>
              </button>
            )}

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800"
              >
                {authError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onRefreshRole}
                disabled={authLoading}
                className="min-h-[44px] px-3 rounded-xl border border-gray-300 text-sm font-semibold text-[#202B33] hover:bg-gray-50 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${authLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Role</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                disabled={authLoading}
                className="min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50 text-sm font-semibold text-red-700 hover:bg-red-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
