import React, {useEffect, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderUp,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {MCA_CATEGORIES, SEED_DOCUMENTS} from '../data/mcaKnowledgeBase';
import {
  BackendStatus,
  CategoryFilter,
  DocCategory,
  KnowledgeDocument,
  RagSettings,
} from '../types/rag';
import {UserRole} from '../lib/supabase';
import {
  ingestFileDocument,
  ingestTextDocument,
  removeDocument,
  restoreDefaultDocuments,
} from '../services/ragClient';
import {MarkdownRenderer} from './MarkdownRenderer';

interface KnowledgeBaseViewProps {
  documents: KnowledgeDocument[];
  activeCategory: CategoryFilter;
  onCategoryChange: (cat: CategoryFilter) => void;
  settings: RagSettings;
  status: BackendStatus;
  userRole: UserRole;
  onRefreshDocuments: () => Promise<void>;
}

export const KnowledgeBaseView: React.FC<KnowledgeBaseViewProps> = ({
  documents,
  activeCategory,
  onCategoryChange,
  settings,
  status,
  userRole,
  onRefreshDocuments,
}) => {
  const isFaculty = userRole === 'faculty';
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<DocCategory>('Notices');
  const [newContent, setNewContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<KnowledgeDocument | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!pendingDeleteDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setPendingDeleteDoc(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeleteDoc, busy]);

  const filteredDocs = documents.filter((doc) => {
    const matchesCat = activeCategory === 'All' || doc.category === activeCategory;
    if (!matchesCat) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q) ||
      doc.chunks.some((c) => c.content.toLowerCase().includes(q))
    );
  });

  const handleAddText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || newContent.trim().length < 20) {
      setFeedback({type: 'err', text: 'Please add a title and at least a short paragraph.'});
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await ingestTextDocument(
        settings,
        status.fastapiReachable,
        newTitle,
        newCategory,
        newContent,
      );
      setFeedback({type: 'ok', text: 'Added to UniGuide handbooks.'});
      setNewTitle('');
      setNewContent('');
      setShowAddForm(false);
      await onRefreshDocuments();
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Could not save document.'});
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      await ingestFileDocument(
        settings,
        status.fastapiReachable,
        file,
        newCategory,
      );
      setFeedback({type: 'ok', text: `"${file.name}" is now searchable in UniGuide.`});
      await onRefreshDocuments();
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Upload failed.'});
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (docId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await removeDocument(settings, status.fastapiReachable, docId);
      if (expandedDocId === docId) {
        setExpandedDocId(null);
      }
      setPendingDeleteDoc(null);
      setFeedback({type: 'ok', text: 'Document removed.'});
      await onRefreshDocuments();
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Could not remove document.'});
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await restoreDefaultDocuments(settings, status.fastapiReachable);
      setFeedback({type: 'ok', text: 'Default handbooks restored.'});
      await onRefreshDocuments();
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Could not restore defaults.'});
    } finally {
      setBusy(false);
    }
  };

  const hasMissingSeedDocs = SEED_DOCUMENTS.some(
    (seed) => !documents.some((doc) => doc.doc_id === seed.doc_id),
  );

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Handbooks & Notices
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isFaculty
              ? 'Read official MCA circulars or upload new updates for students.'
              : 'Read official MCA circulars, timetables, and department guidelines.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasMissingSeedDocs && (
            <button
              type="button"
              disabled={busy}
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restore defaults</span>
            </button>
          )}
          {isFaculty && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.md,.txt,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <FolderUp className="h-3.5 w-3.5" />
                <span>{busy ? 'Reading...' : 'Upload file'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172554] dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Post notice</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAddText}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Post a new notice or policy
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Title (e.g., Semester II Practical Dates)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E3A8A] dark:focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as DocCategory)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E3A8A] dark:focus:border-blue-500 focus:outline-none"
              >
                {MCA_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            rows={4}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Write or paste the circular details, dates, or policy rules..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#1E3A8A] dark:focus:border-blue-500 focus:outline-none"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#1E3A8A] dark:bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-[#172554] dark:hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save notice'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 p-1">
          {(['All', ...MCA_CATEGORIES] as CategoryFilter[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryChange(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeCategory === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter documents..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-[#1E3A8A] dark:focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No matching documents
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Try clearing your filter or posting a new notice.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredDocs.map((doc) => {
            const isExpanded = expandedDocId === doc.doc_id;
            const fullContent = doc.chunks.map((c) => c.content).join('\n\n');

            return (
              <div key={doc.doc_id}>
                <div className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <button
                    type="button"
                    onClick={() => setExpandedDocId(isExpanded ? null : doc.doc_id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="text-slate-400 shrink-0">
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {doc.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {doc.category}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPendingDeleteDoc(doc)}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    aria-label={`Delete ${doc.title}`}
                    title={`Delete ${doc.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-5 py-4">
                    <MarkdownRenderer content={fullContent} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pendingDeleteDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4"
          onClick={() => {
            if (!busy) setPendingDeleteDoc(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-doc-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-lg space-y-4"
          >
            <div className="space-y-1.5">
              <h2
                id="delete-doc-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Delete document?
              </h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Are you sure you want to delete{' '}
                <span className="font-medium text-slate-900 dark:text-slate-200">
                  {pendingDeleteDoc.title}
                </span>
                ? This removes it from UniGuide&apos;s searchable handbooks.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingDeleteDoc(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDelete(pendingDeleteDoc.doc_id)}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
