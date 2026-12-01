import React, {useState} from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Info,
  RotateCcw,
} from 'lucide-react';
import {ChatMessage} from '../types/rag';
import {MarkdownRenderer} from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  isStreaming?: boolean;
  onRegenerate?: () => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  isStreaming,
  onRegenerate,
}) => {
  const [copied, setCopied] = useState(false);
  const [showThinking, setShowThinking] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [activeSourceIndex, setActiveSourceIndex] = useState<number | null>(null);

  if (message.role === 'user') {
    return (
      <div className="pt-6 pb-2">
        <div className="rounded-xl bg-slate-200/70 dark:bg-slate-800/80 px-4 py-3 text-[15px] font-medium leading-relaxed text-slate-900 dark:text-slate-100">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const sourcesCount = message.sources?.length || 0;
  const selectedSource =
    activeSourceIndex !== null
      ? message.sources?.find((s) => s.index === activeSourceIndex)
      : undefined;

  return (
    <div className="py-4 space-y-3">
      {message.thinking && (
        <div>
          <button
            type="button"
            onClick={() => setShowThinking((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            {showThinking ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Notes</span>
          </button>
          {showThinking && (
            <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
              {message.thinking}
            </div>
          )}
        </div>
      )}

      {message.retrievalOnly && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
          <Info className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
          <span>Showing matching sections from the handbook.</span>
        </div>
      )}

      {message.error ? (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          {message.error}
        </div>
      ) : (
        message.content && (
          <div className="text-slate-800 dark:text-slate-200">
            <MarkdownRenderer content={message.content} />
            {isStreaming && (
              <span className="ml-1 inline-block h-4 w-1.5 align-middle bg-[#1E3A8A] dark:bg-blue-400 animate-pulse" />
            )}
          </div>
        )
      )}

      {/* Clean Action & On-Demand Sources Row */}
      {!isStreaming && (message.content || sourcesCount > 0) && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            {sourcesCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const next = !showSources;
                  setShowSources(next);
                  if (next && activeSourceIndex === null && message.sources?.[0]) {
                    setActiveSourceIndex(message.sources[0].index);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-blue-400" />
                <span>
                  {sourcesCount} {sourcesCount === 1 ? 'source' : 'sources'}
                </span>
                {showSources ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            )}

            {message.content && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-blue-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}

            {message.content && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>

          {showSources && message.sources && message.sources.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {message.sources.map((src) => {
                  const isOpen = activeSourceIndex === src.index;
                  return (
                    <button
                      key={`${src.doc_id}-${src.index}`}
                      type="button"
                      onClick={() => setActiveSourceIndex(src.index)}
                      className={`rounded-md px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                        isOpen
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium border border-slate-200 dark:border-slate-700'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {src.index}. {src.category}
                    </button>
                  );
                })}
              </div>

              {selectedSource && (
                <div className="border-t border-slate-200/80 dark:border-slate-800 pt-2.5 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {selectedSource.title} — {selectedSource.section}
                  </div>
                  <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <MarkdownRenderer content={selectedSource.excerpt} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
