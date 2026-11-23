import Link from "next/link";
import { ArrowRight, Gift } from "lucide-react";

// Secret Santa 2026: signups close + draw Dec 15. Banner switches to "see your
// match" after that and disappears in the new year.
const DRAW_DATE = new Date("2026-12-16T00:00:00");
const HIDE_AFTER = new Date("2027-01-10T00:00:00");

export function SecretSantaBanner() {
  const now = new Date();
  if (now >= HIDE_AFTER) return null;
  const drawn = now >= DRAW_DATE;

  return (
    <Link
      href="/dashboard/secret-santa"
      className="group flex flex-col gap-5 rounded-2xl border border-red-400/30 bg-gradient-to-br from-red-600/25 via-pink-600/15 to-emerald-600/15 p-5 transition-colors hover:border-red-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-300">
          <Gift aria-hidden="true" className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-red-200">
            {drawn ? "Matches are out" : "Sign up by Tuesday, December 15"}
          </p>
          <p className="mt-1 text-2xl font-bold text-sand-100">NODE Secret Santa</p>
          <p className="mt-2 text-sm leading-relaxed text-sand-200">
            {drawn
              ? "See who you're gifting, grab their address, and mark it shipped."
              : "Get matched with someone you've burned with and mail them a ~$50 gift."}
          </p>
        </div>
      </div>
      <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-red-500 to-pink-500 px-5 py-2.5 text-sm font-semibold text-white">
        {drawn ? "See your match" : "Join Secret Santa"}
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </span>
    </Link>
  );
}
