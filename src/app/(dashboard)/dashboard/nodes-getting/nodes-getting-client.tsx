"use client";

import Link from "next/link";
import { useState } from "react";
import { AlarmClock, Check, Copy, Flame, Gift, Heart, Package, PackageCheck, Shuffle, Sparkles, UsersRound, X } from "lucide-react";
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

// Nodes Getting — NODE's playa gift exchange (internally "secret santa").
// Palette follows the promo: neon pink + playa green on a dark night, fire glow.
const panel = "rounded-2xl border border-pink-400/20 bg-gradient-to-br from-pink-500/[.07] via-[#12051f]/40 to-emerald-500/[.05] p-5 sm:p-6";
const selectStyle = "w-full rounded-md border border-pink-500/20 bg-background p-2 text-sm";
const primary = "rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 text-white shadow-[0_0_18px_rgba(236,72,153,0.35)] hover:from-pink-400 hover:to-fuchsia-400";

const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

function daysUntil(d: string) {
  const end = new Date(`${d}T23:59:59`);
  return Math.ceil((end.getTime() - Date.now()) / 86_400_000);
}

const blank: SecretSantaSignupInput = { wishlist: "", sizes: "", shipName: "", shipAddress: "" };

export function NodesGettingClient({ initial }: { initial: SecretSantaData }) {
  const [data, setData] = useState(initial);
  const [form, setForm] = useState<SecretSantaSignupInput>(initial.mine ?? { ...blank, shipName: initial.myName ?? "" });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pairA, setPairA] = useState("");
  const [pairB, setPairB] = useState("");
  const { round, mine, giving, receiving, admin } = data;
  const open = round.status === "open";
  const closeDate = fmtDate(round.signupDeadline);
  const daysLeft = daysUntil(round.signupDeadline);
  const daysLeftLabel = daysLeft > 1 ? `${daysLeft} days left` : daysLeft === 1 ? "Last day to sign up" : "Closing today";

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
    if (!window.confirm(`Run the Nodes Getting draw for ${admin.participants.length} people? Signups close and everyone is emailed their match. This can't be undone from the app.`)) return;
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
          <span>Sizes, allergies & hard no&rsquo;s (optional)</span>
          <Input value={form.sizes} maxLength={500} onChange={(e) => setForm({ ...form, sizes: e.target.value })} placeholder="e.g. Shirt M, no nuts, nothing scented" />
        </label>
        <label className="block space-y-2 text-sm">
          <span>Name on the package</span>
          <Input required value={form.shipName} maxLength={150} onChange={(e) => setForm({ ...form, shipName: e.target.value })} />
        </label>
        <label className="block space-y-2 text-sm">
          <span>Shipping address</span>
          <Textarea required value={form.shipAddress} maxLength={500} rows={3} onChange={(e) => setForm({ ...form, shipAddress: e.target.value })} placeholder={"Street, apt\nCity, State ZIP"} />
          <span className="block text-xs text-sand-400">Only the person gifting you will see this. Not admins, not anyone else.</span>
        </label>
        <Button type="submit" className={primary}>{busy ? "Saving…" : submitLabel}</Button>
      </fieldset>
    </form>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 text-sand-100">
      {/* Hero — promo video beside the pitch */}
      <header className="relative overflow-hidden rounded-[2rem] border border-pink-400/25 bg-[#0b0216] shadow-[0_0_60px_rgba(236,72,153,0.12)]">
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-orange-500/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 -left-10 h-56 w-56 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative grid items-center gap-8 p-6 sm:p-10 md:grid-cols-[1.25fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.22em] text-emerald-300">NODE {round.year} · a playa gift exchange</p>
            <h1 className="mt-3 text-[clamp(2.75rem,7vw,4.75rem)] leading-[0.95] text-sand-100">Nodes<br />Getting</h1>
            <p className="mt-5 text-xl text-pink-200">Small gifts. <span className="text-pink-400">Big playa love.</span></p>
            <p className="mt-3 max-w-md text-sand-300">Join the gift circle. We match you with a fellow NODE you&rsquo;ve burned alongside, and you mail them a little warmth.</p>

            {/* Signup deadline — the thing people need to know */}
            {open ? (
              <div className="mt-6 rounded-2xl border border-pink-400/40 bg-pink-500/10 p-4 shadow-[0_0_24px_rgba(236,72,153,0.18)]">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-pink-300"><AlarmClock className="h-4 w-4" /> Signups close</p>
                <p className="mt-1 text-2xl font-bold">{closeDate}</p>
                <p className="mt-1 text-sm text-sand-300">
                  <span className="font-bold tabular-nums text-pink-200">{daysLeftLabel}</span> · matches go out by email that day
                </p>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">Signups closed</p>
                <p className="mt-1 text-lg font-bold">Matches went out {round.drawnAt ? fmtDate(round.drawnAt.slice(0, 10)) : ""}</p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1.5"><Heart className="h-4 w-4 text-pink-300" /> About <span className="font-bold tabular-nums">${round.budgetDollars}</span></span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1.5"><UsersRound className="h-4 w-4 text-emerald-300" /> <span className="font-bold tabular-nums">{data.signupCount}</span> in the circle</span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1.5"><Package className="h-4 w-4 text-orange-300" /> Shipped by mail</span>
            </div>
            {open && <a href="#signup-heading" className={`mt-6 inline-flex items-center gap-2 px-6 py-3 text-sm font-bold ${primary}`}><Gift className="h-4 w-4" /> {mine ? "Edit your wishlist" : "Join the gift circle"}</a>}
          </div>
          <video
            className="mx-auto w-full max-w-[300px] rounded-2xl border border-pink-400/20 shadow-[0_0_40px_rgba(236,72,153,0.25)]"
            src="/videos/nodes-getting.mp4"
            poster="/videos/nodes-getting-poster.jpg"
            autoPlay
            muted
            loop
            playsInline
            controls
            preload="metadata"
            aria-label="Nodes Getting promo: glowing NODE trees on the playa at night, a campfire, and the line 'Small gifts. Big playa love.'"
          />
        </div>
      </header>

      {/* How it works */}
      <div className="grid gap-3 md:grid-cols-3">
        {[
          { icon: Sparkles, title: `Sign up by ${closeDate.split(", ")[1] ?? closeDate}`, text: "Add a wishlist and where to ship. Change it any time." },
          { icon: Flame, title: "Get matched with your people", text: "We pair you with someone you've burned with, so you're gifting a friend, not a stranger." },
          { icon: Gift, title: "Make a little playa magic", text: `Mail them something around $${round.budgetDollars}, then hit "Mark as shipped".` },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-pink-400/15 bg-pink-500/[.04] p-5">
            <Icon aria-hidden="true" className="mb-3 h-5 w-5 text-pink-300" />
            <h2 className="font-sans text-sm font-semibold text-pink-100">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-sand-300">{text}</p>
          </div>
        ))}
      </div>

      {/* Signup (open) */}
      {open && (
        <section className={`${panel} space-y-5`} aria-labelledby="signup-heading">
          {mine ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="signup-heading" tabIndex={-1} className="scroll-mt-6 flex items-center gap-2 font-sans text-xl font-semibold"><Check className="h-5 w-5 text-emerald-400" /> You&rsquo;re in the circle!</h2>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (window.confirm("Leave Nodes Getting?")) void run(withdrawSecretSanta, "You've left the gift circle.", () => setForm({ ...blank, shipName: data.myName ?? "" })); }}>
                <X className="mr-1 h-4 w-4" /> Drop out
              </Button>
            </div>
          ) : (
            <h2 id="signup-heading" tabIndex={-1} className="scroll-mt-6 flex items-center gap-2 font-sans text-xl font-semibold"><Gift className="h-5 w-5 text-pink-300" /> Join the gift circle</h2>
          )}
          <p className="rounded-lg bg-pink-500/10 px-3 py-2 text-sm text-pink-100">
            <AlarmClock className="mr-1.5 inline h-4 w-4 -translate-y-px" />
            <strong>Signups close {closeDate}.</strong>{" "}
            {mine
              ? "Your match lands in your inbox that day. You can update your wishlist and address any time."
              : `Your match lands in your inbox that day. Then mail them something around $${round.budgetDollars}.`}
          </p>
          {!data.myName ? (
            <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-200">
              Add your first and last name to your <Link href="/dashboard/profile" className="underline">NODE profile</Link> first, so whoever&rsquo;s gifting you knows who you are.
            </p>
          ) : detailsForm(mine ? "Save changes" : "Count me in 🎁", () => void run(() => saveSecretSantaSignup(form), mine ? "Saved." : `You're in! Watch your inbox on ${closeDate} for your match.`))}
        </section>
      )}

      {/* After the draw */}
      {!open && giving && (
        <section className={`${panel} space-y-5`} aria-labelledby="giving-heading">
          <h2 id="giving-heading" className="flex items-center gap-2 font-sans text-xl font-semibold"><Gift className="h-5 w-5 text-pink-300" /> You&rsquo;re gifting</h2>
          <div className="flex items-center gap-4">
            {giving.avatarUrl
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={giving.avatarUrl} alt="" className="h-16 w-16 rounded-full object-cover" />
              : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-pink-500/15 text-2xl font-bold text-pink-200">{(giving.name ?? "?").charAt(0)}</div>}
            <div>
              <p className="text-2xl font-bold">{giving.name}</p>
              {giving.playaName && <p className="text-sand-400">&ldquo;{giving.playaName}&rdquo;</p>}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-xl bg-black/20 p-4">
              <p className="text-xs uppercase tracking-wider text-sand-400">Wishlist</p>
              <p className="whitespace-pre-wrap text-sm">{giving.wishlist || "No wishlist — surprise them!"}</p>
              {giving.sizes && <><p className="pt-2 text-xs uppercase tracking-wider text-sand-400">Sizes & no&rsquo;s</p><p className="whitespace-pre-wrap text-sm">{giving.sizes}</p></>}
            </div>
            <div className="space-y-3 rounded-xl bg-black/20 p-4">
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
            <h2 id="receiving-heading" className="font-sans text-lg font-semibold">Your gift</h2>
            <p className="mt-1 text-sm text-sand-300">
              {receiving.receivedAt ? "Received — hope you love it!" : receiving.shippedAt ? "It's on the way 📦" : "Someone in the circle is on the hunt for you…"}
            </p>
          </div>
          {receiving.receivedAt ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => setSecretSantaReceived(false), "Unmarked.")}>Undo</Button>
          ) : (
            <Button variant="outline" disabled={busy} onClick={() => void run(() => setSecretSantaReceived(true), "Yay! Your gifter will see you got it.")}>
              <PackageCheck className="mr-2 h-4 w-4" /> I got my gift
            </Button>
          )}
        </section>
      )}

      {!open && mine && (
        <section className={`${panel} space-y-4`}>
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-lg font-semibold">Your wishlist & address</h2>
            <Button variant="ghost" size="sm" onClick={() => setEditing(!editing)}>{editing ? "Close" : "Edit"}</Button>
          </div>
          {editing && detailsForm("Save changes", () => void run(() => updateSecretSantaDetails(form), "Saved — your gifter sees the update.", () => setEditing(false)))}
        </section>
      )}

      {!open && !giving && !mine && (
        <section className={panel}>
          <p className="text-sand-300">Signups for Nodes Getting {round.year} closed on {closeDate} and matches are out. Catch the next gift circle!</p>
        </section>
      )}

      {/* Admin */}
      {admin && (
        <section className={`${panel} space-y-5`} aria-labelledby="admin-heading">
          <div>
            <h2 id="admin-heading" className="flex items-center gap-2 font-sans text-xl font-semibold"><Shuffle className="h-5 w-5 text-pink-400" /> Admin · Draw</h2>
            <p className="mt-2 text-sm text-sand-400">
              Run the draw on <strong className="text-sand-200">{closeDate}</strong>, once signups close. It makes one chain through everyone, so nobody gets someone who also has them. It pairs people who share NODE years (and builds or strikes) wherever possible.
              You&rsquo;ll only see totals, never who has whom. Addresses and wishlists stay private.
            </p>
          </div>

          {open ? (
            <>
              <div>
                <p className="mb-2 text-sm font-medium">In the circle (<span className="tabular-nums">{admin.participants.length}</span>)</p>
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
                <Shuffle className="mr-2 h-4 w-4" /> {busy ? "Working…" : "Close signups, draw & email everyone"}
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
