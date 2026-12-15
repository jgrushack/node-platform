"use server";

import { seasonYearFor, previousCutoff, seasonCutoff, type SeasonCutoffs } from "@/lib/season";
import { randomUUID } from "crypto";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rememberApplication, ownsApplication } from "@/lib/applications/draft-cookie";
import {
  applicationSchema,
  type ApplicationFormData,
  type ApplicationRow,
  type ApplicationComment,
  type ApplicationWithVotes,
  type ApplicationVote,
  type VoteValue,
  type ApplicationSummaryData,
  type CommitteeRequest,
} from "@/lib/types/application";
import { appendApplicationToSheet } from "@/lib/google-sheets";
import { sendApprovedApplicantEmail } from "@/lib/email/send";

const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-msvideo",
];
const MAX_VIDEO_SIZE = 200 * 1024 * 1024; // 200MB — bucket-enforced upper bound
const AUTO_APPROVE_THRESHOLD = 4;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000; // 10 min

function applicationFields(data: ApplicationFormData) {
  return {
    first_name: data.firstName,
    last_name: data.lastName,
    email: data.email,
    phone: data.phone || null,
    playa_name: data.playaName || null,
    years_attended: data.yearsAttended,
    previous_camps: data.previousCamps || null,
    favorite_principle: data.favoritePrinciple || null,
    principle_reason: data.principleReason || null,
    skills: data.skills || null,
    referred_by: data.referredBy || null,
  };
}

function sanitizeVideoFilename(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200);
}

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" as const, supabase, user: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_committee_member")
    .eq("id", user.id)
    .single();

  if (!profile || (!profile.is_committee_member && !["admin", "super_admin"].includes(profile.role))) {
    return { error: "Unauthorized" as const, supabase, user: null };
  }

  return { error: null, supabase, user };
}

/** Application cutoff by camp year, for sorting applications into seasons. */
async function loadSeasonCutoffs(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<SeasonCutoffs> {
  const { data } = await supabase.from("camp_years").select("year, start_date");
  const ends: SeasonCutoffs = {};
  for (const row of (data ?? []) as { year: number; start_date: string | null }[]) {
    ends[row.year] = seasonCutoff(row.start_date);
  }
  return ends;
}

async function requireSuperAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" as const, supabase, user: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "super_admin") {
    return { error: "Unauthorized" as const, supabase, user: null };
  }

  return { error: null, supabase, user };
}

async function requireAdminOrSuperAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" as const, supabase, user: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["admin", "super_admin"].includes(profile.role)) {
    return { error: "Unauthorized" as const, supabase, user: null };
  }

  return { error: null, supabase, user };
}

async function requireAuth() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" as const, supabase, user: null };
  }

  return { error: null, supabase, user };
}

// Create a pending application row up front so the browser can start a
// resumable video upload while the user is still filling out the form.
// Validates with the full schema so the draft carries the same guarantees
// as a finalized submission.
export async function createDraftApplication(
  data: ApplicationFormData
): Promise<{ id: string } | { error: string }> {
  const parsed = applicationSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const adminClient = createAdminClient();

  // Reuse any pending row already created for this email in the dedupe window
  // — covers the "went back, edited email, came forward" case without leaving
  // two half-finished rows behind.
  const cutoff = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
  const { data: existing } = await adminClient
    .from("applications")
    .select("id")
    .eq("email", parsed.data.email)
    .eq("status", "pending")
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const fields = applicationFields(parsed.data);

  // Reuse it only if this browser started it: otherwise anyone who knows an
  // applicant's email could take over their in-progress application.
  if (existing?.id && (await ownsApplication(existing.id))) {
    const { error: updateError } = await adminClient
      .from("applications")
      .update(fields)
      .eq("id", existing.id);
    if (updateError) {
      console.error("[createDraftApplication] update", updateError);
      return { error: "Failed to save draft. Please try again." };
    }
    return { id: existing.id };
  }

  // Use the anon client for the initial insert so existing RLS policies on
  // `applications` remain load-bearing. The dedupe + update paths above go
  // through adminClient because they need to see pending rows across users.
  const supabase = await createClient();
  const id = randomUUID();
  const { error } = await supabase
    .from("applications")
    .insert({ id, ...fields });
  if (error) {
    console.error("[createDraftApplication] insert", error);
    return { error: "Failed to save draft. Please try again." };
  }
  await rememberApplication(id);
  return { id };
}

