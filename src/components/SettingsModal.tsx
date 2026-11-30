import React, {useState} from 'react';
import {Check, Copy, RefreshCw, X} from 'lucide-react';
import {BackendStatus, RagSettings} from '../types/rag';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: RagSettings;
  onUpdateSettings: (next: RagSettings) => void;
  status: BackendStatus;
  onTestConnections: () => Promise<void>;
  testing: boolean;
}

function CopyCommand({label, command}: {label: string; command: string}) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3">
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
        <span>{label}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(command);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto font-mono text-xs text-slate-200">{command}</pre>
    </div>
  );
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  status,
  onTestConnections,
  testing,
}) => {
  const [tab, setTab] = useState<'general' | 'setup'>('general');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/60" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-slate-900 dark:text-slate-100 shadow-xl">
        <div className="flex items-center justify-between pb-4">
          <h2 className="text-base font-bold tracking-tight">Model & Local Setup</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'general'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Connection & Model
          </button>
          <button
            type="button"
            onClick={() => setTab('setup')}
            className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'setup'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Terminal Commands
          </button>
        </div>

        {tab === 'general' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">FastAPI + ChromaDB</div>
                <div
                  className={`mt-0.5 text-xs font-semibold ${
                    status.fastapiReachable
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {status.fastapiReachable ? 'Connected' : 'Offline'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Ollama Gemma</div>
                <div
                  className={`mt-0.5 text-xs font-semibold ${
                    status.ollamaReachable
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {status.ollamaReachable ? 'Connected' : 'Offline'}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Gemma Model
              </label>
              <input
                type="text"
                value={settings.model}
                onChange={(e) => onUpdateSettings({...settings, model: e.target.value})}
                list="ollama-models-list"
                placeholder="gemma4"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              <datalist id="ollama-models-list">
                {status.availableModels.map((m) => (
                  <option key={m} value={m} />
                ))}
                <option value="gemma4" />
                <option value="gemma4:e4b" />
                <option value="gemma3" />
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Ollama URL
              </label>
              <input
                type="text"
                value={settings.ollamaUrl}
                onChange={(e) => onUpdateSettings({...settings, ollamaUrl: e.target.value})}
                placeholder="http://localhost:11434"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                FastAPI Backend URL
              </label>
              <input
                type="text"
                value={settings.fastapiUrl}
                onChange={(e) => onUpdateSettings({...settings, fastapiUrl: e.target.value})}
                placeholder="http://localhost:8000"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={testing}
                onClick={onTestConnections}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
                <span>{testing ? 'Checking...' : 'Reconnect'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <CopyCommand
              label="1. Start Ollama with Gemma 4"
              command={'ollama pull gemma4 && ollama pull nomic-embed-text\nOLLAMA_ORIGINS="*" ollama serve'}
            />
            <CopyCommand
              label="2. Start FastAPI + ChromaDB Backend"
              command={'cd backend && pip install -r requirements.txt\npython ingest.py && uvicorn main:app --host 0.0.0.0 --port 8000 --reload'}
            />
          </div>
        )}
      </div>
    </div>
  );
};
