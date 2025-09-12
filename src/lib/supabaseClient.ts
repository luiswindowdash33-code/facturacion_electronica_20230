import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://anwtbacaozvwcoidircn.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFud3RiYWNhb3p2d2NvaWRpcmNuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE0MDQ3NjksImV4cCI6MjA2Njk4MDc2OX0.57NMXjxLowHfAGEJhD8XpYJbQvtg2q1rnN3zb0Zss8o';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFud3RiYWNhb3p2d2NvaWRpcmNuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1MTQwNDc2OSwiZXhwIjoyMDY2OTgwNzY5fQ.GjHkUtOYEaxkRAGs5DQmMxGg0k4382qjCFCg5ySFEOI';

// This client is safe to use in client-side code
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);

// This function should only be used in server-side code (Server Components, Server Actions, API routes)
export function createSupabaseServerClient() {
  if (!supabaseServiceRoleKey) {
    throw new Error('Supabase service role key is not configured. Please set SUPABASE_SERVICE_ROLE_KEY environment variable.');
  }
  return createClient(supabaseUrl, supabaseServiceRoleKey);
}
