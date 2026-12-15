import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import LoginPage from "../page";

const signInWithOtp = vi.fn();

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithOtp } }),
}));

async function requestLink(email: string) {
  render(<LoginPage />);
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: /send magic link/i }));
}

describe("LoginPage magic link", () => {
  beforeEach(() => {
    signInWithOtp.mockReset();
  });

  it("never asks Supabase to create an account", async () => {
    signInWithOtp.mockResolvedValue({ error: null });
    await requestLink("member@example.com");
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
    expect(signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "member@example.com",
        options: expect.objectContaining({ shouldCreateUser: false }),
      })
    );
  });

  it("shows the same screen for an unknown address", async () => {
    signInWithOtp.mockResolvedValue({
      error: { code: "otp_disabled", message: "Signups not allowed for otp" },
    });
    await requestLink("stranger@example.com");
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
    expect(screen.queryByText(/signups not allowed/i)).not.toBeInTheDocument();
  });

  it("still shows other errors", async () => {
    signInWithOtp.mockResolvedValue({
      error: { code: "over_email_send_rate_limit", message: "Too many emails" },
    });
    await requestLink("member@example.com");
    expect(await screen.findByText(/too many emails/i)).toBeInTheDocument();
  });
});
