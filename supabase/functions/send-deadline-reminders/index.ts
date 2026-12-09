import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

interface DeadlineRow {
  id: string;
  user_id: string;
  user_email: string;
  title: string;
  due_date: string;
  category: string;
  source_title: string;
  is_custom: boolean;
  email_enabled: boolean;
  last_emailed_on: string | null;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {...corsHeaders, 'Content-Type': 'application/json'},
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function wrapBase64(b64: string): string {
  return b64.match(/.{1,76}/g)?.join('\r\n') || b64;
}

function sanitizeHeaderAddr(value: string): string {
  return value.replace(/[\r\n<>]/g, '').trim();
}

function toIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetweenIso(todayIso: string, dueIso: string): number {
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [dy, dm, dd] = dueIso.split('-').map(Number);
  const tMs = Date.UTC(ty, tm - 1, td);
  const dMs = Date.UTC(dy, dm - 1, dd);
  return Math.round((dMs - tMs) / (1000 * 60 * 60 * 24));
}

function formatUrgency(daysLeft: number): string {
  if (daysLeft <= 0) return 'Due today';
  if (daysLeft === 1) return 'Tomorrow';
  if (daysLeft === 2) return 'In 2 days';
  return `In ${daysLeft} days`;
}

function buildEmailHtml(items: DeadlineRow[], todayIso: string): string {
  const listItems = items
    .map((item) => {
      const daysLeft = daysBetweenIso(todayIso, item.due_date);
      const urgency = escapeHtml(formatUrgency(daysLeft));
      const title = escapeHtml(item.title);
      const dueDate = escapeHtml(item.due_date);
      const source = escapeHtml(item.source_title || 'UniGuide');
      const category = escapeHtml(item.category || 'Notices');
      return `
        <li style="margin-bottom:12px;padding:12px 14px;border:1px solid #E2E8F0;border-radius:8px;background:#F8FAFC;">
          <div style="font-size:12px;font-weight:600;color:#B45309;margin-bottom:4px;">${urgency} · ${dueDate} · ${category}</div>
          <div style="font-size:14px;font-weight:600;color:#0F172A;">${title}</div>
          <div style="font-size:12px;color:#64748B;margin-top:4px;">Source: ${source}</div>
        </li>
      `;
    })
    .join('');

  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0F172A;">
      <h2 style="margin:0 0 8px;font-size:20px;color:#1E3A8A;">UniGuide Deadline Reminder</h2>
      <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;">
        You have ${items.length} upcoming academic deadline${items.length === 1 ? '' : 's'} due within the next 2 days:
      </p>
      <ul style="list-style:none;padding:0;margin:0 0 20px;">
        ${listItems}
      </ul>
      <p style="margin:0;font-size:12px;color:#94A3B8;">
        Sent automatically by UniGuide. You can manage email alerts anytime in the Deadline Reminders menu.
      </p>
    </div>
  `;
}

async function sendViaGmailSmtp(
  gmailUser: string,
  gmailAppPassword: string,
  toEmail: string,
  subject: string,
  html: string,
): Promise<void> {
  const cleanUser = sanitizeHeaderAddr(gmailUser);
  const cleanTo = sanitizeHeaderAddr(toEmail);
  const cleanPass = gmailAppPassword.replace(/\s+/g, '');

  const conn = await Deno.connectTls({
    hostname: 'smtp.gmail.com',
    port: 465,
  });

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let readBuffer = '';

  const readReply = async (): Promise<{code: number; message: string}> => {
    const chunk = new Uint8Array(4096);
    while (true) {
      const lines = readBuffer.split('\r\n');
      if (lines.length > 1) {
        for (let i = 0; i < lines.length - 1; i++) {
          const line = lines[i];
          if (/^\d{3}\s/.test(line)) {
            const code = Number(line.slice(0, 3));
            const full = lines.slice(0, i + 1).join('\n');
            readBuffer = lines.slice(i + 1).join('\r\n');
            return {code, message: full};
          }
        }
      }
      const bytesRead = await conn.read(chunk);
      if (bytesRead === null) {
        throw new Error(`SMTP connection closed unexpectedly (${readBuffer.trim()})`);
      }
      readBuffer += decoder.decode(chunk.subarray(0, bytesRead));
    }
  };

  const sendCmd = async (cmd: string, expectedPrefixes: number[]): Promise<void> => {
    await conn.write(encoder.encode(`${cmd}\r\n`));
    const reply = await readReply();
    const prefix = Math.floor(reply.code / 100);
    if (!expectedPrefixes.includes(prefix)) {
      throw new Error(`Gmail SMTP error ${reply.code}: ${reply.message}`);
    }
  };

  try {
    const greeting = await readReply();
    if (Math.floor(greeting.code / 100) !== 2) {
      throw new Error(`Gmail SMTP greeting error ${greeting.code}: ${greeting.message}`);
    }

    await sendCmd('EHLO uniguide.local', [2]);
    await sendCmd('AUTH LOGIN', [3]);
    await sendCmd(toBase64Utf8(cleanUser), [3]);
    await sendCmd(toBase64Utf8(cleanPass), [2]);
    await sendCmd(`MAIL FROM:<${cleanUser}>`, [2]);
    await sendCmd(`RCPT TO:<${cleanTo}>`, [2]);
    await sendCmd('DATA', [3]);

    const encodedSubject = `=?UTF-8?B?${toBase64Utf8(subject.replace(/[\r\n]/g, ' '))}?=`;
    const encodedHtml = wrapBase64(toBase64Utf8(html));
    const messagePayload = [
      `From: UniGuide <${cleanUser}>`,
      `To: <${cleanTo}>`,
      `Subject: ${encodedSubject}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      encodedHtml,
      '.',
    ].join('\r\n');

