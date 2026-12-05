"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  discrepancyReportSchema,
  resolveDiscrepancySchema,
  type DiscrepancyReport,
  type DiscrepancyReportInput,
} from "@/lib/types/discrepancy";

const PAGE = "/dashboard/discrepancies";

// Row-level security does the gating: members can only insert and read their
// own rows, and only admins can update. The role checks here are for clear
// error messages, not for security.

async function currentMember() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, isAdmin: false };
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  const isAdmin = ["admin", "super_admin"].includes(profile?.role ?? "");
  return { supabase, user, isAdmin };
}

export async function createDiscrepancyReport(
  input: DiscrepancyReportInput
): Promise<{ ok: true } | { error: string }> {
  const parsed = discrepancyReportSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  const { supabase, user } = await currentMember();
  if (!user) return { error: "Sign in to send a report." };

  const { error } = await supabase.from("discrepancy_reports").insert({
    reporter_id: user.id,
    area: parsed.data.area,
    body: parsed.data.body,
    page_path: parsed.data.pagePath || null,
  });
  if (error) {
    console.error("[createDiscrepancyReport]", error);
    return { error: "Couldn't send your report. Try again in a moment." };
  }
  revalidatePath(PAGE);
  return { ok: true };
}

export async function listDiscrepancyReports(): Promise<
  { reports: DiscrepancyReport[]; isAdmin: boolean } | { error: string }
> {
  const { supabase, user, isAdmin } = await currentMember();
  if (!user) return { error: "Not signed in." };

  const { data, error } = await supabase
    .from("discrepancy_reports")
    .select(
      "id, reporter_id, area, page_path, body, status, admin_note, created_at, resolved_at"
    )
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[listDiscrepancyReports]", error);
    return { error: "Couldn't load reports." };
  }
  const rows = data ?? [];

  // Names come from profiles each time, never from a stored copy.
  const names = new Map<string, string>();
  if (isAdmin && rows.length > 0) {
    const ids = Array.from(new Set(rows.map((r) => r.reporter_id as string)));
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, first_name, last_name, playa_name, email")
      .in("id", ids);
    for (const p of profiles ?? []) {
      const full = [p.first_name, p.last_name].filter(Boolean).join(" ").trim();
      names.set(p.id, full || p.playa_name || p.email || "Member with no name");
    }
  }

  return {
    isAdmin,
    reports: rows.map((r) => ({
      id: r.id,
      area: r.area,
      pagePath: r.page_path,
      body: r.body,
      status: r.status,
      adminNote: r.admin_note,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
      reporterName: isAdmin ? names.get(r.reporter_id) ?? "Member with no name" : null,
    })),
  };
}

export async function resolveDiscrepancyReport(input: {
  id: string;
  note: string;
}): Promise<{ ok: true } | { error: string }> {
  const parsed = resolveDiscrepancySchema.safeParse(input);
  if (!parsed.success) return { error: "That note is too long." };
  const { supabase, user, isAdmin } = await currentMember();
  if (!user || !isAdmin) return { error: "Only admins can resolve reports." };

  const { data, error } = await supabase
    .from("discrepancy_reports")
    .update({
      status: "resolved",
      admin_note: parsed.data.note || null,
      resolved_at: new Date().toISOString(),
      resolved_by: user.id,
    })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[resolveDiscrepancyReport]", error);
    return { error: "Couldn't resolve that report." };
  }
  revalidatePath(PAGE);
  return { ok: true };
}

export async function reopenDiscrepancyReport(
  id: string
): Promise<{ ok: true } | { error: string }> {
  const parsed = resolveDiscrepancySchema.shape.id.safeParse(id);
  if (!parsed.success) return { error: "Invalid report." };
  const { supabase, user, isAdmin } = await currentMember();
  if (!user || !isAdmin) return { error: "Only admins can reopen reports." };

  const { data, error } = await supabase
    .from("discrepancy_reports")
    .update({ status: "open", resolved_at: null, resolved_by: null })
    .eq("id", parsed.data)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[reopenDiscrepancyReport]", error);
    return { error: "Couldn't reopen that report." };
  }
  revalidatePath(PAGE);
  return { ok: true };
}
