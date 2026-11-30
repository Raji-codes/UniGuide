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
import {ChatMessage, RetrievedSource} from '../types/rag';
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

  const selectedSource: RetrievedSource | undefined =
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
          <span>Showing matching pages directly from the MCA handbook.</span>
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

      {/* Referenced Handbook Sections */}
      {message.sources && message.sources.length > 0 && (
        <div className="pt-2 space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-stone-500 dark:text-stone-400">
              <BookOpen className="h-3.5 w-3.5" />
              <span>From the handbook:</span>
            </span>
            {message.sources.map((src) => {
              const isOpen = activeSourceIndex === src.index;
              return (
                <button
                  key={`${src.doc_id}-${src.index}`}
                  type="button"
                  onClick={() =>
                    setActiveSourceIndex(isOpen ? null : src.index)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors cursor-pointer ${
                    isOpen
                      ? 'bg-[#1B4D3E]/10 dark:bg-emerald-900/40 text-[#1B4D3E] dark:text-emerald-300 font-medium'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800 underline decoration-stone-300 dark:decoration-stone-700 underline-offset-4'
                  }`}
                >
                  <span className="font-mono text-[11px]">{src.index}.</span>
                  <span className="truncate max-w-[220px]">{src.section}</span>
                </button>
              );
            })}
          </div>

          {selectedSource && (
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-[#F4F2EC]/70 dark:bg-stone-900/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs text-stone-500 dark:text-stone-400">
                <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                  {selectedSource.title}
                </span>
                <span className="shrink-0">{selectedSource.category}</span>
              </div>
              <div className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                <MarkdownRenderer content={selectedSource.excerpt} />
              </div>
            </div>
          )}
        </div>
      )}

      {!isStreaming && message.content && (
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-200/60 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100 transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#1B4D3E] dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-200/60 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Ask again</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
