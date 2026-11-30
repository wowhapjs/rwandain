import React from 'react';
import {
  BarChart3,
  CheckSquare,
  FileText,
  FolderOpen,
  Home,
  LogIn,
  PenSquare,
  Search,
  User,
  Users,
} from 'lucide-react';
import { UserProfile } from '../types';

export interface FooterTabDef {
  id: string;
  label: string;
  icon: 'home' | 'category' | 'search' | 'account' | 'my_articles' | 'write' | 'dashboard' | 'approval' | 'users';
  hasUnsavedDraft?: boolean;
}

export function getFooterTabsForUser(
  user: UserProfile | null,
  hasUnsavedNewDraft: boolean
): FooterTabDef[] {
  if (!user) {
    return [
      { id: 'home', label: 'Home', icon: 'home' },
      { id: 'category', label: 'Sections', icon: 'category' },
      { id: 'search', label: 'Search', icon: 'search' },
      { id: 'account', label: 'Sign In', icon: 'account' },
    ];
  }

  if (user.role === 'reader') {
    return [
      { id: 'home', label: 'Home', icon: 'home' },
      { id: 'category', label: 'Sections', icon: 'category' },
      { id: 'search', label: 'Search', icon: 'search' },
      { id: 'account', label: 'Account', icon: 'account' },
    ];
  }

  if (user.role === 'reporter') {
    return [
      { id: 'home', label: 'News', icon: 'home' },
      { id: 'category', label: 'Sections', icon: 'category' },
      { id: 'search', label: 'Search', icon: 'search' },
      { id: 'my_articles', label: 'My Stories', icon: 'my_articles' },
      { id: 'write', label: 'Write', icon: 'write', hasUnsavedDraft: hasUnsavedNewDraft },
    ];
  }

  // Admin role: connected public + editorial + governance tabs
  return [
    { id: 'home', label: 'News', icon: 'home' },
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'approval', label: 'Approvals', icon: 'approval' },
    { id: 'users', label: 'Manage', icon: 'users' },
    { id: 'write', label: 'Write', icon: 'write', hasUnsavedDraft: hasUnsavedNewDraft },
  ];
}

function renderTabIcon(icon: FooterTabDef['icon'], active: boolean, signedIn: boolean) {
  const cls = `w-5 h-5 ${active ? 'stroke-[2.3]' : 'stroke-[1.8]'}`;
  switch (icon) {
    case 'home':
      return <Home className={cls} />;
    case 'category':
      return <FolderOpen className={cls} />;
    case 'search':
      return <Search className={cls} />;
    case 'account':
      return signedIn ? <User className={cls} /> : <LogIn className={cls} />;
    case 'my_articles':
      return <FileText className={cls} />;
    case 'write':
      return <PenSquare className={cls} />;
    case 'dashboard':
      return <BarChart3 className={cls} />;
    case 'approval':
      return <CheckSquare className={cls} />;
    case 'users':
      return <Users className={cls} />;
  }
}

interface FooterTabBarProps {
  tabs: FooterTabDef[];
  activeTabId: string;
  signedIn: boolean;
  onSelectTab: (tabId: string) => void;
}

export function FooterTabBar({
  tabs,
  activeTabId,
  signedIn,
  onSelectTab,
}: FooterTabBarProps) {
  return (
    <nav
      aria-label="Connected workspace tabs"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
    >
      <div className="max-w-5xl mx-auto px-1 h-14 flex items-stretch justify-around">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex-1 min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                isActive
                  ? 'text-[#C60060]'
                  : 'text-gray-500 hover:text-[#202B33]'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#C60060]" />
              )}
              <span className="relative">
                {renderTabIcon(tab.icon, isActive, signedIn)}
                {tab.hasUnsavedDraft && (
                  <span
                    aria-label="Unsaved draft"
                    className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-[#EFB927] ring-2 ring-white"
                  />
                )}
              </span>
              <span className={`text-[11px] leading-tight truncate max-w-full ${isActive ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
