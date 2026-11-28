/**
 * Supabase settings. Copy both values from Supabase → Project Settings → API.
 *
 * The anon key is designed to be public: data is protected by the Row Level
 * Security policies in supabase/schema.sql.
 * Leave them empty to run the app in demo mode (data stays in this browser).
 */
window.APP_CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
};
