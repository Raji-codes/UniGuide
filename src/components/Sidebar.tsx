import React from 'react';
import {
  BookOpen,
  MessageSquareText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {Conversation} from '../types/rag';

interface SidebarProps {
  activeTab: 'assistant' | 'knowledge';
  onTabChange: (tab: 'assistant' | 'knowledge') => void;
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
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
  mobileOpen,
  onCloseMobile,
}) => {
  const sidebarContent = (
    <div className="flex h-full w-64 flex-col border-r border-stone-200 dark:border-stone-800 bg-[#F4F2EC] dark:bg-[#141413] text-stone-900 dark:text-stone-100">
      <div className="flex h-14 items-center justify-between px-4">
        <span className="font-display text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0">
          UniGuide
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-stone-500 hover:bg-stone-200/70 dark:hover:bg-stone-800 md:hidden cursor-pointer"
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
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1B4D3E] dark:bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-[#153D31] dark:hover:bg-emerald-600 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New question</span>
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
                ? 'bg-stone-200/80 dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/40 dark:hover:bg-stone-900 hover:text-stone-900 dark:hover:text-stone-200'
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
                ? 'bg-stone-200/80 dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/40 dark:hover:bg-stone-900 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>Handbooks & Notices</span>
          </button>
        </nav>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 border-t border-stone-200/80 dark:border-stone-800">
        <div className="px-2 pb-2 text-xs font-medium text-stone-500 dark:text-stone-400">
          Recent
        </div>
        {conversations.length === 0 ? (
          <p className="px-2 py-2 text-xs text-stone-400 dark:text-stone-500">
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
                      ? 'bg-[#FAF9F6] dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-800'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-900'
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
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-stone-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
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
    </div>
  );

  return (
    <>
      <aside className="hidden md:block h-full shrink-0">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-stone-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