// Stamp the final form values onto an existing draft and sync to Sheets.
// Idempotent: safe to call multiple times (e.g. if the user clicks submit
// twice or comes back after a retry).
export async function finalizeApplication(
  applicationId: string,
  data: ApplicationFormData
): Promise<{ id: string } | { error: string }> {
  if (!(await ownsApplication(applicationId))) {
    return { error: "This application can't be changed from this browser." };
  }
  return finalizeOwnedApplication(applicationId, data);
}

async function finalizeOwnedApplication(
  applicationId: string,
  data: ApplicationFormData
): Promise<{ id: string } | { error: string }> {
  const parsed = applicationSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const adminClient = createAdminClient();
  const { error: updateError } = await adminClient
    .from("applications")
    .update(applicationFields(parsed.data))
    .eq("id", applicationId)
    .eq("status", "pending"); // never rewrite a reviewed application
  if (updateError) {
    console.error("[finalizeApplication]", updateError);
    return { error: "Failed to submit application. Please try again." };
  }

  // Sheets sync runs after the response is flushed so slow/failing Sheets
  // calls never delay or time out the submit.
  after(async () => {
    try {
      await appendApplicationToSheet(parsed.data);
    } catch (err) {
      console.error("[Google Sheets sync]", err);
    }
  });

  return { id: applicationId };
}

// Backwards-compatible single-shot submit. The new flow uses
// createDraftApplication + finalizeApplication, but this stays so the
// existing test suite and any other callers keep working.
export async function submitApplication(
  data: ApplicationFormData
): Promise<{ id: string } | { error: string }> {
  const draft = await createDraftApplication(data);
  if ("error" in draft) return draft;
  return finalizeOwnedApplication(draft.id, data);
}

// Returns the resumable upload path for a given application. The browser
// uploads directly to Supabase Storage via the tus protocol — chunked,
// retrying, and survivable across connection drops — so this action does
// not handle any bytes itself.
export async function prepareVideoUpload(
  applicationId: string,
  fileName: string,
  fileSize: number,
  fileType: string
): Promise<{ path: string; signedUploadUrl: string; token: string } | { error: string }> {
  if (fileSize > MAX_VIDEO_SIZE) {
    return { error: "Video must be under 200MB." };
  }
  if (!ALLOWED_VIDEO_TYPES.includes(fileType)) {
    return { error: "Only MP4, WebM, MOV, and AVI video files are allowed." };
  }

  if (!(await ownsApplication(applicationId))) {
    return { error: "Application not found." };
  }

  const adminClient = createAdminClient();
  const { data: app, error: appError } = await adminClient
    .from("applications")
    .select("id")
    .eq("id", applicationId)
    .eq("status", "pending")
    .maybeSingle();
  if (appError || !app) {
    return { error: "Application not found." };
  }

  const path = `${applicationId}/${sanitizeVideoFilename(fileName)}`;

  const { data: uploadData, error: uploadError } = await adminClient.storage
    .from("application-videos")
    .createSignedUploadUrl(path, { upsert: true });

  if (uploadError || !uploadData) {
    console.error("[prepareVideoUpload] createSignedUploadUrl", uploadError);
    return { error: "Failed to generate upload URL." };
  }

  return { path, signedUploadUrl: uploadData.signedUrl, token: uploadData.token };
}

