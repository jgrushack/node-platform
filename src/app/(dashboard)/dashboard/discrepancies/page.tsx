import { listDiscrepancyReports } from "@/lib/actions/discrepancies";
import { DiscrepanciesClient } from "./discrepancies-client";

export default async function DiscrepanciesPage() {
  const result = await listDiscrepancyReports();

  if ("error" in result) {
    return (
      <div>
        <h1 className="text-3xl font-bold text-sand-100">Discrepancies</h1>
        <p className="mt-1 text-red-300">{result.error}</p>
      </div>
    );
  }

  return (
    <DiscrepanciesClient reports={result.reports} isAdmin={result.isAdmin} />
  );
}
