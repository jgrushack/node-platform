// Single source of truth for "what season is it" on public and auth pages.
// Change the year, dates, or application status here and the home hero,
// countdown, login note, dock, apply welcome step, and social previews follow.

export type ApplicationStatus =
  /** Anyone can apply; Apply is in the public nav. */
  | "open"
  /** /apply works by direct link, but is not advertised publicly. */
  | "referral"
  /** Not taking applications. */
  | "closed";

export const SEASON = {
  year: 2027,
  /** Shown under the countdown. Gate opens Sunday, ends Labor Day. */
  dateLabel: "Aug 29 – Sep 6",
  /** The Man burns Saturday night. */
  manBurnsAt: "2027-09-04T21:00:00-07:00",
  applications: "referral" as ApplicationStatus,
} as const;

export const SEASON_TITLE = `NODE ${SEASON.year}`;