export async function linkApplicationVideo(
  applicationId: string,
  path: string
): Promise<{ success: true } | { error: string }> {
  if (!(await ownsApplication(applicationId))) {
    return { error: "Application not found." };
  }
  if (!path.startsWith(`${applicationId}/`)) {
    return { error: "Invalid video path." };
  }
  // Reject traversal / empty segments — `applicationId/` prefix alone is not
  // enough; `${applicationId}/../other-id/foo.mp4` would otherwise pass.
  const rest = path.slice(applicationId.length + 1);
  if (
    rest.length === 0 ||
    rest.includes("..") ||
    rest.includes("//") ||
    rest.startsWith("/")
  ) {
    return { error: "Invalid video path." };
  }

  const adminClient = createAdminClient();
  const fileName = rest;

  // Verify the object actually landed in storage before trusting the client's
  // onSuccess. Without this, a flaky network or a malicious client calling
  // linkApplicationVideo directly could write video_url for a path that holds
  // no bytes, partial bytes, or a non-video file.
  const { data: listed, error: listError } = await adminClient.storage
    .from("application-videos")
    .list(applicationId, { search: fileName });

  if (listError) {
    console.error("[linkApplicationVideo] storage.list", listError);
    return { error: "Failed to verify uploaded video." };
  }

  const object = listed?.find((o) => o.name === fileName);
  if (!object) {
    return { error: "Video upload not found in storage." };
  }

  // metadata is loosely typed by the storage client; pull what we need.
  const meta = (object.metadata ?? {}) as {
    size?: number;
    mimetype?: string;
  };
  const size = typeof meta.size === "number" ? meta.size : 0;
  const mimetype = typeof meta.mimetype === "string" ? meta.mimetype : "";

  if (size <= 0) {
    return { error: "Uploaded video is empty." };
  }
  if (size > MAX_VIDEO_SIZE) {
    return { error: "Uploaded video exceeds the 200MB limit." };
  }
  if (!ALLOWED_VIDEO_TYPES.includes(mimetype)) {
    return { error: "Uploaded video has an unsupported format." };
  }

  const { error } = await adminClient
    .from("applications")
    .update({
      video_url: path,
      video_size_bytes: size,
      video_content_type: mimetype,
    })
    .eq("id", applicationId);

  if (error) {
    console.error("[linkApplicationVideo]", error);
    return { error: "Failed to link video to application." };
  }

  return { success: true };
}


export async function getApplicationsWithVotes(): Promise<
  ApplicationWithVotes[] | { error: string }
> {
  const { error: authError, supabase, user } = await requireAdmin();
  if (authError || !user) {
    return { error: authError ?? "Not authenticated" };
  }

  // Fetch applications
  const { data: applications, error: appError } = await supabase
    .from("applications")
    .select("*")
    .order("created_at", { ascending: false });

  if (appError) {
    console.error("[getApplicationsWithVotes]", appError);
    return { error: "Failed to load applications." };
  }

  // Fetch all votes with voter profiles
  const { data: votes, error: votesError } = await supabase
    .from("application_votes")
    .select(
      "*, voter:profiles!voter_id(first_name, last_name, playa_name, email, avatar_url)"
    );

  if (votesError) {
    console.error("[getApplicationsWithVotes] votes", votesError);
    return { error: "Failed to load votes." };
  }

  const seasonCutoffs = await loadSeasonCutoffs(supabase);

  // Group votes by application_id
  const votesByApp = new Map<string, ApplicationVote[]>();
  for (const vote of (votes ?? [])) {
    const appId = vote.application_id;
    if (!votesByApp.has(appId)) votesByApp.set(appId, []);
    votesByApp.get(appId)!.push(vote as unknown as ApplicationVote);
  }

  // Compose ApplicationWithVotes
  const result: ApplicationWithVotes[] = (applications ?? []).map((app) => {
    const appVotes = votesByApp.get(app.id) ?? [];
    const summary = { yes: 0, no: 0, waitlist: 0 };
    let currentUserVote: VoteValue | null = null;

    for (const v of appVotes) {
      summary[v.vote]++;
      if (v.voter_id === user.id) currentUserVote = v.vote;
    }

    return {
      ...(app as ApplicationRow),
      season: seasonYearFor(app.created_at, seasonCutoffs),
      votes: appVotes,
      vote_summary: summary,
      current_user_vote: currentUserVote,
    };
  });

  return result;
}

