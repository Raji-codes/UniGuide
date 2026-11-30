import React from 'react';
import {
  BookOpen,
  MessageSquare,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {BackendStatus, Conversation} from '../types/rag';

interface SidebarProps {
  activeTab: 'assistant' | 'knowledge';
  onTabChange: (tab: 'assistant' | 'knowledge') => void;
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  status: BackendStatus;
  onOpenSettings: () => void;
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
  status,
  onOpenSettings,
  mobileOpen,
  onCloseMobile,
}) => {
  const isConnected = status.activeEngine !== 'retrieval-only';

  const sidebarContent = (
    <div className="flex h-full w-64 flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="flex h-14 items-center justify-between px-4">
        <span className="text-[15px] font-bold tracking-tight whitespace-nowrap shrink-0">
          MCA Assistant
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 md:hidden cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pb-3 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            onNewConversation();
            onTabChange('assistant');
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Chat</span>
        </button>

        <nav className="pt-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onTabChange('assistant');
              onCloseMobile();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'assistant'
                ? 'bg-slate-200/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/40 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="h-4 w-4 shrink-0" />
            <span>Ask Assistant</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onTabChange('knowledge');
              onCloseMobile();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'knowledge'
                ? 'bg-slate-200/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/40 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>College Docs</span>
          </button>
        </nav>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 border-t border-slate-200 dark:border-slate-800">
        <div className="px-2 pb-2 text-xs font-medium text-slate-400 dark:text-slate-500">
          History
        </div>
        {conversations.length === 0 ? (
          <p className="px-2 py-2 text-xs text-slate-400 dark:text-slate-500">
            No conversations yet.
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
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-900'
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
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 p-3">
        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Settings className="h-4 w-4 text-slate-500" />
            <span>Model & Setup</span>
          </span>
          <span
            className={
              isConnected
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }
          >
            {isConnected ? 'Ready' : 'Offline'}
          </span>
        </button>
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
