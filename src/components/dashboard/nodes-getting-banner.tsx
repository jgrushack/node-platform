import Link from "next/link";
import { AlarmClock, ArrowRight, Gift } from "lucide-react";

// Nodes Getting (NODE's playa gift exchange) 2026: signups close + draw on
// Tuesday Dec 15. Banner switches to "see your match" after that and
// disappears in the new year.
const CLOSE_DATE = new Date("2026-12-15T23:59:59");
const DRAW_DATE = new Date("2026-12-16T00:00:00");
const HIDE_AFTER = new Date("2027-01-10T00:00:00");

export function NodesGettingBanner() {
  const now = new Date();
  if (now >= HIDE_AFTER) return null;
  const drawn = now >= DRAW_DATE;
  const daysLeft = Math.ceil((CLOSE_DATE.getTime() - now.getTime()) / 86_400_000);
  const countdown = daysLeft > 1 ? `${daysLeft} days left` : daysLeft === 1 ? "Last day" : "Closing today";

  return (
    <Link
      href="/dashboard/nodes-getting"
      className="group flex flex-col gap-5 rounded-2xl border border-pink-400/30 bg-gradient-to-br from-[#12051f] via-pink-600/15 to-emerald-600/10 p-5 shadow-[0_0_30px_rgba(236,72,153,0.12)] transition-colors hover:border-pink-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-300">
          <Gift aria-hidden="true" className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          {drawn ? (
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">Matches are out</p>
          ) : (
            <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold uppercase tracking-widest text-pink-300">
              <AlarmClock aria-hidden="true" className="h-3.5 w-3.5" />
              Signups close Tuesday, December 15
              <span className="rounded-full bg-pink-500/20 px-2 py-0.5 normal-case tracking-normal tabular-nums text-pink-100">{countdown}</span>
            </p>
          )}
          <p className="mt-1 text-2xl font-bold text-sand-100">Nodes Getting</p>
          <p className="mt-2 text-sm leading-relaxed text-sand-200">
            {drawn
              ? "See who you're gifting, grab their address, and mark it shipped."
              : "A playa gift exchange. Small gifts, big playa love. Get matched with someone you've burned with and mail them a ~$50 gift."}
          </p>
        </div>
      </div>
      <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 px-5 py-2.5 text-sm font-semibold text-white">
        {drawn ? "See your match" : "Join the gift circle"}
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </span>
    </Link>
  );
}
