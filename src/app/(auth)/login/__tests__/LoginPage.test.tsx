import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import LoginPage from "../page";

const signInWithOtp = vi.fn();
vi.mock("@/lib/supabase/link-sender", () => ({
  createLinkSender: () => ({ auth: { signInWithOtp } }),
}));
const verifyOtp = vi.fn();

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithOtp, verifyOtp } }),
}));

async function requestLink(email: string) {
  render(<LoginPage />);
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: /send magic link/i }));
}

describe("LoginPage magic link", () => {
  beforeEach(() => {
    signInWithOtp.mockReset();
    verifyOtp.mockReset();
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

  it("signs in with the code from the email", async () => {
    signInWithOtp.mockResolvedValue({ error: null });
    verifyOtp.mockResolvedValue({ error: null });
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      value: { ...window.location, set href(v: string) { assign(v); } },
      writable: true,
    });
    await requestLink("member@example.com");
    fireEvent.change(await screen.findByLabelText(/code from the email/i), {
      target: { value: "12 34 56" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/auth/callback"));
    expect(verifyOtp).toHaveBeenCalledWith({
      email: "member@example.com",
      token: "123456",
      type: "email",
    });
  });

  it("says so when the code is wrong", async () => {
    signInWithOtp.mockResolvedValue({ error: null });
    verifyOtp.mockResolvedValue({ error: { message: "Token has expired or is invalid" } });
    await requestLink("member@example.com");
    fireEvent.change(await screen.findByLabelText(/code from the email/i), {
      target: { value: "000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByText(/that code didn't work/i)).toBeInTheDocument();
  });
});