export async function castVote(
  applicationId: string,
  vote: VoteValue
): Promise<{ success: true; autoApproved?: boolean } | { error: string }> {
  const { error: authError, supabase, user } = await requireAdmin();
  if (authError || !user) {
    return { error: authError ?? "Not authenticated" };
  }

  if (!["yes", "no", "waitlist"].includes(vote)) {
    return { error: "Invalid vote value." };
  }

  // Upsert vote (one vote per person per application)
  const { error: voteError } = await supabase
    .from("application_votes")
    .upsert(
      {
        application_id: applicationId,
        voter_id: user.id,
        vote,
      },
      { onConflict: "application_id,voter_id" }
    );

  if (voteError) {
    console.error("[castVote]", voteError);
    return { error: "Failed to cast vote." };
  }

  // Check if auto-approval threshold is met
  if (vote === "yes") {
    const { count } = await supabase
      .from("application_votes")
      .select("*", { count: "exact", head: true })
      .eq("application_id", applicationId)
      .eq("vote", "yes");

    if (count && count >= AUTO_APPROVE_THRESHOLD) {
      // Check if still pending before auto-approving
      const { data: app } = await supabase
        .from("applications")
        .select("status")
        .eq("id", applicationId)
        .single();

      if (app?.status === "pending") {
        const approveResult = await approveApplication(applicationId);
        if ("error" in approveResult) {
          console.error("[castVote] auto-approve failed", approveResult.error);
          return { success: true, autoApproved: false };
        }
        return { success: true, autoApproved: true };
      }
    }
  }

  return { success: true };
}

