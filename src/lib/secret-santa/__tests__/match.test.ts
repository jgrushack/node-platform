import { describe, expect, it } from "vitest";
import { drawSecretSanta, type SantaParticipant } from "../match";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function check(people: SantaParticipant[], pairs: { giver: string; receiver: string }[]) {
  expect(pairs).toHaveLength(people.length);
  expect(new Set(pairs.map((p) => p.giver)).size).toBe(people.length);
  expect(new Set(pairs.map((p) => p.receiver)).size).toBe(people.length);
  for (const p of pairs) expect(p.giver).not.toBe(p.receiver);
  // single cycle: walk from the first giver and visit everyone
  const next = new Map(pairs.map((p) => [p.giver, p.receiver]));
  const seen = new Set<string>();
  let cur = pairs[0].giver;
  while (!seen.has(cur)) { seen.add(cur); cur = next.get(cur)!; }
  expect(seen.size).toBe(people.length);
}

describe("drawSecretSanta", () => {
  it("rejects fewer than 3 people", () => {
    expect(() => drawSecretSanta([{ id: "a", years: [], events: [] }, { id: "b", years: [], events: [] }], [])).toThrow();
  });

  it("makes one valid chain and keeps people with their own cohort", () => {
    // Two cohorts that never overlapped + nobody bridging them except a vet.
    const people: SantaParticipant[] = [
      ...["a1", "a2", "a3", "a4"].map((id) => ({ id, years: [2018, 2019], events: [] })),
      ...["b1", "b2", "b3", "b4"].map((id) => ({ id, years: [2025, 2026], events: [] })),
      { id: "vet", years: [2018, 2019, 2022, 2023, 2024, 2025, 2026], events: [] },
    ];
    for (let s = 1; s <= 20; s++) {
      const r = drawSecretSanta(people, [], { random: seeded(s), restarts: 20, iterations: 1500 });
      check(people, r.pairs);
      // A single cycle must cross between cohorts at least twice; the vet can
      // carry both crossings, so at most 1 stranger link is ever needed.
      expect(r.strangerLinks).toBeLessThanOrEqual(1);
    }
  });

  it("never pairs a no-match couple, in either direction", () => {
    const people: SantaParticipant[] = ["a", "b", "c", "d", "e"].map((id) => ({ id, years: [2026], events: [] }));
    for (let s = 1; s <= 30; s++) {
      const r = drawSecretSanta(people, [["a", "b"], ["c", "d"]], { random: seeded(s), restarts: 10, iterations: 500 });
      check(people, r.pairs);
      for (const p of r.pairs) {
        expect([p.giver, p.receiver].sort().join()).not.toBe("a,b");
        expect([p.giver, p.receiver].sort().join()).not.toBe("c,d");
      }
    }
  });

  it("errors when the no-match pairs make a draw impossible", () => {
    const people: SantaParticipant[] = ["a", "b", "c"].map((id) => ({ id, years: [2026], events: [] }));
    expect(() => drawSecretSanta(people, [["a", "b"]], { restarts: 5, iterations: 100 })).toThrow(/No valid draw/);
  });
});
