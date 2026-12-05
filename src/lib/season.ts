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

/** Burn end dates by year (camp_years.end_date). Missing years fall back to Sep 10. */
export type BurnEnds = Record<number, string | null | undefined>;

const burnEnd = (year: number, ends: BurnEnds) => ends[year] ?? `${year}-09-10`;

/**
 * Which camp year something dated `iso` belongs to. Anything after a year's
 * burn has ended counts toward the next year, so last season's applications
 * archive themselves the day after the burn.
 */
export function seasonYearFor(iso: string, ends: BurnEnds = {}): number {
  const day = iso.slice(0, 10);
  const year = Number(day.slice(0, 4));
  return day > burnEnd(year, ends) ? year + 1 : year;
}

/** Last day that still counts toward the season before `season`. */
export function previousBurnEnd(season: number, ends: BurnEnds = {}): string {
  return burnEnd(season - 1, ends);
}
