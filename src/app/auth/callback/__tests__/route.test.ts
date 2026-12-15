import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "../route";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

// A query builder whose every call chains and whose terminal calls resolve
// to { data }.
function table(data: unknown) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "update", "upsert"]) b[m] = vi.fn(() => b);
  b.single = vi.fn(() => Promise.resolve({ data }));
  b.maybeSingle = vi.fn(() => Promise.resolve({ data }));
  return b;
}

const signOut = vi.fn();

function setup(opts: {
  exchangeError?: boolean;
  user?: { id: string; email: string } | null;
  profile?: unknown;
  application?: unknown;
}) {
  const user = opts.user === undefined ? { id: "u1", email: "a@b.c" } : opts.user;
  vi.mocked(createClient).mockResolvedValue({
    auth: {
      exchangeCodeForSession: vi.fn(() =>
        Promise.resolve({ error: opts.exchangeError ? { message: "x" } : null })
      ),
      getUser: vi.fn(() => Promise.resolve({ data: { user } })),
      signOut,
    },
    from: vi.fn(() => table(opts.profile ?? null)),
  } as never);
  vi.mocked(createAdminClient).mockReturnValue({
    from: vi.fn((name: string) =>
      table(name === "applications" ? opts.application ?? null : opts.profile ?? null)
    ),
    rpc: vi.fn(() => Promise.resolve({ error: null })),
  } as never);
}

async function visit(query: string) {
  const res = await GET(new Request(`https://node.family/auth/callback${query}`));
  return res.headers.get("location");
}

describe("auth callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends a member with a link code to the dashboard", async () => {
    setup({ profile: { id: "u1" } });
    expect(await visit("?code=abc")).toBe("https://node.family/dashboard");
  });

  it("sends a failed link code to the login page", async () => {
    setup({ exchangeError: true });
    expect(await visit("?code=abc")).toBe(
      "https://node.family/login?error=link_expired"
    );
  });

  it("finishes a code sign-in that arrives already signed in", async () => {
    setup({ profile: { id: "u1" } });
    expect(await visit("")).toBe("https://node.family/dashboard");
  });

  it("passes a link with no code and no session on to /auth/confirm", async () => {
    setup({ user: null });
    expect(await visit("")).toBe("https://node.family/auth/confirm");
  });

  it("signs out an account that has no profile and no approved application", async () => {
    setup({ profile: null, application: null });
    expect(await visit("?code=abc")).toBe(
      "https://node.family/login?error=not_member"
    );
    expect(signOut).toHaveBeenCalled();
  });
});
