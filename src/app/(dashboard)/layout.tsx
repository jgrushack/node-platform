import { createClient } from "@/lib/supabase/server";
import { DashboardShell } from "./dashboard-shell";

// Resolve who is signed in on the server so the sidebar renders with the
// right items on first paint instead of growing after a client fetch.
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let role = "member";
  let initials = "";

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, first_name, last_name")
      .eq("id", user.id)
      .single();

    role = profile?.role || "member";
    const first = profile?.first_name?.trim();
    const last = profile?.last_name?.trim();
    initials =
      first && last
        ? `${first[0]}${last[0]}`
        : (first || user.email || "").slice(0, 2);
    initials = initials.toUpperCase();
  }

  return (
    <DashboardShell role={role} initials={initials}>
      {children}
    </DashboardShell>
  );
}
