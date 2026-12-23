import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

/** False for blank or placeholder credentials: the app runs in Local Guest Mode. */
export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabasePublishableKey &&
    !supabaseUrl.includes('your-project')
);

if (!isSupabaseConfigured && import.meta.env.DEV) {
  console.info(
    'Supabase not configured: running in Local Guest Mode. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable sign-in.'
  );
}

// createClient throws on an empty URL, so use an inert placeholder when
// unconfigured. No code path calls it in that case (see isSupabaseConfigured).
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'http://localhost:54321',
  isSupabaseConfigured ? supabasePublishableKey : 'guest-mode-placeholder-key'
);
