import React, {useEffect, useRef, useState} from 'react';
import {
  Bell,
  BellRing,
  Clock,
  Mail,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  DeadlineItem,
  getUrgencyLabel,
  toDateIso,
} from '../services/deadlineService';

interface DeadlinesPopoverProps {
  urgentDeadlines: DeadlineItem[];
  upcomingDeadlines: DeadlineItem[];
  dismissedIds: Set<string>;
  onDismiss: (id: string) => void;
  onAddCustom: (title: string, dateIso: string) => void;
  onDeleteCustom: (id: string) => void;
  onAskAboutDeadline: (item: DeadlineItem) => void;
  userEmail: string;
  emailRemindersEnabled: boolean;
  onToggleEmailReminders: () => void;
  onSendTestEmail: () => Promise<{ok: boolean; message: string}>;
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
}

function defaultTwoDaysFromNowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return toDateIso(d);
}

export const DeadlinesPopover: React.FC<DeadlinesPopoverProps> = ({
  urgentDeadlines,
  upcomingDeadlines,
  dismissedIds,
  onDismiss,
  onAddCustom,
  onDeleteCustom,
  onAskAboutDeadline,
  userEmail,
  emailRemindersEnabled,
  onToggleEmailReminders,
  onSendTestEmail,
  open,
  onToggleOpen,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDate, setCustomDate] = useState(defaultTwoDaysFromNowIso);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ok: boolean; text: string} | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  });

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open, onClose]);

  const activeUrgentCount = urgentDeadlines.filter((d) => !dismissedIds.has(d.id)).length;

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission prompt failures
    }
  };

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || !customDate) return;
    onAddCustom(customTitle.trim(), customDate);
    setCustomTitle('');
    setCustomDate(defaultTwoDaysFromNowIso());
    setShowAddForm(false);
  };

  const handleTestEmailClick = async () => {
    setSendingEmail(true);
    setEmailStatus(null);
    try {
      const result = await onSendTestEmail();
      setEmailStatus({ok: result.ok, text: result.message});
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Deadline reminders"
        aria-expanded={open}
        className={`relative inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
          activeUrgentCount > 0
            ? 'text-[#1E3A8A] dark:text-blue-300 bg-blue-50/80 dark:bg-blue-950/50 hover:bg-blue-100/80 dark:hover:bg-blue-900/50'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        {activeUrgentCount > 0 ? (
          <BellRing className="h-4 w-4" />
        ) : (
          <Bell className="h-4 w-4" />
        )}
        {activeUrgentCount > 0 && (
          <span className="tabular-nums font-semibold">{activeUrgentCount}</span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 z-50 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Deadline Reminders
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Alerts trigger automatically within 2 days
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  Enable alerts
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md bg-[#1E3A8A] dark:bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#172554] dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleSubmitCustom}
              className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-3.5 space-y-2.5"
            >
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Deadline title (e.g., Lab Record Submission)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-[#1E3A8A] dark:focus:border-blue-500 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customDate}
                  min={toDateIso(new Date())}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 tabular-nums focus:border-[#1E3A8A] dark:focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-md px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!customTitle.trim() || !customDate}
                  className="rounded-md bg-[#1E3A8A] dark:bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#172554] dark:hover:bg-blue-500 disabled:opacity-40 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {urgentDeadlines.length === 0 && upcomingDeadlines.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  No upcoming deadlines found
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Upload notices with dates or add a personal deadline above.
                </p>
              </div>
            ) : (
              <>
                {urgentDeadlines.length > 0 && (
                  <div className="p-3 space-y-2">
                    <div className="px-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      Due within 2 days
                    </div>
                    {urgentDeadlines.map((item) => {
                      const isDismissed = dismissedIds.has(item.id);
                      return (
                        <div
                          key={item.id}
                          className={`rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 transition-colors ${
                            isDismissed
                              ? 'bg-slate-50/70 dark:bg-slate-950/40 opacity-70'
                              : 'bg-amber-50/55 dark:bg-amber-950/20'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>{getUrgencyLabel(item.daysLeft)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{item.displayDate}</span>
                              </div>
                              <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                {item.title}
                              </div>
                            </div>

                            {item.isCustom ? (
                              <button
                                type="button"
                                onClick={() => onDeleteCustom(item.id)}
                                className="rounded p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                                aria-label={`Delete ${item.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              !isDismissed && (
                                <button
                                  type="button"
                                  onClick={() => onDismiss(item.id)}
                                  className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                                  aria-label={`Dismiss ${item.title}`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate">{item.sourceTitle}</span>
                            <button
                              type="button"
                              onClick={() => {
                                onAskAboutDeadline(item);
                                onClose();
                              }}
                              className="font-medium text-[#1E3A8A] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Ask UniGuide
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {upcomingDeadlines.length > 0 && (
                  <div className="p-3 space-y-2">
                    <div className="px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Later upcoming
                    </div>
                    <div className="space-y-1.5">
                      {upcomingDeadlines.slice(0, 6).map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-2 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>{getUrgencyLabel(item.daysLeft)}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{item.displayDate}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onAskAboutDeadline(item);
                                onClose();
                              }}
                              className="mt-0.5 block w-full text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:text-[#1E3A8A] dark:hover:text-blue-400 truncate cursor-pointer"
                            >
                              {item.title}
                            </button>
                          </div>
                          {item.isCustom && (
                            <button
                              type="button"
                              onClick={() => onDeleteCustom(item.id)}
                              className="rounded p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                              aria-label={`Delete ${item.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex min-w-0 items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailRemindersEnabled}
                  onChange={onToggleEmailReminders}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#1E3A8A] focus:ring-[#1E3A8A] cursor-pointer"
                />
                <span className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                  Daily email alerts{userEmail ? ` · ${userEmail}` : ''}
                </span>
              </label>
              <button
                type="button"
                disabled={sendingEmail || !userEmail}
                onClick={handleTestEmailClick}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Mail className="h-3 w-3" />
                <span>{sendingEmail ? 'Sending...' : 'Test email'}</span>
              </button>
            </div>
            {emailStatus && (
              <p
                className={`text-[11px] leading-snug ${
                  emailStatus.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {emailStatus.text}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
