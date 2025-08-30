import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://jczpigncbsysoodrprvy.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpjenBpZ25jYnN5c29vZHJwcnZ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDk4MjQzNDIsImV4cCI6MjAyNTQwMDM0Mn0.2Hq4iB3D4V-92Ev_oPgpJ-i2r2Y2j3f0i5s_1ZJ13rA';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL and Anon Key must be defined');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
