import { redirect } from "next/navigation";

// Renamed to Nodes Getting — keep the old link working.
export default function SecretSantaRedirect() {
  redirect("/dashboard/nodes-getting");
}
