import React, { useState } from 'react';
import {
  ArrowUp,
  ChevronRight,
  LogIn,
  Menu,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { Category, CategorySlug, PageId, UserProfile } from '../types';
import { RwandaInLogo } from './BrandMark';

interface PublicShellProps {
  categories: Category[];
  activePage: PageId;
  activeCategorySlug?: CategorySlug;
  currentUser: UserProfile | null;
  analyticsConsent: boolean;
  onToggleConsent: (granted: boolean) => void;
  onNavigateHome: () => void;
  onNavigateCategory: (slug: CategorySlug) => void;
  onNavigateSearch: () => void;
  onNavigateSignIn: () => void;
  onNavigateCms: () => void;
  children: React.ReactNode;
}

export function PublicShell({
  categories,
  activePage,
  activeCategorySlug,
  currentUser,
  analyticsConsent,
  onToggleConsent,
  onNavigateHome,
  onNavigateCategory,
  onNavigateSearch,
  onNavigateSignIn,
  onNavigateCms,
  children,
}: PublicShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const sortedCategories = [...categories].sort((a, b) => a.sort_order - b.sort_order);

  const handleDrawerCategory = (slug: CategorySlug) => {
    setDrawerOpen(false);
    onNavigateCategory(slug);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#202B33]">
      {/* Sticky Public Header (<=56px) */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-13 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg text-[#202B33] hover:bg-gray-100 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onNavigateHome}
            aria-label="Rwanda in Home"
            className="min-h-[44px] px-2 flex items-center justify-center"
          >
            <RwandaInLogo variant="color" className="text-lg sm:text-xl" />
          </button>

          <div className="flex items-center gap-1">
            {currentUser && (currentUser.role === 'reporter' || currentUser.role === 'admin') && (
              <button
                type="button"
                onClick={onNavigateCms}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#6D788E] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{currentUser.role === 'admin' ? 'Admin Desk' : 'Reporter Desk'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateSearch}
              aria-label="Search articles"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#202B33] hover:bg-gray-100 transition-colors"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Navigation Strip (#C60060) */}
        <nav aria-label="Primary news categories" className="bg-[#C60060] text-white">
          <div className="max-w-5xl mx-auto px-3 sm:px-6 flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={onNavigateHome}
              className={`shrink-0 min-h-[40px] px-3 text-[13px] font-semibold tracking-wide transition-colors border-b-2 ${
                activePage === 'P01'
                  ? 'border-[#EFB927] text-white'
                  : 'border-transparent text-white/85 hover:text-white'
              }`}
            >
              Top
            </button>
            {sortedCategories.map((cat) => {
              const isActive = activePage === 'P02' && activeCategorySlug === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigateCategory(cat.slug)}
                  className={`shrink-0 min-h-[40px] px-3 text-[13px] font-semibold tracking-wide transition-colors border-b-2 ${
                    isActive
                      ? 'border-[#EFB927] text-white'
                      : 'border-transparent text-white/85 hover:text-white'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Public Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-24">
        {children}
      </main>

      {/* Public Category Footer + Dark Footer */}
      <footer className="mt-auto border-t border-gray-200 bg-[#F7F7F7] pb-20 sm:pb-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
            Categories
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {sortedCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigateCategory(cat.slug)}
                className="min-h-[44px] px-3 rounded-lg bg-white border border-gray-200 text-sm font-semibold text-[#202B33] hover:border-[#C60060] hover:text-[#C60060] transition-colors text-left flex items-center justify-between"
              >
                <span>{cat.name}</span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#202B33] text-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <RwandaInLogo variant="white" className="text-lg" />
                <p className="text-xs text-gray-300 mt-1.5 max-w-sm leading-relaxed">
                  Independent English mobile reporting across Rwanda — civic life, sports, markets, culture, and community voices.
                </p>
              </div>
              <button
                type="button"
                onClick={scrollToTop}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowUp className="w-4 h-4" />
                <span>Back to Top</span>
              </button>
            </div>

            {/* Privacy Analytics Consent Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-white/10">
              <div className="text-xs text-gray-300">
                <span className="font-semibold text-white">Reader Analytics Preference:</span>{' '}
                {analyticsConsent
                  ? 'Anonymous returning-reader counts enabled.'
                  : 'Cookieless page counts only (search terms are never tracked).'}
              </div>
              <button
                type="button"
                onClick={() => onToggleConsent(!analyticsConsent)}
                className="min-h-[36px] px-3 rounded border border-white/25 text-xs font-semibold text-white hover:bg-white/10 transition-colors"
              >
                {analyticsConsent ? 'Switch to Basic Only' : 'Allow Anonymous Repeat Count'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-400">
              <span>© {new Date().getFullYear()} Rwanda in. All rights reserved.</span>
              <div className="flex flex-wrap items-center gap-2">
                {currentUser ? (
                  <>
                    <button
                      type="button"
                      onClick={onNavigateSignIn}
                      className="min-h-[40px] px-3 rounded-lg bg-white/10 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-white/20 transition-colors"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Account &amp; Role Status</span>
                    </button>
                    {(currentUser.role === 'reporter' || currentUser.role === 'admin') && (
                      <button
                        type="button"
                        onClick={onNavigateCms}
                        className="min-h-[40px] px-3 rounded-lg bg-[#ED087A] text-white font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Open {currentUser.role === 'admin' ? 'Admin' : 'Reporter'} Desk</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onNavigateSignIn}
                    className="min-h-[40px] px-3 rounded-lg bg-white/10 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-white/20 transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Public Slide-Out Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-76 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 border-b border-gray-200 flex items-center justify-between">
              <RwandaInLogo variant="color" className="text-lg" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              <div className="space-y-1">
                <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Edition
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigateHome();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold hover:bg-gray-100 flex items-center justify-between"
                >
                  <span>Home</span>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigateSearch();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold hover:bg-gray-100 flex items-center justify-between"
                >
                  <span>Search Articles</span>
                  <Search className="w-4 h-4 text-gray-400" />
                </button>
              </div>

              <div className="space-y-1">
                <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Categories
                </p>
                {sortedCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleDrawerCategory(cat.slug)}
                    className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold hover:bg-gray-100 flex items-center justify-between"
                  >
                    <span>{cat.name}</span>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </button>
                ))}
              </div>

              <div className="pt-4 border-t border-gray-200 space-y-2">
                <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Newsroom Account
                </p>
                {currentUser ? (
                  <div className="p-3 rounded-lg bg-[#F7F7F7] space-y-2">
                    <p className="text-sm font-bold text-[#202B33] truncate">
                      {currentUser.display_name}
                    </p>
                    <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#439839]">
                      Role: {currentUser.role}
                    </p>
                    {(currentUser.role === 'reporter' || currentUser.role === 'admin') && (
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onNavigateCms();
                        }}
                        className="w-full min-h-[44px] px-3 rounded-lg bg-[#6D788E] text-white text-sm font-semibold hover:opacity-90"
                      >
                        Go to {currentUser.role === 'admin' ? 'Admin' : 'Reporter'} Desk
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onNavigateSignIn();
                      }}
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[#202B33] text-white text-sm font-semibold hover:opacity-90"
                    >
                      Account &amp; Role Status
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigateSignIn();
                    }}
                    className="w-full min-h-[44px] px-3 rounded-lg bg-[#202B33] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign In with Google</span>
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
