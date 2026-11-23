import Link from "next/link";
import { getSecretSanta } from "@/lib/actions/secret-santa";
import { SecretSantaClient } from "./secret-santa-client";

export default async function SecretSantaPage() {
  const result = await getSecretSanta();
  if ("error" in result) return (
    <div className="space-y-4 text-sand-200">
      <h1 className="text-3xl font-bold">Secret Santa</h1>
      <p role="alert">{result.error}</p>
      <Link className="text-pink-400 underline" href="/dashboard/secret-santa">Try again</Link>
    </div>
  );
  return <SecretSantaClient initial={result} />;
}