export async function approveApplication(
  applicationId: string
): Promise<{ success: true } | { error: string }> {
  const { error: authError } = await requireAdminOrSuperAdmin();
  if (authError) {
    return { error: authError };
  }

  const adminClient = createAdminClient();

  // Fetch application data
  const { data: application, error: fetchError } = await adminClient
    .from("applications")
    .select("*")
    .eq("id", applicationId)
    .single();

  if (fetchError || !application) {
    console.error("[approveApplication] fetch", fetchError);
    return { error: "Failed to fetch application." };
  }

  // Check if a profile already exists for this email
  const { data: existingProfile } = await adminClient
    .from("profiles")
    .select("id")
    .eq("email", application.email)
    .maybeSingle();

  let profileId: string;

  if (existingProfile) {
    profileId = existingProfile.id;
  } else {
    // Try to create the auth user. If one already exists for this email
    // (e.g. previous approval attempt or prior signup), fall back to
    // looking it up — the auto-profile trigger was removed in 00028, so
    // an auth user can exist with no profile row.
    const { data: createData, error: createError } =
      await adminClient.auth.admin.createUser({
        email: application.email,
        email_confirm: true,
      });

    if (createData?.user) {
      profileId = createData.user.id;
    } else {
      const isEmailExists =
        createError?.code === "email_exists" ||
        createError?.status === 422 ||
        /already.*registered/i.test(createError?.message ?? "");

      if (!isEmailExists) {
        console.error("[approveApplication] create user", createError);
        return { error: "Failed to create user account." };
      }

      // auth schema isn't exposed via PostgREST, so we call a
      // SECURITY DEFINER RPC (migration 00040) to resolve the user id.
      const { data: lookupId, error: lookupError } = await adminClient.rpc(
        "get_user_id_by_email",
        { p_email: application.email }
      );

      if (lookupError || !lookupId) {
        console.error("[approveApplication] lookup existing user", lookupError);
        return { error: "Failed to create user account." };
      }

      profileId = lookupId as string;
    }
  }

  // Generate magic link and send branded "You're In!" email
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://www.node.family";
  const { data: linkData, error: linkError } =
    await adminClient.auth.admin.generateLink({
      type: "magiclink",
      email: application.email,
      options: {
        redirectTo: `${siteUrl}/auth/callback?next=/dashboard`,
      },
    });

  if (linkError || !linkData?.properties?.action_link) {
    console.error("[approveApplication] generate link", linkError);
    // Non-fatal: account was created, they can use login page
  } else {
    const emailResult = await sendApprovedApplicantEmail({
      email: application.email,
      firstName: application.first_name || "there",
      magicLink: linkData.properties.action_link,
    });

    if ("error" in emailResult) {
      console.error("[approveApplication] send email", emailResult.error);
      // Non-fatal: account was created, they can use login page
    }
  }

  // Upsert profile with applicant's info. Upsert (not update) because the
  // auto-profile trigger was removed in 00028, so a profile row may not
  // exist yet for a freshly created (or reused) auth user.
  const { error: profileError } = await adminClient
    .from("profiles")
    .upsert(
      {
        id: profileId,
        email: application.email,
        first_name: application.first_name,
        last_name: application.last_name,
        phone: application.phone,
        playa_name: application.playa_name,
      },
      { onConflict: "id" }
    );

  if (profileError) {
    console.error("[approveApplication] profile update", profileError);
    // Non-fatal: continue with approval
  }

  // Create confirmed registration for 2026
  const { data: campYear } = await adminClient
    .from("camp_years")
    .select("id")
    .eq("year", 2026)
    .single();

  if (campYear) {
    const { error: regError } = await adminClient
      .from("registrations")
      .upsert(
        {
          profile_id: profileId,
          camp_year_id: campYear.id,
          status: "confirmed",
        },
        { onConflict: "profile_id,camp_year_id" }
      );

    if (regError) {
      console.error("[approveApplication] registration", regError);
    }
  }

  // Update application status and link profile
  const { error: statusError } = await adminClient
    .from("applications")
    .update({
      status: "approved",
      profile_id: profileId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  if (statusError) {
    console.error("[approveApplication] status update", statusError);
    return { error: "Failed to update application status." };
  }

  return { success: true };
}

export async function adminOverrideStatus(
  applicationId: string,
  status: "approved" | "rejected" | "waitlist"
): Promise<{ success: true } | { error: string }> {
  const { error: authError, user } = await requireSuperAdmin();
  if (authError || !user) {
    return { error: authError ?? "Not authenticated" };
  }

  if (status === "approved") {
    return approveApplication(applicationId);
  }

  // For reject/waitlist, just update the status
  const adminClient = createAdminClient();
  const { error } = await adminClient
    .from("applications")
    .update({
      status,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  if (error) {
    console.error("[adminOverrideStatus]", error);
    return { error: "Failed to update application status." };
  }

  return { success: true };
}


export async function deleteApplication(
  id: string
): Promise<{ success: true } | { error: string }> {
  const { error: authError, supabase, user } = await requireSuperAdmin();
  if (authError || !user) {
    return { error: authError ?? "Not authenticated" };
  }

  const adminClient = createAdminClient();

  // Delete any associated video files
  const { data: app } = await adminClient
    .from("applications")
    .select("video_url")
    .eq("id", id)
    .single();

  if (app?.video_url) {
    await adminClient.storage
      .from("application-videos")
      .remove([app.video_url]);
  }

  // Delete the application (cascades to votes and comments)
  const { error } = await adminClient
    .from("applications")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("[deleteApplication]", error);
    return { error: "Failed to delete application." };
  }

  return { success: true };
}

export async function getVideoSignedUrl(
  path: string
): Promise<{ url: string } | { error: string }> {
  const { error: authError, supabase } = await requireAdmin();
  if (authError) {
    return { error: authError };
  }

  const { data, error } = await supabase.storage
    .from("application-videos")
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    console.error("[getVideoSignedUrl]", error);
    return { error: "Failed to generate video URL." };
  }

  return { url: data.signedUrl };
}

export async function getApplicationComments(
  applicationId: string
): Promise<ApplicationComment[] | { error: string }> {
  const { error: authError, supabase } = await requireAdmin();
  if (authError) {
    return { error: authError };
  }

  const { data, error } = await supabase
    .from("application_comments")
    .select(
      "*, author:profiles!author_id(first_name, last_name, playa_name, email)"
    )
    .eq("application_id", applicationId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[getApplicationComments]", error);
    return { error: "Failed to load comments." };
  }

  return data as unknown as ApplicationComment[];
}

export async function addApplicationComment(
  applicationId: string,
  body: string
): Promise<{ success: true } | { error: string }> {
  if (!body || body.trim().length === 0) {
    return { error: "Comment cannot be empty." };
  }
  if (body.length > 5000) {
    return { error: "Comment must be under 5000 characters." };
  }

  const { error: authError, supabase, user } = await requireAdmin();
  if (authError || !user) {
    return { error: authError ?? "Not authenticated" };
  }

  const { error } = await supabase
    .from("application_comments")
    .insert({
      application_id: applicationId,
      author_id: user.id,
      body: body.trim(),
    });

  if (error) {
    console.error("[addApplicationComment]", error);
    return { error: "Failed to add comment." };
  }

  return { success: true };
}

export async function getCurrentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function getCurrentUserRole(): Promise<string | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  return data?.role ?? null;
}

export async function getCurrentUserProfile(): Promise<{ role: string; isCommitteeMember: boolean } | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("role, is_committee_member")
    .eq("id", user.id)
    .single();

  if (!data) return null;

  return { role: data.role, isCommitteeMember: data.is_committee_member ?? false };
}

