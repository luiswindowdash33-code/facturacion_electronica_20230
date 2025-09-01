import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://anwtbacaozvwcoidircn.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFud3RiYWNhb3p2d2NvaWRpcmNuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE0MDQ3NjksImV4cCI6MjA2Njk4MDc2OX0.57NMXjxLowHfAGEJhD8XpYJbQvtg2q1rnN3zb0Zss8o';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// This client is safe to use in client-side code
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);

// This function should only be used in server-side code (Server Components, Server Actions, API routes)
export function createSupabaseServerClient() {
  if (!supabaseServiceRoleKey) {
    // It's better to throw an error than to silently fail or use a less privileged key.
    // This ensures that server-side operations that require elevated privileges won't run
    // without the necessary configuration, which is a safer default.
    throw new Error("Supabase service role key is not defined. This is required for server-side operations.");
  }
  return createClient(supabaseUrl, supabaseServiceRoleKey);
}
