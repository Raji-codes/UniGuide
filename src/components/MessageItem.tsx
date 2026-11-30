import React, {useState} from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  RefreshCw,
} from 'lucide-react';
import {ChatMessage, RetrievedSource} from '../types/rag';
import {MarkdownRenderer} from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  isStreaming?: boolean;
  onRegenerate?: () => void;
  onOpenSetup?: () => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  isStreaming,
  onRegenerate,
  onOpenSetup,
}) => {
  const [copied, setCopied] = useState(false);
  const [showThinking, setShowThinking] = useState(false);
  const [activeSourceIndex, setActiveSourceIndex] = useState<number | null>(null);

  if (message.role === 'user') {
    return (
      <div className="flex justify-end py-3">
        <div className="max-w-[80%] rounded-2xl bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-[15px] leading-relaxed text-white">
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
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            {showThinking ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Reasoning</span>
          </button>
          {showThinking && (
            <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
              {message.thinking}
            </div>
          )}
        </div>
      )}

      {message.retrievalOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Local Gemma model is offline. Showing matching sections from college documents.</span>
          </span>
          {onOpenSetup && (
            <button
              type="button"
              onClick={onOpenSetup}
              className="font-semibold underline underline-offset-2 hover:opacity-80 whitespace-nowrap cursor-pointer"
            >
              Connect Ollama
            </button>
          )}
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
              <span className="ml-1 inline-block h-4 w-1.5 align-middle bg-blue-600 dark:bg-blue-400 animate-pulse" />
            )}
          </div>
        )
      )}

      {/* Compact Source Strip with On-Demand Excerpt Viewer */}
      {message.sources && message.sources.length > 0 && (
        <div className="pt-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-500 dark:text-slate-400">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Sources:</span>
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
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                    isOpen
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                    {src.index}
                  </span>
                  <span className="truncate max-w-[200px]">{src.section}</span>
                </button>
              );
            })}
          </div>

          {selectedSource && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {selectedSource.title}
                </span>
                <span className="shrink-0">{selectedSource.category}</span>
              </div>
              <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                <MarkdownRenderer content={selectedSource.excerpt} />
              </div>
            </div>
          )}
        </div>
      )}

      {!isStreaming && message.content && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