export async function getApplicationSummary(): Promise<
  ApplicationSummaryData | { error: string }
> {
  const { error: authError, supabase } = await requireAdmin();
  if (authError) {
    return { error: authError };
  }

  const adminClient = createAdminClient();

  // Count this season's applications by status. Everything submitted up to
  // a week before the last burn belongs to the archive.
  const seasonCutoffs = await loadSeasonCutoffs(supabase);
  const today = new Date().toISOString();
  const seasonStart = `${previousCutoff(seasonYearFor(today, seasonCutoffs), seasonCutoffs)}T23:59:59.999Z`;

  const { count: pendingCount } = await adminClient
    .from("applications")
    .select("*", { count: "exact", head: true })
    .eq("status", "pending")
    .gt("created_at", seasonStart);

  const { count: approvedCount } = await adminClient
    .from("applications")
    .select("*", { count: "exact", head: true })
    .eq("status", "approved")
    .gt("created_at", seasonStart);

  // Count confirmed registrations for 2026
  const { data: campYear } = await supabase
    .from("camp_years")
    .select("id, max_members")
    .eq("year", 2026)
    .single();

  let slotsRemaining = 60;
  if (campYear) {
    const { count: confirmedCount } = await adminClient
      .from("registrations")
      .select("*", { count: "exact", head: true })
      .eq("camp_year_id", campYear.id)
      .eq("status", "confirmed");

    slotsRemaining = (campYear.max_members ?? 60) - (confirmedCount ?? 0);
  }

  return {
    pendingCount: pendingCount ?? 0,
    approvedCount: approvedCount ?? 0,
    slotsRemaining: Math.max(0, slotsRemaining),
  };
}

export async function requestCommitteeMembership(): Promise<
  { success: true } | { error: string }
> {
  const { error: authError, supabase, user } = await requireAuth();
  if (authError || !user) {
    return { error: authError ?? "Not authenticated" };
  }

  const { error } = await supabase.from("committee_requests").insert({
    profile_id: user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: "You already have a pending request." };
    }
    console.error("[requestCommitteeMembership]", error);
    return { error: "Failed to submit request." };
  }

  return { success: true };
}

export async function getMyCommitteeRequest(): Promise<
  CommitteeRequest | null | { error: string }
> {
  const { error: authError, supabase, user } = await requireAuth();
  if (authError || !user) {
    return { error: authError ?? "Not authenticated" };
  }

  const { data, error } = await supabase
    .from("committee_requests")
    .select("*")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("[getMyCommitteeRequest]", error);
    return { error: "Failed to check committee request." };
  }

  return data as CommitteeRequest | null;
}
