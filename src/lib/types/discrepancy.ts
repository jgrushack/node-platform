import { z } from "zod";

/** What part of the app the report is about. Order is the order shown. */
export const DISCREPANCY_AREAS = [
  { value: "profile", label: "My name or profile" },
  { value: "history", label: "My NODE years or badges" },
  { value: "payments", label: "Payments or balance" },
  { value: "roster", label: "Roster or reports" },
  { value: "jobs", label: "Jobs or points" },
  { value: "other", label: "Something else" },
] as const;

export type DiscrepancyArea = (typeof DISCREPANCY_AREAS)[number]["value"];

export const areaLabel = (area: string) =>
  DISCREPANCY_AREAS.find((a) => a.value === area)?.label ?? "Something else";

export const BODY_MAX = 2000;

export const discrepancyReportSchema = z.object({
  area: z.enum(DISCREPANCY_AREAS.map((a) => a.value) as [DiscrepancyArea, ...DiscrepancyArea[]]),
  body: z
    .string()
    .trim()
    .min(5, "Say what looks wrong and what it should be.")
    .max(BODY_MAX, `Keep it under ${BODY_MAX} characters.`),
  pagePath: z.string().trim().max(300).nullable(),
});

export type DiscrepancyReportInput = z.infer<typeof discrepancyReportSchema>;

export const resolveDiscrepancySchema = z.object({
  id: z.uuid(),
  note: z.string().trim().max(BODY_MAX),
});

export type DiscrepancyReport = {
  id: string;
  area: DiscrepancyArea;
  pagePath: string | null;
  body: string;
  status: "open" | "resolved";
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  /** Who reported it. Null on a member's own list. */
  reporterName: string | null;
};
