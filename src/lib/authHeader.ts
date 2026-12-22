import { supabase } from '@/lib/supabase';

/**
 * Proof of who is asking, for calls to the Closette server. getSession also
 * renews a token that has run out.
 */
export async function authHeader(signInMessage: string): Promise<{ Authorization: string }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error(signInMessage);
  return { Authorization: `Bearer ${token}` };
}
