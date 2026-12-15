import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const ALLOWED_REDIRECTS = ["/dashboard", "/dashboard/profile", "/dashboard/payments", "/dashboard/members", "/dashboard/calendar", "/dashboard/applications", "/dashboard/reports", "/dashboard/users", "/dashboard/messages"];

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/dashboard";

  // Validate redirect target to prevent open redirect attacks
  const next = ALLOWED_REDIRECTS.includes(rawNext) ? rawNext : "/dashboard";

  const supabase = await createClient();
  // A magic link arrives with ?code=. A sign-in by typed code (login page)
  // arrives already signed in, with no code, and only needs the profile step.
  const signedIn = code
    ? !(await supabase.auth.exchangeCodeForSession(code)).error
    : !!(await supabase.auth.getUser()).data.user;

  if (signedIn) {
      // Check if user has a profile — if not, try to create one from an approved application
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("id", user.id)
          .single();

        if (!profile) {
          const adminClient = createAdminClient();
          // Seed from an approved application (carries name / skills) if present.
          try {
            const { data: application } = await adminClient
              .from("applications")
              .select("id, email, first_name, last_name, playa_name, phone, skills")
              .eq("email", user.email!)
              .eq("status", "approved")
              .single();

            if (application) {
              await adminClient.rpc("create_profile_from_application", {
                p_user_id: user.id,
                p_email: application.email,
                p_first_name: application.first_name,
                p_last_name: application.last_name,
                p_playa_name: application.playa_name,
                p_phone: application.phone,
                p_skills: application.skills,
              });

              // Link application to profile
              await adminClient
                .from("applications")
                .update({ profile_id: user.id })
                .eq("id", application.id);
            }
          } catch (e) {
            console.error("[auth/callback] Profile creation error:", e);
          }

          // Members get a profile when their application is approved (or
          // above, from an approved application). Anyone still without one
          // isn't a member: an account left over from when the login page
          // could create accounts. Sign them out rather than make a profile,
          // which used to make them a member by default.
          const { data: seeded } = await adminClient
            .from("profiles")
            .select("id")
            .eq("id", user.id)
            .maybeSingle();
          if (!seeded) {
            await supabase.auth.signOut();
            return NextResponse.redirect(`${origin}/login?error=not_member`);
          }
        }
      }

      return NextResponse.redirect(`${origin}${next}`);
  }

  // No code and no session: a link sent by the login page carries the session
  // in the URL fragment, which the server can't see. The browser keeps the
  // fragment across this redirect, and /auth/confirm reads it (it sends the
  // person to the login page if there's nothing there).
  if (!code) return NextResponse.redirect(`${origin}/auth/confirm`);

  return NextResponse.redirect(`${origin}/login?error=link_expired`);
}
