import { cookies } from "next/headers";
import { sign, signatureMatches } from "@/lib/server-secret";

// The apply form is anonymous, so the browser that started an application
// proves it owns it with a signed, HttpOnly cookie. Without it, anyone who
// learned an application id could rewrite it (e.g. its email, so the
// approval and new account went to them) or replace its video.
const COOKIE = "node_application";
const PURPOSE = "application-draft";

export async function rememberApplication(id: string): Promise<void> {
  (await cookies()).set(COOKIE, `${id}.${sign(PURPOSE, id)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function ownsApplication(id: string): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const dot = value.lastIndexOf(".");
  if (dot < 0) return false;
  const cookieId = value.slice(0, dot);
  return cookieId === id && signatureMatches(PURPOSE, cookieId, value.slice(dot + 1));
}
