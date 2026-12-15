"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

// A sign-in link from the login page lands here (via /auth/callback, which
// passes the URL fragment through) with the session in the fragment. Store it
// in this browser's cookies, then let /auth/callback finish: it sets up the
// profile on a first sign-in and goes to the dashboard.
export default function ConfirmClient() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (!access_token || !refresh_token) {
      window.location.replace("/login?error=link_expired");
      return;
    }
    createClient()
      .auth.setSession({ access_token, refresh_token })
      .then(({ error }) => {
        window.location.replace(
          error ? "/login?error=link_expired" : "/auth/callback"
        );
      });
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-pink-400" />
    </div>
  );
}
