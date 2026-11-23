"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Check, Copy, Gift, Heart, Package, PackageCheck, Shuffle, UsersRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  getSecretSanta,
  runSecretSantaDraw,
  saveSecretSantaSignup,
  setSecretSantaExclusion,
  setSecretSantaReceived,
  setSecretSantaShipped,
  updateSecretSantaDetails,
  withdrawSecretSanta,
} from "@/lib/actions/secret-santa";
import type { SecretSantaData, SecretSantaSignupInput } from "@/lib/types/secret-santa";

const panel = "rounded-2xl border border-red-400/20 bg-gradient-to-br from-red-500/[.07] via-pink-500/[.04] to-emerald-500/[.04] p-5 sm:p-6";
const selectStyle = "w-full rounded-md border border-pink-500/20 bg-background p-2 text-sm";
const primary = "rounded-full bg-gradient-to-r from-red-500 to-pink-500 text-white hover:from-red-400 hover:to-pink-400";

const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

const blank: SecretSantaSignupInput = { wishlist: "", sizes: "", shipName: "", shipAddress: "" };

export function SecretSantaClient({ initial }: { initial: SecretSantaData }) {
  const [data, setData] = useState(initial);
  const [form, setForm] = useState<SecretSantaSignupInput>(initial.mine ?? { ...blank, shipName: initial.myName ?? "" });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pairA, setPairA] = useState("");
  const [pairB, setPairB] = useState("");
  const { round, mine, giving, receiving, admin } = data;
  const open = round.status === "open";

  async function run(action: () => Promise<{ error: string } | { success: true }>, message: string, after?: () => void) {
    setBusy(true);
    try {
      const result = await action();
      if ("error" in result) toast.error(result.error);
      else { toast.success(message); after?.(); }
      const fresh = await getSecretSanta();
      if (!("error" in fresh)) setData(fresh);
    } catch {
      toast.error("Something went wrong. Reload and check before trying again.");
    } finally { setBusy(false); }
  }

  async function draw() {
    if (!admin) return;
    if (!window.confirm(`Run the draw for ${admin.participants.length} people? Signups close and everyone is emailed their match. This can't be undone from the app.`)) return;
    setBusy(true);
    try {
      const r = await runSecretSantaDraw();
      if ("error" in r) toast.error(r.error);
      else toast.success(`Matched ${r.participants} people — ${r.sharedYearLinks} with someone they've burned with. Emailed ${r.emailed}${r.emailFailures ? `, ${r.emailFailures} failed` : ""}.`, { duration: 10000 });
      const fresh = await getSecretSanta();
      if (!("error" in fresh)) setData(fresh);
    } finally { setBusy(false); }
  }

  const detailsForm = (submitLabel: string, onSubmit: () => void) => (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <fieldset disabled={busy} className="space-y-4">
        <label className="block space-y-2 text-sm">
          <span>Wishlist & ideas</span>
          <Textarea value={form.wishlist} maxLength={2000} rows={4} onChange={(e) => setForm({ ...form, wishlist: e.target.value })} placeholder="Things you love, hobbies, links, playa gear you've been eyeing… or 'surprise me!'" />
        </label>
        <label className="block space-y-2 text-sm">
          <span>Sizes, allergies & hard no's (optional)</span>
          <Input value={form.sizes} maxLength={500} onChange={(e) => setForm({ ...form, sizes: e.target.value })} placeholder="e.g. Shirt M, no nuts, nothing scented" />
        </label>
        <label className="block space-y-2 text-sm">
          <span>Name on the package</span>
          <Input required value={form.shipName} maxLength={150} onChange={(e) => setForm({ ...form, shipName: e.target.value })} />
        </label>
        <label className="block space-y-2 text-sm">
          <span>Shipping address</span>
          <Textarea required value={form.shipAddress} maxLength={500} rows={3} onChange={(e) => setForm({ ...form, shipAddress: e.target.value })} placeholder={"Street, apt\nCity, State ZIP"} />
          <span className="block text-xs text-sand-400">Only your Secret Santa will see this. Not admins, not anyone else.</span>
        </label>
        <Button type="submit" className={primary}>{busy ? "Saving…" : submitLabel}</Button>
      </fieldset>
    </form>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 text-sand-100">
      {/* Hero */}
      <header className="relative overflow-hidden rounded-[2rem] border border-red-400/25 bg-gradient-to-br from-red-600/25 via-pink-600/15 to-emerald-600/15 p-6 sm:p-10">
        <Gift aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 h-44 w-44 rotate-12 text-red-300/10" />
        <p className="text-xs font-semibold uppercase tracking-[.22em] text-red-200">NODE {round.year}</p>
        <h1 className="mt-3 text-[clamp(2.5rem,7vw,4.5rem)] font-bold leading-none">Secret Santa</h1>
        <p className="mt-4 max-w-xl text-lg text-sand-200">Gift someone you&rsquo;ve shared dust with. We match you with a fellow NODE you&rsquo;ve burned alongside, and you mail them something good.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            { icon: Heart, label: "Budget", value: `About $${round.budgetDollars}` },
            { icon: CalendarDays, label: open ? "Signups close & matches drop" : "Matches went out", value: open ? fmtDate(round.signupDeadline) : round.drawnAt ? fmtDate(round.drawnAt.slice(0, 10)) : "—" },
            { icon: UsersRound, label: "Signed up", value: `${data.signupCount} ${data.signupCount === 1 ? "NODE" : "NODEs"}` },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-xl border border-white/10 bg-black/15 p-4">
              <Icon aria-hidden="true" className="mb-2 h-4 w-4 text-red-200" />
              <p className="text-xs text-sand-400">{label}</p>
              <p className="mt-1 font-bold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      </header>

      {/* Signup (open) */}
      {open && (
        <section className={`${panel} space-y-5`} aria-labelledby="signup-heading">
          {mine ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="signup-heading" className="flex items-center gap-2 text-xl font-semibold"><Check className="h-5 w-5 text-emerald-400" /> You&rsquo;re in!</h2>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (window.confirm("Drop out of Secret Santa?")) void run(withdrawSecretSanta, "You've dropped out.", () => setForm({ ...blank, shipName: data.myName ?? "" })); }}>
                <X className="mr-1 h-4 w-4" /> Drop out
              </Button>
            </div>
          ) : (
            <h2 id="signup-heading" className="flex items-center gap-2 text-xl font-semibold"><Gift className="h-5 w-5 text-red-300" /> Join the exchange</h2>
          )}
          <p className="text-sm text-sand-400">
            {mine
              ? `You'll get an email on ${fmtDate(round.signupDeadline)} with your match. You can update your wishlist and address any time.`
              : `Sign up by ${fmtDate(round.signupDeadline)}. When matches go out, you'll get an email with who you're gifting. Then mail them something around $${round.budgetDollars}.`}
          </p>
          {!data.myName ? (
            <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-200">
              Add your first and last name to your <Link href="/dashboard/profile" className="underline">NODE profile</Link> first, so your Secret Santa knows who you are.
            </p>
          ) : detailsForm(mine ? "Save changes" : "I'm in 🎁", () => void run(() => saveSecretSantaSignup(form), mine ? "Saved." : "You're in! Watch your inbox for your match."))}
        </section>
      )}

      {/* After the draw */}
      {!open && giving && (
        <section className={`${panel} space-y-5`} aria-labelledby="giving-heading">
          <h2 id="giving-heading" className="flex items-center gap-2 text-xl font-semibold"><Gift className="h-5 w-5 text-red-300" /> You&rsquo;re Secret Santa for</h2>
          <div className="flex items-center gap-4">
            {giving.avatarUrl
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={giving.avatarUrl} alt="" className="h-16 w-16 rounded-full object-cover" />
              : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/15 text-2xl font-bold text-red-200">{(giving.name ?? "?").charAt(0)}</div>}
            <div>
              <p className="text-2xl font-bold">{giving.name}</p>
              {giving.playaName && <p className="text-sand-400">&ldquo;{giving.playaName}&rdquo;</p>}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-xl bg-black/15 p-4">
              <p className="text-xs uppercase tracking-wider text-sand-400">Wishlist</p>
              <p className="whitespace-pre-wrap text-sm">{giving.wishlist || "No wishlist — surprise them!"}</p>
              {giving.sizes && <><p className="pt-2 text-xs uppercase tracking-wider text-sand-400">Sizes & no&rsquo;s</p><p className="whitespace-pre-wrap text-sm">{giving.sizes}</p></>}
            </div>
            <div className="space-y-3 rounded-xl bg-black/15 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-wider text-sand-400">Ship to</p>
                <Button variant="ghost" size="sm" onClick={() => { void navigator.clipboard.writeText(`${giving.shipName}\n${giving.shipAddress}`); toast.success("Address copied"); }}>
                  <Copy className="mr-1 h-3.5 w-3.5" /> Copy
                </Button>
              </div>
              <p className="whitespace-pre-wrap text-sm">{giving.shipName}{"\n"}{giving.shipAddress}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {giving.shippedAt ? (
              <>
                <span className="inline-flex items-center gap-2 text-sm text-emerald-300"><PackageCheck className="h-4 w-4" /> Marked shipped</span>
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => setSecretSantaShipped(false), "Unmarked.")}>Undo</Button>
              </>
            ) : (
              <Button className={primary} disabled={busy} onClick={() => void run(() => setSecretSantaShipped(true), "Marked as shipped — they'll see it's on the way.")}>
                <Package className="mr-2 h-4 w-4" /> Mark as shipped
              </Button>
            )}
            {giving.receivedAt && <span className="text-sm text-emerald-300">🎉 They got it!</span>}
          </div>
        </section>
      )}

      {!open && receiving && (
        <section className={`${panel} flex flex-wrap items-center justify-between gap-4`} aria-labelledby="receiving-heading">
          <div>
            <h2 id="receiving-heading" className="text-lg font-semibold">Your gift</h2>
            <p className="mt-1 text-sm text-sand-300">
              {receiving.receivedAt ? "Received — hope you love it!" : receiving.shippedAt ? "Your Secret Santa says it's on the way 📦" : "Your Secret Santa is on the hunt…"}
            </p>
          </div>
          {receiving.receivedAt ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => setSecretSantaReceived(false), "Unmarked.")}>Undo</Button>
          ) : (
            <Button variant="outline" disabled={busy} onClick={() => void run(() => setSecretSantaReceived(true), "Yay! Your Santa will see you got it.")}>
              <PackageCheck className="mr-2 h-4 w-4" /> I got my gift
            </Button>
          )}
        </section>
      )}

      {!open && mine && (
        <section className={`${panel} space-y-4`}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your wishlist & address</h2>
            <Button variant="ghost" size="sm" onClick={() => setEditing(!editing)}>{editing ? "Close" : "Edit"}</Button>
          </div>
          {editing && detailsForm("Save changes", () => void run(() => updateSecretSantaDetails(form), "Saved — your Santa sees the update.", () => setEditing(false)))}
        </section>
      )}

      {!open && !giving && !mine && (
        <section className={panel}>
          <p className="text-sand-300">Matches for {round.year} are out and signups are closed. Catch the next one!</p>
        </section>
      )}

      {/* Admin */}
      {admin && (
        <section className={`${panel} space-y-5`} aria-labelledby="admin-heading">
          <div>
            <h2 id="admin-heading" className="flex items-center gap-2 text-xl font-semibold"><Shuffle className="h-5 w-5 text-pink-400" /> Admin · Draw</h2>
            <p className="mt-2 text-sm text-sand-400">
              The draw makes one chain through everyone, so nobody gets someone who also has them. It pairs people who share NODE years (and builds or strikes) wherever possible.
              You&rsquo;ll only see totals, never who has whom. Addresses and wishlists stay private.
            </p>
          </div>

          {open ? (
            <>
              <div>
                <p className="mb-2 text-sm font-medium">Signed up (<span className="tabular-nums">{admin.participants.length}</span>)</p>
                {admin.participants.length === 0
                  ? <p className="text-sm text-sand-400">Nobody yet.</p>
                  : <p className="text-sm text-sand-300">{admin.participants.map((p) => p.name).join(" · ")}</p>}
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium">No-match pairs <span className="font-normal text-sand-400">(partners, roommates, anyone who shouldn&rsquo;t draw each other)</span></p>
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <select className={selectStyle} value={pairA} onChange={(e) => setPairA(e.target.value)} aria-label="First person">
                    <option value="">Choose someone…</option>
                    {admin.participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <select className={selectStyle} value={pairB} onChange={(e) => setPairB(e.target.value)} aria-label="Second person">
                    <option value="">…and someone else</option>
                    {admin.participants.filter((p) => p.id !== pairA).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <Button type="button" variant="outline" disabled={busy || !pairA || !pairB} onClick={() => void run(() => setSecretSantaExclusion({ a: pairA, b: pairB, excluded: true }), "No-match pair added.", () => { setPairA(""); setPairB(""); })}>Add pair</Button>
                </div>
                {admin.exclusions.length > 0 && (
                  <ul className="divide-y divide-pink-500/10 text-sm">
                    {admin.exclusions.map((x) => (
                      <li key={`${x.a}-${x.b}`} className="flex items-center justify-between py-2">
                        <span>{x.aName} <span className="text-sand-500">✕</span> {x.bName}</span>
                        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => setSecretSantaExclusion({ a: x.a, b: x.b, excluded: false }), "Pair removed.")}>Remove</Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Button className={primary} disabled={busy || admin.participants.length < 3} onClick={() => void draw()}>
                <Shuffle className="mr-2 h-4 w-4" /> {busy ? "Working…" : "Run the draw & email everyone"}
              </Button>
              {admin.participants.length < 3 && <p className="text-xs text-sand-400">Need at least 3 people to draw.</p>}
            </>
          ) : (
            <p className="text-sm text-sand-300">
              Drawn. <span className="font-bold tabular-nums">{admin.shippedCount}</span> of <span className="tabular-nums">{data.signupCount}</span> gifts marked shipped,{" "}
              <span className="font-bold tabular-nums">{admin.receivedCount}</span> marked received.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
