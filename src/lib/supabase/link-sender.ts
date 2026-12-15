import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Sends sign-in emails whose link works in any browser.
//
// The normal browser client uses PKCE: the link can only be finished in the
// browser that asked for it, so tapping it inside the Gmail app (or opening it
// on another device) failed as "expired". A client on the implicit flow gets a
// link that carries the session itself (in the URL fragment), which
// /auth/confirm stores. It keeps no session of its own.
export function createLinkSender() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        flowType: "implicit",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}
