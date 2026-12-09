import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  ArrowUp,
  Clock,
  Menu,
  Moon,
  Square,
  Sun,
  X,
} from 'lucide-react';
import {AuthScreen} from './components/AuthScreen';
import {DeadlinesPopover} from './components/DeadlinesPopover';
import {KnowledgeBaseView} from './components/KnowledgeBaseView';
import {MessageItem} from './components/MessageItem';
import {Sidebar} from './components/Sidebar';
import {MCA_CATEGORIES, STARTER_PROMPTS} from './data/mcaKnowledgeBase';
import {AppUserProfile, extractUserProfile, supabase} from './lib/supabase';
import {
  CustomDeadlineInput,
  DeadlineItem,
  addCustomDeadline,
  deleteCustomDeadline,
  dismissDeadlineId,
  extractUpcomingDeadlines,
  getUrgencyLabel,
  loadCustomDeadlines,
  loadDismissedDeadlineIds,
  notifyUrgentDeadlinesInBrowser,
} from './services/deadlineService';
import {
  loadEmailRemindersEnabled,
  saveEmailRemindersEnabled,
  syncDeadlinesToSupabase,
  triggerDeadlineEmailNow,
} from './services/deadlineEmailSync';
import {
  fetchKnowledgeDocuments,
  getDefaultFastApiUrl,
  getDefaultOllamaUrl,
  pickPreferredGemmaModel,
  probeConnections,
  runRagQuery,
} from './services/ragClient';
import {
  BackendStatus,
  CategoryFilter,
  ChatMessage,
  Conversation,
  KnowledgeDocument,
  RagSettings,
} from './types/rag';

const CONVERSATIONS_KEY = 'mca_rag_conversations_v1';
const SETTINGS_KEY = 'mca_rag_settings_v1';
const THEME_KEY = 'mca_rag_theme_v1';

