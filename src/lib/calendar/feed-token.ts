import { sign, signatureMatches } from "@/lib/server-secret";

// The subscribe feed holds members-only events and join links, so it needs a
// secret in its URL (calendar apps can't sign in). Shown only on the
// signed-in calendar page.
const PURPOSE = "calendar-feed";

export function calendarFeedToken(): string {
  return sign(PURPOSE, "2026");
}

export function isCalendarFeedToken(token: string | null): boolean {
  return !!token && signatureMatches(PURPOSE, "2026", token);
}
