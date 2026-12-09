import {createClient, SupabaseClient, User} from '@supabase/supabase-js';

export type UserRole = 'student' | 'faculty';

export interface AppUserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  semester?: string;
}

export const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
export const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const supabaseKey = supabaseAnonKey;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function extractUserProfile(user: User): AppUserProfile {
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const rawRole = typeof meta.role === 'string' ? meta.role.toLowerCase() : 'student';
  const role: UserRole = rawRole === 'faculty' ? 'faculty' : 'student';

  const fallbackName = user.email ? user.email.split('@')[0] : 'MCA User';
  const fullName =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : fallbackName;

  const semester =
    typeof meta.semester === 'string' && meta.semester.trim()
      ? meta.semester.trim()
      : 'Semester III';

  return {
    id: user.id,
    email: user.email || '',
    fullName,
    role,
    semester: role === 'student' ? semester : undefined,
  };
}
