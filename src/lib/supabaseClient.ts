import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://anwtbacaozvwcoidircn.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFud3RiYWNhb3p2d2NvaWRpcmNuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE0MDQ3NjksImV4cCI6MjA2Njk4MDc2OX0.57NMXjxLowHfAGEJhD8XpYJbQvtg2q1rnN3zb0Zss8o';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// This client is safe to use in client-side code
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);

// This function should only be used in server-side code (Server Components, Server Actions, API routes)
export function createSupabaseServerClient() {
  // If the service role key is not available, fall back to the anon key.
  // This allows server-side operations to proceed with the same permissions as the client,
  // which is useful in environments where service key isn't configured.
  // This is safe because all sensitive operations are protected by RLS and RPC functions.
  const key = supabaseServiceRoleKey || supabaseAnonKey;
  return createClient(supabaseUrl, key);
}
