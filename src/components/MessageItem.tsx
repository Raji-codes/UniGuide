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
        <div className="rounded-xl bg-[#EFECE5] dark:bg-stone-900 px-4 py-3 text-[15px] font-medium leading-relaxed text-stone-900 dark:text-stone-100">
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
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 cursor-pointer"
          >
            {showThinking ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Notes</span>
          </button>
          {showThinking && (
            <div className="mt-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-100/60 dark:bg-stone-900/50 px-3.5 py-2.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400 whitespace-pre-wrap">
              {message.thinking}
            </div>
          )}
        </div>
      )}

      {message.retrievalOnly && (
        <div className="flex items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-100/70 dark:bg-stone-900 px-3.5 py-2.5 text-xs text-stone-700 dark:text-stone-300">
          <Info className="h-4 w-4 shrink-0 text-stone-500 dark:text-stone-400" />
          <span>Showing matching sections from the handbook.</span>
        </div>
      )}

      {message.error ? (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          {message.error}
        </div>
      ) : (
        message.content && (
          <div className="text-stone-800 dark:text-stone-200">
            <MarkdownRenderer content={message.content} />
            {isStreaming && (
              <span className="ml-1 inline-block h-4 w-1.5 align-middle bg-[#1B4D3E] dark:bg-emerald-400 animate-pulse" />
            )}
          </div>
        )
      )}

      {/* Clean Action & On-Demand Sources Row */}
      {!isStreaming && (message.content || sourcesCount > 0) && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 dark:text-stone-400">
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
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#1B4D3E] dark:text-emerald-400" />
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
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-stone-200/60 hover:text-stone-900 dark:hover:bg-stone-800 dark:hover:text-stone-100 transition-colors cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#1B4D3E] dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}

            {message.content && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-stone-200/60 hover:text-stone-900 dark:hover:bg-stone-800 dark:hover:text-stone-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>

          {showSources && message.sources && message.sources.length > 0 && (
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-[#F4F2EC]/70 dark:bg-stone-900/70 p-3.5 space-y-3">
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
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-medium border border-stone-200 dark:border-stone-700'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      {src.index}. {src.category}
                    </button>
                  );
                })}
              </div>

              {selectedSource && (
                <div className="border-t border-stone-200/80 dark:border-stone-800 pt-2.5 space-y-1.5">
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    {selectedSource.title} — {selectedSource.section}
                  </div>
                  <div className="text-xs leading-relaxed text-stone-700 dark:text-stone-300">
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
