import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Database } from '../types/supabase';

// Fallback to hardcoded values if env vars fail to load in web preview
export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://otcfegjzfipuyripbpjk.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im90Y2ZlZ2p6ZmlwdXlyaXBicGprIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMDY4MzMsImV4cCI6MjExMTg4MjgzM30.eL-mz6P_QxABna9cr0fXNazocVBLcLe3w3Zr9nzjyCA';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase URL or Anon Key is missing. Check your .env file.');
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