    await sendCmd(messagePayload, [2]);
    await sendCmd('QUIT', [2]).catch(() => {});
  } finally {
    try {
      conn.close();
    } catch {
      // Ignore close errors
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {headers: corsHeaders});
  }
  if (req.method !== 'POST') {
    return jsonResponse({error: 'Method not allowed'}, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const gmailUser = (Deno.env.get('GMAIL_USER') || '').trim();
    const gmailAppPassword = Deno.env.get('GMAIL_APP_PASSWORD') || '';
    const cronSecret = Deno.env.get('CRON_SECRET') || '';

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({error: 'Supabase environment variables are missing.'}, 500);
    }
    if (!gmailUser || !gmailAppPassword) {
      return jsonResponse(
        {
          error:
            'GMAIL_USER and GMAIL_APP_PASSWORD secrets are not configured in Supabase Edge Function Secrets.',
        },
        500,
      );
    }

    const authHeader = req.headers.get('Authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearerToken) {
      return jsonResponse({error: 'Missing Authorization header.'}, 401);
    }

    let body: {test?: boolean} = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {persistSession: false},
    });

    const isCronCall =
      (Boolean(cronSecret) && bearerToken === cronSecret) || bearerToken === serviceRoleKey;

    let scopedUserId: string | null = null;
    let scopedUserEmail: string | null = null;

    if (!isCronCall) {
      const {data: userData, error: userErr} = await supabaseAdmin.auth.getUser(bearerToken);
      if (userErr || !userData?.user || !userData.user.email) {
        return jsonResponse({error: 'Unauthorized user session.'}, 401);
      }
      scopedUserId = userData.user.id;
      scopedUserEmail = userData.user.email;
    }

    const now = new Date();
    const todayIso = toIsoDate(now);
    const twoDaysOut = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const twoDaysIso = toIsoDate(twoDaysOut);

    let query = supabaseAdmin
      .from('deadline_reminders')
      .select('id, user_id, user_email, title, due_date, category, source_title, is_custom, email_enabled, last_emailed_on')
      .eq('email_enabled', true)
      .gte('due_date', todayIso);

    if (scopedUserId) {
      query = query.eq('user_id', scopedUserId);
    }

    if (!body.test) {
      query = query.lte('due_date', twoDaysIso);
    }

    const {data: rows, error: queryErr} = await query.order('due_date', {ascending: true});
    if (queryErr) {
      return jsonResponse({error: queryErr.message}, 500);
    }

    const candidates = ((rows || []) as DeadlineRow[]).filter((row) => {
      if (body.test) return true;
      return row.last_emailed_on !== todayIso;
    });

    if (candidates.length === 0) {
      if (body.test && scopedUserEmail) {
        const sampleRow: DeadlineRow = {
          id: 'test',
          user_id: scopedUserId || '',
          user_email: scopedUserEmail,
          title: 'Sample UniGuide 2-Day Deadline Alert',
          due_date: twoDaysIso,
          category: 'Notices',
          source_title: 'UniGuide Email Verification',
          is_custom: false,
          email_enabled: true,
          last_emailed_on: null,
        };
        try {
          await sendViaGmailSmtp(
            gmailUser,
            gmailAppPassword,
            scopedUserEmail,
            'UniGuide Test · Gmail SMTP Reminders Connected',
            buildEmailHtml([sampleRow], todayIso),
          );
          return jsonResponse({sent: 1, test: true, recipient: scopedUserEmail});
        } catch (err) {
          console.error('Test email SMTP error:', err);
          return jsonResponse(
            {error: err instanceof Error ? err.message : 'Failed to send test email via Gmail SMTP'},
            502,
          );
        }
      }
      return jsonResponse({sent: 0, message: 'No due reminders within 2 days.'});
    }

    const groupedByUser = new Map<string, {email: string; items: DeadlineRow[]}>();
    for (const row of candidates) {
      const email = scopedUserEmail || row.user_email;
      if (!email) continue;
      const existing = groupedByUser.get(row.user_id);
      if (existing) {
        existing.items.push(row);
      } else {
        groupedByUser.set(row.user_id, {email, items: [row]});
      }
    }

    let emailsSent = 0;
    const errors: string[] = [];

    for (const [, group] of groupedByUser.entries()) {
      const itemsToSend = body.test ? group.items.slice(0, 5) : group.items;
      const subject =
        itemsToSend.length === 1
          ? `UniGuide Reminder (${formatUrgency(daysBetweenIso(todayIso, itemsToSend[0].due_date))}): ${itemsToSend[0].title}`
          : `UniGuide Reminder: ${itemsToSend.length} deadlines due within 2 days`;

      try {
        await sendViaGmailSmtp(
          gmailUser,
          gmailAppPassword,
          group.email,
          subject,
          buildEmailHtml(itemsToSend, todayIso),
        );
        emailsSent += 1;

        if (!body.test) {
          const sentIds = itemsToSend.map((item) => item.id);
          await supabaseAdmin
            .from('deadline_reminders')
            .update({last_emailed_on: todayIso})
            .in('id', sentIds);
        }
      } catch (err) {
        console.error('Gmail SMTP send error:', err);
        errors.push(err instanceof Error ? err.message : 'Failed to send email via Gmail SMTP');
      }
    }

    if (emailsSent === 0 && errors.length > 0) {
      return jsonResponse({error: errors[0]}, 502);
    }

    return jsonResponse({
      sent: emailsSent,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    console.error('Unhandled send-deadline-reminders error:', err);
    return jsonResponse(
      {error: err instanceof Error ? err.message : 'Unexpected Edge Function error'},
      500,
    );
  }
});
