"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { SEASON } from "@/lib/season";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Lock, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isUnknownAddress } from "@/lib/auth-errors";
import { createLinkSender } from "@/lib/supabase/link-sender";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"password" | "magic">("magic");
  const [magicSent, setMagicSent] = useState(false);
  const [code, setCode] = useState("");
  const [inApp, setInApp] = useState(false);
  const searchParams = useSearchParams();

  // Inside the iPhone app a magic link opens Safari, not the app, so the
  // app starts on password sign-in. The app marks itself in the user agent
  // (see mobile/capacitor.config.json).
  useEffect(() => {
    if (!navigator.userAgent.includes("NODEApp")) return;
    queueMicrotask(() => {
      setInApp(true);
      setMode("password");
    });
  }, []);

  // The callback sends people here when a link fails. That is usually not
  // expiry: the link was opened in a different browser from the one that
  // asked for it, or opened twice. Shown until something else sets an error.
  const linkError = searchParams.get("error");
  const shownError =
    error ||
    (linkError === "link_expired"
      ? "That sign-in link didn't work. Request a new one, or use the code from the email."
      : linkError === "not_member"
        ? "That email isn't set up as a NODE member. If you think it should be, ask an admin."
        : "");

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      window.location.href = "/dashboard";
    }
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    // Not the normal client: its links only work in the browser that asked.
    const { error } = await createLinkSender().auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        // Accounts are created when an application is approved
        // (lib/actions/applications.ts) or by an admin invite. Signing in
        // must never create one: a typo used to make a stray empty account.
        shouldCreateUser: false,
      },
    });
    setLoading(false);
    // An unknown address comes back as otp_disabled. Show the same screen as
    // for a member, so this box can't be used to test who is a member.
    if (error && !isUnknownAddress(error)) {
      setError(error.message);
    } else {
      setMagicSent(true);
    }
  }

  // The email carries a one-time code as well as the link. Typing the code
  // works in any browser or app, so it doesn't depend on opening the link in
  // the same browser that asked for it.
  async function handleCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: code.trim(),
      type: "email",
    });
    if (error) {
      setLoading(false);
      setError("That code didn't work. Check it, or request a new email.");
    } else {
      // The callback sets up the profile on a first sign-in, as for a link.
      window.location.href = "/auth/callback";
    }
  }

  if (magicSent) {
    return (
      <div className="space-y-6 text-center">
        <div>
          <Mail className="mx-auto h-12 w-12 text-pink-400" />
          <h1 className="mt-4 text-2xl font-bold text-sand-100">
            Check your email
          </h1>
          <p className="mt-2 text-sm text-sand-300">
            If <span className="font-medium text-sand-100">{email}</span>{" "}
            belongs to a NODE member, a sign-in email is on its way.
            <br />
            Open its link, or type the code from it below.
          </p>
          <p className="mt-3 text-xs text-sand-400">
            Nothing after a few minutes? Check the address for typos (dots
            count), or ask an admin which email you&apos;re signed up with.
          </p>
        </div>
        <form onSubmit={handleCode} className="space-y-3 text-left">
          {error && (
            <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
          <Label htmlFor="code" className="text-sand-200">
            Code from the email
          </Label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6,10}"
            maxLength={10}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="text-center tracking-[0.3em]"
            required
          />
          <Button
            type="submit"
            disabled={loading || code.length < 6}
            className="w-full rounded-full bg-pink-600 font-semibold text-white hover:bg-pink-700 glow-pink"
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>
        <Button
          variant="ghost"
          className="text-sand-400 hover:text-sand-200"
          onClick={() => {
            setMagicSent(false);
            setEmail("");
            setCode("");
            setError("");
          }}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={mode === "password" ? handlePasswordLogin : handleMagicLink}
      className="space-y-6"
    >
      <div className="text-center">
        <h1 className="text-2xl font-bold text-sand-100">Welcome back</h1>
        <p className="mt-1 text-sm text-sand-300">Sign in to your account</p>
      </div>

      {shownError && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {shownError}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="email" className="text-sand-200">
          Email
        </Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sand-400" />
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="pl-10"
            required
          />
        </div>
      </div>

      {mode === "password" && (
        <div className="space-y-2">
          <Label htmlFor="password" className="text-sand-200">
            Password
          </Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sand-400" />
            <Input
              id="password"
              type="password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10"
              required
            />
          </div>
        </div>
      )}

      <Button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-pink-600 font-semibold text-white hover:bg-pink-700 glow-pink"
      >
        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {loading
          ? mode === "magic"
            ? "Sending link..."
            : "Signing in..."
          : mode === "magic"
            ? "Send Magic Link"
            : "Sign In"}
      </Button>

      <button
        type="button"
        onClick={() => {
          setMode(mode === "password" ? "magic" : "password");
          setError("");
        }}
        className="w-full text-center text-sm text-sand-400 hover:text-sand-200 transition-colors"
      >
        {mode === "password"
          ? inApp
            ? "Email me a magic link (opens in Safari)"
            : "Sign in with a magic link instead"
          : "Sign in with password instead"}
      </button>

      <p className="text-center text-sm text-sand-400">
        {SEASON.applications === "open" ? (
          <>
            New here?{" "}
            <Link href="/apply" className="font-medium text-pink-400 underline underline-offset-4 hover:text-pink-300">
              Apply to camp with us
            </Link>
          </>
        ) : SEASON.applications === "referral" ? (
          `New here? NODE ${SEASON.year} grows by referral. Ask the camper who invited you for the application link.`
        ) : (
          `New here? Applications for NODE ${SEASON.year} aren't open yet.`
        )}
      </p>
    </form>
  );
}
