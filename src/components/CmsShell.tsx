import React, { useState } from 'react';
import {
  BarChart3,
  CheckSquare,
  FileText,
  Globe,
  ListOrdered,
  LogOut,
  Menu,
  PenSquare,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { PageId, UserProfile } from '../types';
import { RwandaInLogo } from './BrandMark';

interface CmsShellProps {
  title: string;
  currentUser: UserProfile;
  activePage: PageId;
  onNavigatePage: (page: PageId) => void;
  onNavigatePublicHome: () => void;
  onNavigateAccount: () => void;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

export function CmsShell({
  title,
  currentUser,
  activePage,
  onNavigatePage,
  onNavigatePublicHome,
  onNavigateAccount,
  onSignOut,
  children,
}: CmsShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems: {
    page: PageId;
    label: string;
    roles: ('reporter' | 'admin')[];
    icon: React.ReactNode;
  }[] = [
    {
      page: 'P06',
      label: 'Admin Dashboard',
      roles: ['admin'],
      icon: <BarChart3 className="w-4 h-4" />,
    },
    {
      page: 'P05',
      label: 'Article Approval',
      roles: ['admin'],
      icon: <CheckSquare className="w-4 h-4" />,
    },
    {
      page: 'P12',
      label: 'User Management',
      roles: ['admin'],
      icon: <Users className="w-4 h-4" />,
    },
    {
      page: 'P13',
      label: 'Category Management',
      roles: ['admin'],
      icon: <ListOrdered className="w-4 h-4" />,
    },
    {
      page: 'P11',
      label: 'My Articles',
      roles: ['reporter', 'admin'],
      icon: <FileText className="w-4 h-4" />,
    },
    {
      page: 'P04',
      label: 'Create Article',
      roles: ['reporter', 'admin'],
      icon: <PenSquare className="w-4 h-4" />,
    },
  ];

  const allowedItems = navItems.filter((item) =>
    item.roles.includes(currentUser.role === 'admin' ? 'admin' : 'reporter')
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F7] text-[#202B33]">
      {/* Slate CMS Header (#6D788E) */}
      <header className="sticky top-0 z-40 bg-[#6D788E] text-white shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open editorial menu"
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg hover:bg-white/10"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigatePage(currentUser.role === 'admin' ? 'P06' : 'P11')
              }
              aria-label="Rwanda in Editorial Home"
              className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-md bg-white/95 shadow-2xs"
            >
              <RwandaInLogo variant="color" className="h-6 sm:h-7" />
            </button>
            <span className="hidden sm:inline-block text-white/40">|</span>
            <h1 className="hidden sm:block text-sm font-semibold text-white/95 truncate">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateAccount}
              className="min-h-[38px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Account &amp; Role Status</span>
            </button>
            <button
              type="button"
              onClick={onNavigatePublicHome}
              className="min-h-[38px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Public Edition</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[38px] px-3 rounded-lg bg-[#202B33]/60 hover:bg-[#202B33] text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-5 pb-24 flex gap-6">
        {/* Desktop Persistent Side Rail */}
        <aside className="hidden lg:flex flex-col w-60 shrink-0 space-y-4">
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-2">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                {currentUser.role === 'admin' ? 'Administrator' : 'Reporter'}
              </p>
              <p className="text-sm font-bold text-[#202B33] truncate">
                {currentUser.display_name}
              </p>
              <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
            </div>
            <button
              type="button"
              onClick={onNavigateAccount}
              className="w-full min-h-[36px] px-2.5 rounded-lg border border-gray-200 bg-[#F7F7F7] hover:bg-gray-100 text-xs font-semibold text-[#202B33] inline-flex items-center justify-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#5684FF]" />
              <span>Account &amp; Role Status</span>
            </button>
          </div>

          <nav aria-label="Editorial desk navigation" className="bg-white border border-gray-200 rounded-xl p-2 space-y-1">
            {allowedItems.map((item) => {
              const active = activePage === item.page;
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => onNavigatePage(item.page)}
                  className={`w-full min-h-[42px] px-3 rounded-lg text-left text-sm font-semibold flex items-center gap-2.5 transition-colors ${
                    active
                      ? 'bg-[#5684FF] text-white'
                      : 'text-[#202B33] hover:bg-gray-100'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main CMS View Area */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile CMS Slide-Out Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-76 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 bg-[#6D788E] text-white flex items-center justify-between">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/95 shadow-2xs">
                <RwandaInLogo variant="color" className="h-6 sm:h-7" />
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close editorial menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-gray-200 bg-[#F7F7F7]">
              <p className="text-sm font-bold text-[#202B33] truncate">
                {currentUser.display_name}
              </p>
              <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#365CCB] mt-1">
                {currentUser.role}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {allowedItems.map((item) => {
                const active = activePage === item.page;
                return (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigatePage(item.page);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold flex items-center gap-2.5 ${
                      active
                        ? 'bg-[#5684FF] text-white'
                        : 'text-[#202B33] hover:bg-gray-100'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-3 mt-3 border-t border-gray-200 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigateAccount();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[#202B33] hover:bg-gray-100 flex items-center gap-2.5"
                >
                  <UserCheck className="w-4 h-4 text-[#5684FF]" />
                  <span>Account &amp; Role Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigatePublicHome();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-[#202B33] hover:bg-gray-100 flex items-center gap-2.5"
                >
                  <Globe className="w-4 h-4" />
                  <span>Public News Edition</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onSignOut();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-red-700 hover:bg-red-50 flex items-center gap-2.5"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
