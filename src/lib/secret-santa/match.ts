/**
 * Secret Santa matching engine.
 *
 * Goal: everyone gives to someone they've actually burned with.
 *
 * - Produces ONE chain through everyone (A→B→C→…→A). That rules out
 *   two people drawing each other and small closed loops.
 * - Hard rules: nobody draws themselves; no-match pairs never meet (either direction).
 * - Soft goal, in priority order:
 *     1. as few links as possible between people who share no NODE year
 *     2. as much shared history as possible (shared years, plus a little for
 *        shared build/strike events), capped per link so the draw stays varied
 *        instead of always chaining the same veterans together.
 * - Randomised restarts + local search, so each run gives a different good draw.
 */

export type SantaParticipant = {
  id: string;
  years: number[];
  /** profiles.node_events_attended, e.g. "Build 2024", "Strike 2025" */
  events: string[];
};

export type SantaPair = { giver: string; receiver: string };

export type SantaDrawResult = {
  pairs: SantaPair[];
  /** links where giver and receiver share at least one NODE year */
  sharedYearLinks: number;
  /** links with no shared NODE year (unavoidable given the signups) */
  strangerLinks: number;
};

const AFFINITY_CAP = 4;
const STRANGER_PENALTY = 1000;

export function affinity(a: SantaParticipant, b: SantaParticipant): number {
  const years = new Set(a.years);
  const sharedYears = b.years.filter((y) => years.has(y)).length;
  const events = new Set(a.events.filter((e) => e.startsWith("Build") || e.startsWith("Strike")));
  const sharedEvents = b.events.filter((e) => events.has(e)).length;
  return sharedYears + sharedEvents * 0.5;
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function drawSecretSanta(
  participants: SantaParticipant[],
  exclusions: [string, string][],
  opts: { restarts?: number; iterations?: number; random?: () => number } = {}
): SantaDrawResult {
  const n = participants.length;
  if (n < 3) throw new Error("Need at least 3 people signed up to draw.");
  const rand = opts.random ?? Math.random;
  const restarts = opts.restarts ?? 60;
  const iterations = opts.iterations ?? 4000;

  const idx = new Map(participants.map((p, i) => [p.id, i]));
  const blocked: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  for (let i = 0; i < n; i++) blocked[i][i] = true;
  for (const [a, b] of exclusions) {
    const i = idx.get(a), j = idx.get(b);
    if (i === undefined || j === undefined) continue;
    blocked[i][j] = blocked[j][i] = true;
  }
  const aff = participants.map((a) => participants.map((b) => affinity(a, b)));
  const shared = participants.map((a) => participants.map((b) => b.years.some((y) => a.years.includes(y))));

  // Cost of a single giver→receiver link. Lower is better. Infinity = not allowed.
  const linkCost = (i: number, j: number) =>
    blocked[i][j] ? Infinity : (shared[i][j] ? 0 : STRANGER_PENALTY) - Math.min(aff[i][j], AFFINITY_CAP) - rand() * 0.01;
  // Exact cost without jitter, used for scoring whole cycles.
  const fixedCost = (i: number, j: number) =>
    blocked[i][j] ? Infinity : (shared[i][j] ? 0 : STRANGER_PENALTY) - Math.min(aff[i][j], AFFINITY_CAP);
  const cycleCost = (order: number[]) => {
    let c = 0;
    for (let k = 0; k < n; k++) c += fixedCost(order[k], order[(k + 1) % n]);
    return c;
  };

  let best: number[] | null = null;
  let bestCost = Infinity;

  for (let r = 0; r < restarts; r++) {
    // Greedy nearest-neighbour start from a random person, random tie-breaks.
    const start = Math.floor(rand() * n);
    const order = [start];
    const used = new Set(order);
    while (order.length < n) {
      const last = order[order.length - 1];
      let pick = -1, pickCost = Infinity;
      for (const j of shuffle([...Array(n).keys()], rand)) {
        if (used.has(j)) continue;
        const c = linkCost(last, j);
        if (c < pickCost) { pick = j; pickCost = c; }
      }
      if (pick === -1) pick = [...Array(n).keys()].find((j) => !used.has(j))!;
      order.push(pick);
      used.add(pick);
    }

    // Local search: swap two positions or reverse a segment; keep improvements.
    let cost = cycleCost(order);
    for (let it = 0; it < iterations; it++) {
      const a = Math.floor(rand() * n), b = Math.floor(rand() * n);
      if (a === b) continue;
      const cand = [...order];
      if (rand() < 0.5) {
        [cand[a], cand[b]] = [cand[b], cand[a]];
      } else {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        cand.splice(lo, hi - lo + 1, ...cand.slice(lo, hi + 1).reverse());
      }
      const c = cycleCost(cand);
      if (c <= cost) { cost = c; order.splice(0, n, ...cand); }
    }

    if (cost < bestCost) { bestCost = cost; best = order; }
  }

  if (!best || !Number.isFinite(bestCost)) {
    throw new Error("No valid draw exists with the current no-match pairs. Remove one and try again.");
  }

  const pairs = best.map((g, k) => ({ giver: participants[g].id, receiver: participants[best![(k + 1) % n]].id }));
  const sharedYearLinks = best.filter((g, k) => shared[g][best![(k + 1) % n]]).length;
  return { pairs, sharedYearLinks, strangerLinks: n - sharedYearLinks };
}
