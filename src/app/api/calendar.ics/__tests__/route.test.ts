import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const b: Record<string, unknown> = {};
    for (const m of ["from", "select", "eq", "order"]) b[m] = vi.fn(() => b);
    b.single = vi.fn(() => Promise.resolve({ data: null }));
    return b;
  },
}));

beforeAll(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
});

describe("calendar feed", () => {
  it("refuses a request with no token", async () => {
    const { GET } = await import("../route");
    const res = await GET(new Request("https://node.family/api/calendar.ics"));
    expect(res.status).toBe(404);
  });

  it("refuses a wrong token", async () => {
    const { GET } = await import("../route");
    const res = await GET(new Request("https://node.family/api/calendar.ics?token=nope"));
    expect(res.status).toBe(404);
  });

  it("serves the feed with the right token", async () => {
    const { GET } = await import("../route");
    const { calendarFeedToken } = await import("@/lib/calendar/feed-token");
    const res = await GET(
      new Request(`https://node.family/api/calendar.ics?token=${calendarFeedToken()}`)
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("BEGIN:VCALENDAR");
  });
});
