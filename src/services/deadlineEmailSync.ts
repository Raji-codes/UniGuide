import {AppUserProfile, supabase, supabaseAnonKey, supabaseUrl} from '../lib/supabase';
import {DeadlineItem} from './deadlineService';

const EMAIL_PREF_KEY_PREFIX = 'uniguide_email_reminders_v1_';

export function loadEmailRemindersEnabled(userId?: string): boolean {
  if (!userId) return true;
  try {
    const raw = localStorage.getItem(`${EMAIL_PREF_KEY_PREFIX}${userId}`);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveEmailRemindersEnabled(userId: string, enabled: boolean): void {
  try {
    localStorage.setItem(`${EMAIL_PREF_KEY_PREFIX}${userId}`, String(enabled));
  } catch {
    // Ignore storage quota errors
  }
}

export async function syncDeadlinesToSupabase(
  user: AppUserProfile | null,
  deadlines: DeadlineItem[],
  dismissedIds: Set<string>,
  emailEnabled: boolean,
): Promise<{ok: boolean; tableMissing?: boolean}> {
  if (!supabase || !user?.id || !user.email) {
    return {ok: false};
  }

  const activeItems = deadlines.filter((item) => !dismissedIds.has(item.id));
  const activeKeys = new Set(activeItems.map((item) => item.id));

  try {
    if (activeItems.length > 0) {
      const payload = activeItems.map((item) => ({
        user_id: user.id,
        user_email: user.email,
        deadline_key: item.id,
        title: item.title,
        due_date: item.dateIso,
        category: item.category || 'Notices',
        source_title: item.sourceTitle || 'Personal Reminder',
        is_custom: Boolean(item.isCustom),
        email_enabled: emailEnabled,
      }));

      const {error: upsertError} = await supabase
        .from('deadline_reminders')
        .upsert(payload, {onConflict: 'user_id,deadline_key'});

      if (upsertError) {
        const missing =
          upsertError.code === '42P01' ||
          upsertError.code === 'PGRST205' ||
          upsertError.message.toLowerCase().includes('deadline_reminders');
        return {ok: false, tableMissing: missing};
      }
    }

    const {data: existingRows, error: selectError} = await supabase
      .from('deadline_reminders')
      .select('id, deadline_key')
      .eq('user_id', user.id);

    if (!selectError && Array.isArray(existingRows)) {
      const staleIds = existingRows
        .filter((row) => !activeKeys.has(String(row.deadline_key)))
        .map((row) => row.id);

      if (staleIds.length > 0) {
        await supabase
          .from('deadline_reminders')
          .delete()
          .in('id', staleIds)
          .eq('user_id', user.id);
      }
    }

    return {ok: true};
  } catch {
    return {ok: false};
  }
}

export async function triggerDeadlineEmailNow(
  testMode = true,
): Promise<{ok: boolean; message: string}> {
  if (!supabase || !supabaseUrl || !supabaseAnonKey) {
    return {ok: false, message: 'Supabase is not configured.'};
  }

  try {
    const {data: sessionData} = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      return {ok: false, message: 'Please sign in again before sending a test email.'};
    }

    const endpoint = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/send-deadline-reminders`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({test: testMode}),
    });

    const rawText = await res.text().catch(() => '');
    let parsed: {error?: string; message?: string; msg?: string} | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as {error?: string; message?: string; msg?: string};
      } catch {
        parsed = null;
      }
    }

    const detail = parsed?.error || parsed?.message || parsed?.msg || rawText;

    if (!res.ok) {
      if (res.status === 404) {
        return {
          ok: false,
          message: 'Edge Function "send-deadline-reminders" not found (404). Check deployment.',
        };
      }
      if (detail.toLowerCase().includes('invalid jwt')) {
        return {
          ok: false,
          message:
            'Turn OFF "Enforce JWT Verification" in Supabase -> Edge Functions -> send-deadline-reminders -> Details.',
        };
      }
      return {
        ok: false,
        message: detail
          ? `HTTP ${res.status}: ${detail}`
          : `HTTP ${res.status}: Edge Function failed (check Supabase -> Edge Functions -> Logs).`,
      };
    }

    if (parsed?.error) {
      return {ok: false, message: String(parsed.error)};
    }

    return {
      ok: true,
      message: testMode
        ? 'Reminder email sent! Check your inbox.'
        : 'Due deadline emails sent.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to reach reminder service.',
    };
  }
}