function createEmptyConversation(category: CategoryFilter = 'All'): Conversation {
  return {
    id: `conv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'New Chat',
    category,
    messages: [],
    updatedAt: Date.now(),
  };
}

function loadInitialSettings(): RagSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        fastapiUrl: parsed.fastapiUrl || getDefaultFastApiUrl(),
        ollamaUrl: parsed.ollamaUrl || getDefaultOllamaUrl(),
        model: parsed.model || 'gemma4',
        topK: Number(parsed.topK || 4),
        temperature: Number(parsed.temperature ?? 0.2),
      };
    }
  } catch {
    // Use defaults
  }
  return {
    fastapiUrl: getDefaultFastApiUrl(),
    ollamaUrl: getDefaultOllamaUrl(),
    model: 'gemma4',
    topK: 4,
    temperature: 0.2,
  };
}

function loadInitialConversations(userId?: string): Conversation[] {
  const storageKey = userId ? `${CONVERSATIONS_KEY}_${userId}` : CONVERSATIONS_KEY;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }
  return [createEmptyConversation()];
}

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [authReady, setAuthReady] = useState<boolean>(() => !supabase);
  const [userProfile, setUserProfile] = useState<AppUserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<'assistant' | 'knowledge'>('assistant');
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('All');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [settings, setSettings] = useState<RagSettings>(loadInitialSettings);
  const [conversations, setConversations] = useState<Conversation[]>(() => loadInitialConversations());
  const [activeConversationId, setActiveConversationId] = useState<string>(
    () => loadInitialConversations()[0]?.id || '',
  );

  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [status, setStatus] = useState<BackendStatus>({
    fastapiReachable: false,
    chromaChunkCount: 0,
    ollamaReachable: false,
    availableModels: [],
    activeEngine: 'retrieval-only',
  });

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [customDeadlines, setCustomDeadlines] = useState<CustomDeadlineInput[]>(loadCustomDeadlines);
  const [dismissedDeadlineIds, setDismissedDeadlineIds] = useState<Set<string>>(
    loadDismissedDeadlineIds,
  );
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState<boolean>(true);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({data}) => {
        if (!active) return;
        setUserProfile(data.session?.user ? extractUserProfile(data.session.user) : null);
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        setUserProfile(null);
        setAuthReady(true);
      });

    const {data: listener} = supabase.auth.onAuthStateChange((_event, session) => {
      setUserProfile(session?.user ? extractUserProfile(session.user) : null);
      setAuthReady(true);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userProfile?.id) return;
    const loaded = loadInitialConversations(userProfile.id);
    setConversations(loaded);
    setActiveConversationId(loaded[0]?.id || '');
    setEmailRemindersEnabled(loadEmailRemindersEnabled(userProfile.id));
  }, [userProfile?.id]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    const storageKey = userProfile?.id
      ? `${CONVERSATIONS_KEY}_${userProfile.id}`
      : CONVERSATIONS_KEY;
    localStorage.setItem(storageKey, JSON.stringify(conversations));
  }, [conversations, userProfile?.id]);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || conversations[0];

  const refreshStatusAndDocs = useCallback(async (currentSettings: RagSettings) => {
    const nextStatus = await probeConnections(currentSettings);
    setStatus(nextStatus);
    if (nextStatus.availableModels.length > 0) {
      const preferred = pickPreferredGemmaModel(
        nextStatus.availableModels,
        currentSettings.model,
      );
      if (preferred !== currentSettings.model && !nextStatus.availableModels.includes(currentSettings.model)) {
        setSettings((prev) => ({...prev, model: preferred}));
      }
    }
    const docs = await fetchKnowledgeDocuments(currentSettings, nextStatus.fastapiReachable);
    setDocuments(docs);
  }, []);

  useEffect(() => {
    refreshStatusAndDocs(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [activeConversation?.messages.length, isStreaming]);

  const allDeadlines = useMemo(
    () => extractUpcomingDeadlines(documents, customDeadlines),
    [documents, customDeadlines],
  );

  const urgentDeadlines = useMemo(
    () => allDeadlines.filter((d) => d.daysLeft >= 0 && d.daysLeft <= 2),
    [allDeadlines],
  );

  const upcomingDeadlines = useMemo(
    () => allDeadlines.filter((d) => d.daysLeft > 2),
    [allDeadlines],
  );

  const activeUrgentDeadlines = useMemo(
    () => urgentDeadlines.filter((d) => !dismissedDeadlineIds.has(d.id)),
    [urgentDeadlines, dismissedDeadlineIds],
  );

  useEffect(() => {
    if (activeUrgentDeadlines.length > 0) {
      notifyUrgentDeadlinesInBrowser(activeUrgentDeadlines);
    }
  }, [activeUrgentDeadlines]);

  useEffect(() => {
    if (!userProfile?.id) return;
    const timer = window.setTimeout(() => {
      syncDeadlinesToSupabase(
        userProfile,
        allDeadlines,
        dismissedDeadlineIds,
        emailRemindersEnabled,
      );
    }, 400);
    return () => window.clearTimeout(timer);
  }, [userProfile, allDeadlines, dismissedDeadlineIds, emailRemindersEnabled]);

  const handleDismissDeadline = (id: string) => {
    setDismissedDeadlineIds(dismissDeadlineId(id));
  };

  const handleAddCustomDeadline = (title: string, dateIso: string) => {
    setCustomDeadlines(addCustomDeadline(title, dateIso));
  };

  const handleDeleteCustomDeadline = (id: string) => {
    setCustomDeadlines(deleteCustomDeadline(id));
  };

  const handleToggleEmailReminders = () => {
    const next = !emailRemindersEnabled;
    setEmailRemindersEnabled(next);
    if (userProfile?.id) {
      saveEmailRemindersEnabled(userProfile.id, next);
    }
  };

  const handleSendTestEmail = async () => {
    if (userProfile) {
      await syncDeadlinesToSupabase(
        userProfile,
        allDeadlines,
        dismissedDeadlineIds,
        emailRemindersEnabled,
      );
    }
    return triggerDeadlineEmailNow(true);
  };

  const handleNewConversation = () => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    const created = createEmptyConversation(activeCategory);
    setConversations((prev) => [created, ...prev]);
    setActiveConversationId(created.id);
    setInput('');
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptyConversation(activeCategory);
        setActiveConversationId(fresh.id);
        return [fresh];
      }
      if (id === activeConversationId) {
        setActiveConversationId(remaining[0].id);
      }
      return remaining;
    });
  };

  const updateConversationMessages = (
    convId: string,
    updater: (msgs: ChatMessage[]) => ChatMessage[],
    newTitle?: string,
  ) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        return {
          ...c,
          title: newTitle || c.title,
          messages: updater(c.messages),
          updatedAt: Date.now(),
        };
      }),
    );
  };

  const submitQuestion = async (questionText: string, overrideCategory?: CategoryFilter) => {
    const trimmed = questionText.trim();
    if (!trimmed || isStreaming || !activeConversation) return;

    const targetConvId = activeConversation.id;
    const effectiveCategory = overrideCategory || activeCategory;
    if (overrideCategory) {
      setActiveCategory(overrideCategory);
    }

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: trimmed,
      createdAt: Date.now(),
    };

    const assistantMsgId = `msg_${Date.now()}_a`;
    const placeholderAssistant: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      sources: [],
      createdAt: Date.now(),
    };

    const isFirstMsg = activeConversation.messages.length === 0;
    const derivedTitle = isFirstMsg
      ? trimmed.length > 42
        ? `${trimmed.slice(0, 42)}...`
        : trimmed
      : undefined;

    const historySnapshot = activeConversation.messages;
    updateConversationMessages(
      targetConvId,
      (msgs) => [...msgs, userMsg, placeholderAssistant],
      derivedTitle,
    );

    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      await runRagQuery(
        trimmed,
        historySnapshot,
        effectiveCategory,
        settings,
        status,
        controller.signal,
        {
          onSources: (sources) => {
            updateConversationMessages(targetConvId, (msgs) =>
              msgs.map((m) => (m.id === assistantMsgId ? {...m, sources} : m)),
            );
          },
          onToken: (token, thinking) => {
            updateConversationMessages(targetConvId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: m.content + token,
                      thinking: thinking ? (m.thinking || '') + thinking : m.thinking,
                    }
                  : m,
              ),
            );
          },
          onDone: (stats) => {
            updateConversationMessages(targetConvId, (msgs) =>
              msgs.map((m) => (m.id === assistantMsgId ? {...m, stats} : m)),
            );
          },
          onRetrievalOnly: (sources) => {
            const summaryText =
              sources.length > 0
                ? `Here are **${sources.length} sections** from the MCA handbook that cover your question. Open any link below to read the full text.`
                : 'Nothing in that topic matched your question. Try switching the filter to **All topics** and asking again.';

            updateConversationMessages(targetConvId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: summaryText,
                      sources,
                      retrievalOnly: true,
                      stats: {
                        model: 'Handbook Search',
                        engine: 'retrieval-only',
                      },
                    }
                  : m,
              ),
            );
          },
          onError: (errMsg) => {
            updateConversationMessages(targetConvId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantMsgId ? {...m, error: errMsg} : m,
              ),
            );
          },
        },
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        updateConversationMessages(targetConvId, (msgs) =>
          msgs.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  error: err instanceof Error ? err.message : 'Something went wrong while answering.',
                }
              : m,
          ),
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleRegenerate = (assistantMsgIndex: number) => {
    if (!activeConversation || isStreaming) return;
    const prevUserMsg = [...activeConversation.messages]
      .slice(0, assistantMsgIndex)
      .reverse()
      .find((m) => m.role === 'user');
    if (!prevUserMsg) return;

    updateConversationMessages(activeConversation.id, (msgs) =>
      msgs.slice(0, assistantMsgIndex - 1),
    );
    setTimeout(() => {
      submitQuestion(prevUserMsg.content);
    }, 30);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitQuestion(input);
    }
  };

  const handleAskAboutDeadline = (item: DeadlineItem) => {
    setActiveTab('assistant');
    const prompt = item.isCustom
      ? `Remind me what documents or preparation I need for "${item.title}" scheduled on ${item.displayDate}.`
      : `What are the key requirements and details for "${item.title}" (deadline: ${item.displayDate})?`;
    const catFilter: CategoryFilter = MCA_CATEGORIES.includes(item.category as (typeof MCA_CATEGORIES)[number])
      ? (item.category as CategoryFilter)
      : 'All';
    submitQuestion(prompt, catFilter);
  };

  const handleSignOut = async () => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveTab('assistant');
    setRemindersOpen(false);
    setMobileSidebarOpen(false);
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUserProfile(null);
  };

  const activeBannerItem = activeUrgentDeadlines[0];

  if (!authReady) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-600 dark:text-slate-300">
        <div className="text-sm font-medium">Loading UniGuide...</div>
      </div>
    );
  }

  if (!userProfile) {
    return (
      <AuthScreen
        dark={dark}
        onToggleDark={() => setDark((prev) => !prev)}
      />
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        conversations={conversations}
        activeConversationId={activeConversation?.id || ''}
        onSelectConversation={(id) => setActiveConversationId(id)}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        userProfile={userProfile}
        onSignOut={handleSignOut}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col h-full">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
              {activeTab === 'assistant' ? 'MCA Student Desk' : 'Handbooks & Notices'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <DeadlinesPopover
              urgentDeadlines={urgentDeadlines}
              upcomingDeadlines={upcomingDeadlines}
              dismissedIds={dismissedDeadlineIds}
              onDismiss={handleDismissDeadline}
              onAddCustom={handleAddCustomDeadline}
              onDeleteCustom={handleDeleteCustomDeadline}
              onAskAboutDeadline={handleAskAboutDeadline}
              userEmail={userProfile.email}
              emailRemindersEnabled={emailRemindersEnabled}
              onToggleEmailReminders={handleToggleEmailReminders}
              onSendTestEmail={handleSendTestEmail}
              open={remindersOpen}
              onToggleOpen={() => setRemindersOpen((prev) => !prev)}
              onClose={() => setRemindersOpen(false)}
            />

            <button
              type="button"
              onClick={() => setDark((prev) => !prev)}
              aria-label="Toggle color theme"
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {activeBannerItem && (
          <div className="shrink-0 border-b border-amber-200/80 dark:border-amber-900/50 bg-amber-50/75 dark:bg-amber-950/25 px-4 py-2 sm:px-6">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-slate-800 dark:text-slate-200">
                <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                <span className="font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0 tabular-nums">
                  {getUrgencyLabel(activeBannerItem.daysLeft)}
                </span>
                <span className="text-slate-400 shrink-0" aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                  {activeBannerItem.displayDate}
                </span>
                <span className="text-slate-400 shrink-0" aria-hidden="true">·</span>
                <span className="truncate font-medium">{activeBannerItem.title}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeUrgentDeadlines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRemindersOpen(true)}
                    className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap cursor-pointer tabular-nums"
                  >
                    +{activeUrgentDeadlines.length - 1} more
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleAskAboutDeadline(activeBannerItem)}
                  className="font-medium text-[#1E3A8A] dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Ask
                </button>
                <button
                  type="button"
                  onClick={() => handleDismissDeadline(activeBannerItem.id)}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Dismiss reminder"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'knowledge' ? (
          <main className="flex-1 overflow-y-auto">
            <KnowledgeBaseView
              documents={documents}
              activeCategory={activeCategory}
              onCategoryChange={setActiveCategory}
              settings={settings}
              status={status}
              userRole={userProfile.role}
              onRefreshDocuments={() => refreshStatusAndDocs(settings)}
            />
          </main>
        ) : (
          <main className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6">
              {activeConversation && activeConversation.messages.length === 0 ? (
                <div className="mx-auto flex h-full max-w-xl flex-col justify-center py-12">
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
                    What would you like to know?
                  </h1>
                  <p className="mt-2.5 text-[15px] text-slate-500 dark:text-slate-400">
                    Syllabus, timetables, notices, attendance, and placements.
                  </p>

                  <div className="mt-7 flex flex-wrap gap-2">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.category}
                        type="button"
                        onClick={() => submitQuestion(item.question, item.category)}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1E3A8A] dark:hover:border-blue-500 hover:text-[#1E3A8A] dark:hover:text-blue-400 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span>{item.label}</span>
                        <ArrowRight className="h-3 w-3 opacity-60" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mx-auto max-w-2xl divide-y divide-slate-200/80 dark:divide-slate-800/80 pb-6">
                  {activeConversation?.messages.map((msg, idx) => (
                    <MessageItem
                      key={msg.id}
                      message={msg}
                      isStreaming={
                        isStreaming && idx === activeConversation.messages.length - 1
                      }
                      onRegenerate={
                        msg.role === 'assistant' ? () => handleRegenerate(idx) : undefined
                      }
                    />
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Executive Slate Composer */}
            <div className="shrink-0 bg-[#F8FAFC] dark:bg-[#0B1120] px-4 pb-5 pt-2 sm:px-6">
              <div className="mx-auto max-w-2xl">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-xs focus-within:border-[#1E3A8A] dark:focus-within:border-blue-500 transition-colors">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={handleTextareaChange}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask anything — e.g. When is the Sem III mini-project viva?"
                    className="max-h-40 min-h-[26px] w-full resize-none bg-transparent px-1 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                  />

                  <div className="mt-2 flex items-center justify-between gap-2 pt-1">
                    <select
                      value={activeCategory}
                      onChange={(e) => setActiveCategory(e.target.value as CategoryFilter)}
                      aria-label="Filter topic"
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 focus:border-[#1E3A8A] dark:focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="All">All topics</option>
                      {MCA_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>

                    {isStreaming ? (
                      <button
                        type="button"
                        onClick={handleStop}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                        aria-label="Stop"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!input.trim()}
                        onClick={() => submitQuestion(input)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1E3A8A] dark:bg-blue-600 text-white hover:bg-[#172554] dark:hover:bg-blue-500 disabled:opacity-30 transition-colors cursor-pointer"
                        aria-label="Send question"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
