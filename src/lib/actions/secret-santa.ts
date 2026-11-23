"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendSecretSantaMatchBatch } from "@/lib/email/send";
import { drawSecretSanta, type SantaParticipant } from "@/lib/secret-santa/match";
import {
  SECRET_SANTA_YEAR,
  secretSantaExclusionSchema,
  secretSantaSignupSchema,
  type SecretSantaData,
  type SecretSantaExclusionInput,
  type SecretSantaSignupInput,
} from "@/lib/types/secret-santa";

type Result = { success: true } | { error: string };

// All access goes through SECURITY DEFINER RPCs (migration 00069), which check
// auth + admin rights and keep addresses/pairings private. Never use the admin client here.
async function session() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

function friendly(error: { code?: string; message: string }, fallback: string) {
  return error.code === "P0001" ? error.message : fallback;
}

export async function getSecretSanta(): Promise<SecretSantaData | { error: string }> {
  const { supabase, user } = await session();
  if (!user) return { error: "Please sign in to view Nodes Getting." };
  const { data, error } = await supabase.rpc("get_secret_santa", { p_year: SECRET_SANTA_YEAR });
  if (error || !data) {
    console.error("[getSecretSanta]", error);
    return { error: "Nodes Getting could not be loaded. Please try again shortly." };
  }
  return data as SecretSantaData;
}

async function mutate(name: string, args: Record<string, unknown>): Promise<Result> {
  const { supabase, user } = await session();
  if (!user) return { error: "Please sign in." };
  const { error } = await supabase.rpc(name, { p_year: SECRET_SANTA_YEAR, ...args });
  if (error) {
    console.error(`[${name}]`, error);
    return { error: friendly(error, "Your changes could not be saved. Please try again.") };
  }
  revalidatePath("/dashboard/nodes-getting");
  return { success: true };
}

function detailArgs(d: SecretSantaSignupInput) {
  return { p_wishlist: d.wishlist, p_sizes: d.sizes, p_ship_name: d.shipName, p_ship_address: d.shipAddress };
}

/** Sign up (or edit your signup) while signups are open. */
export async function saveSecretSantaSignup(input: SecretSantaSignupInput): Promise<Result> {
  const parsed = secretSantaSignupSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return mutate("save_secret_santa_signup", detailArgs(parsed.data));
}

/** Edit wishlist/address after the draw. */
export async function updateSecretSantaDetails(input: SecretSantaSignupInput): Promise<Result> {
  const parsed = secretSantaSignupSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return mutate("update_secret_santa_details", detailArgs(parsed.data));
}

export async function withdrawSecretSanta(): Promise<Result> {
  return mutate("withdraw_secret_santa_signup", {});
}

export async function setSecretSantaShipped(shipped: boolean): Promise<Result> {
  return mutate("set_secret_santa_shipped", { p_shipped: shipped === true });
}

export async function setSecretSantaReceived(received: boolean): Promise<Result> {
  return mutate("set_secret_santa_received", { p_received: received === true });
}

export async function setSecretSantaExclusion(input: SecretSantaExclusionInput): Promise<Result> {
  const parsed = secretSantaExclusionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  return mutate("set_secret_santa_exclusion", { p_a: d.a, p_b: d.b, p_excluded: d.excluded });
}

type DrawInput = {
  participants: (SantaParticipant & { firstName: string | null; name: string | null; email: string | null })[];
  exclusions: [string, string][];
};

/**
 * Admin: run the draw. Matches people who've burned together, stores the
 * result (the DB re-validates it), then emails every giver their match.
 * Returns only aggregate numbers — the admin never sees who drew whom.
 */
export async function runSecretSantaDraw(): Promise<
  { success: true; participants: number; sharedYearLinks: number; strangerLinks: number; emailed: number; emailFailures: number } | { error: string }
> {
  const { supabase, user } = await session();
  if (!user) return { error: "Please sign in." };

  const { data, error } = await supabase.rpc("get_secret_santa_draw_input", { p_year: SECRET_SANTA_YEAR });
  if (error || !data) {
    console.error("[runSecretSantaDraw:input]", error);
    return { error: error ? friendly(error, "Could not load signups for the draw.") : "Could not load signups for the draw." };
  }
  const input = data as DrawInput;

  let result;
  try {
    result = drawSecretSanta(
      input.participants.map((p) => ({ id: p.id, years: p.years ?? [], events: p.events ?? [] })),
      input.exclusions
    );
  } catch (e) {
    return { error: e instanceof Error ? e.message : "The draw failed." };
  }

  const { error: saveError } = await supabase.rpc("save_secret_santa_draw", { p_year: SECRET_SANTA_YEAR, p_pairs: result.pairs });
  if (saveError) {
    console.error("[runSecretSantaDraw:save]", saveError);
    return { error: friendly(saveError, "The draw could not be saved. Nothing was sent.") };
  }

  const { data: round } = await supabase.rpc("get_secret_santa", { p_year: SECRET_SANTA_YEAR });
  const budgetDollars = (round as SecretSantaData | null)?.round.budgetDollars ?? 50;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://www.node.family";
  const byId = new Map(input.participants.map((p) => [p.id, p]));

  const messages = result.pairs.flatMap(({ giver, receiver }) => {
    const g = byId.get(giver)!, r = byId.get(receiver)!;
    if (!g.email) return [];
    return [{
      email: g.email,
      firstName: g.firstName || "friend",
      recipientName: r.name || "a fellow NODE",
      budgetDollars,
      pageUrl: `${site}/dashboard/nodes-getting`,
    }];
  });
  const { sent: emailed } = await sendSecretSantaMatchBatch(messages);

  revalidatePath("/dashboard/nodes-getting");
  revalidatePath("/dashboard");
  return {
    success: true,
    participants: result.pairs.length,
    sharedYearLinks: result.sharedYearLinks,
    strangerLinks: result.strangerLinks,
    emailed,
    emailFailures: result.pairs.length - emailed,
  };
}
