import { z } from "zod";

export const SECRET_SANTA_YEAR = 2026;

export const secretSantaSignupSchema = z.object({
  wishlist: z.string().trim().max(2000, "Keep your wishlist under 2,000 characters."),
  sizes: z.string().trim().max(500, "Keep sizes & allergies under 500 characters."),
  shipName: z.string().trim().min(1, "Who should the package be addressed to?").max(150),
  shipAddress: z.string().trim().min(5, "Add your full shipping address.").max(500),
});
export type SecretSantaSignupInput = z.infer<typeof secretSantaSignupSchema>;

export const secretSantaExclusionSchema = z.object({
  a: z.uuid(),
  b: z.uuid(),
  excluded: z.boolean(),
}).refine((d) => d.a !== d.b, { message: "Choose two different people." });
export type SecretSantaExclusionInput = z.infer<typeof secretSantaExclusionSchema>;

type Details = { wishlist: string; sizes: string; shipName: string; shipAddress: string };

export type SecretSantaData = {
  round: { year: number; signupDeadline: string; budgetDollars: number; status: "open" | "drawn" | "closed"; drawnAt: string | null };
  isAdmin: boolean;
  myName: string | null;
  signupCount: number;
  mine: Details | null;
  giving: (Details & { name: string | null; playaName: string | null; avatarUrl: string | null; shippedAt: string | null; receivedAt: string | null }) | null;
  receiving: { shippedAt: string | null; receivedAt: string | null } | null;
  admin: {
    participants: { id: string; name: string }[];
    exclusions: { a: string; b: string; aName: string | null; bName: string | null }[];
    shippedCount: number;
    receivedCount: number;
  } | null;
};
