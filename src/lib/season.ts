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

/** Days before gate opens when a season stops taking applications. */
const CUTOFF_DAYS_BEFORE_BURN = 7;

/** Last day an application counts toward each camp year. */
export type SeasonCutoffs = Record<number, string | null | undefined>;

/** A camp year's cutoff: one week before its start date (camp_years.start_date). */
export function seasonCutoff(startDate: string | null | undefined): string | null {
  if (!startDate) return null;
  const d = new Date(`${startDate.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - CUTOFF_DAYS_BEFORE_BURN);
  return d.toISOString().slice(0, 10);
}

// Years with no start date on file: gate usually opens in the last days of August.
const cutoffFor = (year: number, cutoffs: SeasonCutoffs) =>
  cutoffs[year] ?? `${year}-08-22`;

/**
 * Which camp year something dated `iso` belongs to. Anything after a year's
 * cutoff counts toward the next year, so a season's applications archive
 * themselves a week before that burn starts.
 */
export function seasonYearFor(iso: string, cutoffs: SeasonCutoffs = {}): number {
  const day = iso.slice(0, 10);
  const year = Number(day.slice(0, 4));
  return day > cutoffFor(year, cutoffs) ? year + 1 : year;
}

/** Last day that still counts toward the season before `season`. */
export function previousCutoff(season: number, cutoffs: SeasonCutoffs = {}): string {
  return cutoffFor(season - 1, cutoffs);
}
