import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowUp,
  Menu,
  Moon,
  Square,
  Sun,
} from 'lucide-react';
import {KnowledgeBaseView} from './components/KnowledgeBaseView';
import {MessageItem} from './components/MessageItem';
import {SettingsModal} from './components/SettingsModal';
import {Sidebar} from './components/Sidebar';
import {MCA_CATEGORIES, STARTER_PROMPTS} from './data/mcaKnowledgeBase';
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

function loadInitialConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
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

  const [activeTab, setActiveTab] = useState<'assistant' | 'knowledge'>('assistant');
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('All');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [settings, setSettings] = useState<RagSettings>(loadInitialSettings);
  const [conversations, setConversations] = useState<Conversation[]>(loadInitialConversations);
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
  const [testingConn, setTestingConn] = useState(false);

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations));
  }, [conversations]);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || conversations[0];

  const refreshStatusAndDocs = useCallback(async (currentSettings: RagSettings) => {
    setTestingConn(true);
    try {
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
    } finally {
      setTestingConn(false);
    }
  }, []);

  useEffect(() => {
    refreshStatusAndDocs(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [activeConversation?.messages.length, isStreaming]);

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
                ? `Found **${sources.length} relevant sections** in the MCA Knowledge Base. Select any source below to read the exact excerpt.`
                : 'No matching sections were found under the selected topic filter. Try switching to **All topics**.';

            updateConversationMessages(targetConvId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: summaryText,
                      sources,
                      retrievalOnly: true,
                      stats: {
                        model: 'Local Search',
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
                  error: err instanceof Error ? err.message : 'Unexpected query failure.',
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

  const starterPromptsCompact = STARTER_PROMPTS.slice(0, 4);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        conversations={conversations}
        activeConversationId={activeConversation?.id || ''}
        onSelectConversation={(id) => setActiveConversationId(id)}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        status={status}
        onOpenSettings={() => setSettingsOpen(true)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col h-full">
        {/* Calm Single-Row Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeTab === 'assistant' ? 'Ask MCA Assistant' : 'College Documents'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              {settings.model}
            </button>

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

        {activeTab === 'knowledge' ? (
          <main className="flex-1 overflow-y-auto bg-slate-50/40 dark:bg-slate-950">
            <KnowledgeBaseView
              documents={documents}
              activeCategory={activeCategory}
              onCategoryChange={setActiveCategory}
              settings={settings}
              status={status}
              onRefreshDocuments={() => refreshStatusAndDocs(settings)}
            />
          </main>
        ) : (
          <main className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6">
              {activeConversation && activeConversation.messages.length === 0 ? (
                <div className="mx-auto flex h-full max-w-2xl flex-col justify-center py-10">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
                    How can I help with your MCA studies?
                  </h1>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    Ask about syllabus, timetables, notices, attendance rules, or placement guidelines.
                  </p>

                  <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {starterPromptsCompact.map((item) => (
                      <button
                        key={item.category}
                        type="button"
                        onClick={() => submitQuestion(item.question, item.category)}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 px-4 py-3 text-left hover:border-blue-400 dark:hover:border-blue-600 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.label}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.question}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mx-auto max-w-2xl divide-y divide-slate-100 dark:divide-slate-900 py-4">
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
                      onOpenSetup={() => setSettingsOpen(true)}
                    />
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Clean Composer with Compact Inline Topic Selector */}
            <div className="shrink-0 bg-white dark:bg-slate-950 px-4 pb-5 pt-2 sm:px-6">
              <div className="mx-auto max-w-2xl">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-3 focus-within:border-blue-500 dark:focus-within:border-blue-500 transition-colors">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={handleTextareaChange}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask a question about MCA syllabus, schedule, notices, or placements..."
                    className="max-h-40 min-h-[26px] w-full resize-none bg-transparent px-1 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                  />

                  <div className="mt-2 flex items-center justify-between gap-2 pt-1">
                    <select
                      value={activeCategory}
                      onChange={(e) => setActiveCategory(e.target.value as CategoryFilter)}
                      aria-label="Filter topic"
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 focus:border-blue-500 focus:outline-none cursor-pointer"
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
                        aria-label="Stop generation"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!input.trim()}
                        onClick={() => submitQuestion(input)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-35 transition-colors cursor-pointer"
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

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        status={status}
        onTestConnections={() => refreshStatusAndDocs(settings)}
        testing={testingConn}
      />
    </div>
  );
}
