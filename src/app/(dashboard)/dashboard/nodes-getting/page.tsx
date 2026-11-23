import Link from "next/link";
import { getSecretSanta } from "@/lib/actions/secret-santa";
import { NodesGettingClient } from "./nodes-getting-client";

export default async function NodesGettingPage() {
  const result = await getSecretSanta();
  if ("error" in result) return (
    <div className="space-y-4 text-sand-200">
      <h1 className="text-3xl font-bold">Nodes Getting</h1>
      <p role="alert">{result.error}</p>
      <Link className="text-pink-400 underline" href="/dashboard/nodes-getting">Try again</Link>
    </div>
  );
  return <NodesGettingClient initial={result} />;
}
