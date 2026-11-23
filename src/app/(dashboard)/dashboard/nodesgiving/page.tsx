import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";
import { getNodesgiving } from "@/lib/actions/nodesgiving";

// Nodesgiving 2026 (Nov 21) has happened. RSVPs and dish signups are closed
// (the database also rejects writes after the event date — migration 00068).
// Attendees received a "Nodesgiving 2026" entry in profiles.node_events_attended,
// which drives the Nodesgiving badge.
export default async function NodesgivingPage() {
  const result = await getNodesgiving();
  const going = "error" in result ? null : result.counts.going;
  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-pink-400/30 bg-gradient-to-br from-[#70486d]/40 via-[#a45d72]/25 to-[#e29b67]/15 p-6 text-sand-200">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-pink-500/15 text-pink-300">
        <UtensilsCrossed aria-hidden="true" className="h-5 w-5" />
      </div>
      <h1 className="text-3xl font-bold text-sand-100">Nodesgiving 2026 has wrapped</h1>
      <p className="leading-relaxed">
        Thank you to {going ? <span className="font-bold tabular-nums">{going}</span> : "everyone"} who
        came out, cooked, and cleaned up. RSVPs and dish signups are closed. Everyone who attended
        now has a Nodesgiving badge on their profile.
      </p>
      <Link className="inline-block text-pink-400 underline" href="/dashboard">Back to dashboard</Link>
    </div>
  );
}
