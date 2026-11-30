import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  ArrowUp,
  Menu,
  Moon,
  Square,
  Sun,
} from 'lucide-react';
import {KnowledgeBaseView} from './components/KnowledgeBaseView';
import {MessageItem} from './components/MessageItem';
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
    title: 'New question',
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

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FAF9F6] dark:bg-[#191917] text-stone-900 dark:text-stone-100">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        conversations={conversations}
        activeConversationId={activeConversation?.id || ''}
        onSelectConversation={(id) => setActiveConversationId(id)}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col h-full">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-[#191917] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-200/60 dark:text-stone-300 dark:hover:bg-stone-800 md:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-stone-600 dark:text-stone-300 truncate">
              {activeTab === 'assistant' ? 'MCA Student Desk' : 'Handbooks & Notices'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDark((prev) => !prev)}
            aria-label="Toggle color theme"
            className="rounded-lg p-1.5 text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800 cursor-pointer shrink-0"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        {activeTab === 'knowledge' ? (
          <main className="flex-1 overflow-y-auto">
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
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 [text-wrap:balance]">
                    Your MCA handbook, without the digging.
                  </h1>
                  <p className="mt-3 text-[15px] leading-relaxed text-stone-600 dark:text-stone-400 max-w-xl">
                    Look up semester subjects, lab timings, exam circulars, attendance rules, and placement criteria in seconds.
                  </p>

                  {/* Editorial Quick-Ask Index */}
                  <div className="mt-8 border-t border-stone-200 dark:border-stone-800 divide-y divide-stone-200 dark:divide-stone-800">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.category}
                        type="button"
                        onClick={() => submitQuestion(item.question, item.category)}
                        className="group flex w-full items-center justify-between gap-4 py-3 text-left hover:px-2 hover:bg-stone-100/70 dark:hover:bg-stone-900/60 transition-all cursor-pointer rounded-md"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-medium text-stone-900 dark:text-stone-100">
                            {item.question}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 text-xs text-stone-500 dark:text-stone-400">
                          <span className="hidden sm:inline">{item.category}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-stone-400 group-hover:text-[#1B4D3E] dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mx-auto max-w-2xl divide-y divide-stone-200/70 dark:divide-stone-800/70 pb-6">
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

            {/* Warm Paper Composer */}
            <div className="shrink-0 bg-[#FAF9F6] dark:bg-[#191917] px-4 pb-5 pt-2 sm:px-6">
              <div className="mx-auto max-w-2xl">
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3 shadow-xs focus-within:border-[#1B4D3E] dark:focus-within:border-emerald-600 transition-colors">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={handleTextareaChange}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask anything — e.g. When is the Sem III mini-project viva?"
                    className="max-h-40 min-h-[26px] w-full resize-none bg-transparent px-1 text-[15px] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
                  />

                  <div className="mt-2 flex items-center justify-between gap-2 pt-1">
                    <select
                      value={activeCategory}
                      onChange={(e) => setActiveCategory(e.target.value as CategoryFilter)}
                      aria-label="Filter topic"
                      className="rounded-lg border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-950 px-2.5 py-1 text-xs font-medium text-stone-600 dark:text-stone-300 focus:border-[#1B4D3E] focus:outline-none cursor-pointer"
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
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 hover:opacity-90 cursor-pointer"
                        aria-label="Stop"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!input.trim()}
                        onClick={() => submitQuestion(input)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1B4D3E] dark:bg-emerald-700 text-white hover:bg-[#153D31] dark:hover:bg-emerald-600 disabled:opacity-30 transition-colors cursor-pointer"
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
