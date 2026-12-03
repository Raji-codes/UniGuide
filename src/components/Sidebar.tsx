import React from 'react';
import {
  BookOpen,
  LogOut,
  MessageSquareText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {AppUserProfile} from '../lib/supabase';
import {Conversation} from '../types/rag';

interface SidebarProps {
  activeTab: 'assistant' | 'knowledge';
  onTabChange: (tab: 'assistant' | 'knowledge') => void;
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  userProfile: AppUserProfile;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  userProfile,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const sidebarContent = (
    <div className="flex h-full w-64 flex-col border-r border-slate-300/80 dark:border-slate-800 bg-[#E2E8F0] dark:bg-[#070B14] text-slate-900 dark:text-slate-100">
      <div className="flex h-14 items-center justify-between px-4">
        <span className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          UniGuide
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-300/60 dark:text-slate-400 dark:hover:bg-slate-800 md:hidden cursor-pointer"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pb-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            onNewConversation();
            onTabChange('assistant');
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] dark:bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-[#172554] dark:hover:bg-blue-500 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Chat</span>
        </button>

        <nav className="pt-1 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onTabChange('assistant');
              onCloseMobile();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'assistant'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-700 dark:text-slate-400 hover:bg-slate-300/55 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquareText className="h-4 w-4 shrink-0" />
            <span>Ask UniGuide</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onTabChange('knowledge');
              onCloseMobile();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'knowledge'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-700 dark:text-slate-400 hover:bg-slate-300/55 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>Handbooks & Notices</span>
          </button>
        </nav>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 border-t border-slate-300/80 dark:border-slate-800">
        <div className="px-2 pb-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          Recent
        </div>
        {conversations.length === 0 ? (
          <p className="px-2 py-2 text-xs text-slate-500 dark:text-slate-500">
            Nothing asked yet.
          </p>
        ) : (
          <div className="space-y-0.5">
            {conversations.map((conv) => {
              const isSelected = conv.id === activeConversationId && activeTab === 'assistant';
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                    isSelected
                      ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-slate-100 border border-slate-300/80 dark:border-slate-700 shadow-xs'
                      : 'text-slate-700 dark:text-slate-400 hover:bg-slate-300/55 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      onTabChange('assistant');
                      onCloseMobile();
                    }}
                    className="min-w-0 flex-1 text-left truncate cursor-pointer"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conv.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                    aria-label="Remove from recent"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-slate-300/80 dark:border-slate-800 px-3 py-3">
        <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {userProfile.fullName}
            </div>
            <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
              {userProfile.role === 'faculty'
                ? 'Faculty'
                : `Student${userProfile.semester ? ` · ${userProfile.semester}` : ''}`}
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-300/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block h-full shrink-0">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
