import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import ConfirmClient from "../confirm-client";

const setSession = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { setSession } }),
}));

const replace = vi.fn();
function visit(hash: string) {
  Object.defineProperty(window, "location", {
    value: { hash, replace },
    writable: true,
  });
  render(<ConfirmClient />);
}

describe("ConfirmClient", () => {
  beforeEach(() => {
    setSession.mockReset();
    replace.mockReset();
  });

  it("stores the session from the link and finishes in the callback", async () => {
    setSession.mockResolvedValue({ error: null });
    visit("#access_token=a&refresh_token=r&type=magiclink");
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/auth/callback"));
    expect(setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "r" });
  });

  it("sends a link with no session back to the login page", async () => {
    visit("");
    await vi.waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/login?error=link_expired")
    );
    expect(setSession).not.toHaveBeenCalled();
  });

  it("sends a rejected session back to the login page", async () => {
    setSession.mockResolvedValue({ error: { message: "bad" } });
    visit("#access_token=a&refresh_token=r");
    await vi.waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/login?error=link_expired")
    );
  });
});
