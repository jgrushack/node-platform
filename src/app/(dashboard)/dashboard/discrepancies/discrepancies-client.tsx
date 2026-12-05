"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ReportDiscrepancyDialog } from "@/components/dashboard/report-discrepancy-dialog";
import {
  reopenDiscrepancyReport,
  resolveDiscrepancyReport,
} from "@/lib/actions/discrepancies";
import {
  BODY_MAX,
  areaLabel,
  type DiscrepancyReport,
} from "@/lib/types/discrepancy";

type View = "open" | "resolved";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function DiscrepanciesClient({
  reports,
  isAdmin,
}: {
  reports: DiscrepancyReport[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("open");
  const [reportOpen, setReportOpen] = useState(false);
  const [resolving, setResolving] = useState<DiscrepancyReport | null>(null);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  const counts = {
    open: reports.filter((r) => r.status === "open").length,
    resolved: reports.filter((r) => r.status === "resolved").length,
  };
  const shown = reports.filter((r) => r.status === view);

  function resolve() {
    if (!resolving) return;
    startTransition(async () => {
      const res = await resolveDiscrepancyReport({ id: resolving.id, note });
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      setResolving(null);
      setNote("");
      toast.success("Marked as resolved.");
      router.refresh();
    });
  }

  function reopen(report: DiscrepancyReport) {
    startTransition(async () => {
      const res = await reopenDiscrepancyReport(report.id);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Reopened.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-sand-100">Discrepancies</h1>
          <p className="mt-1 max-w-xl text-pretty text-sand-300">
            {isAdmin
              ? "What members have flagged as wrong in the app. Fix it, then mark it resolved so they know."
              : "Things you've flagged as wrong in the app, and what the admins did about them."}
          </p>
        </div>
        <Button
          onClick={() => setReportOpen(true)}
          className="rounded-full bg-pink-600 text-white hover:bg-pink-700"
        >
          <Flag className="mr-2 h-4 w-4" aria-hidden="true" />
          Report a discrepancy
        </Button>
      </div>

      <div
        role="group"
        aria-label="Status"
        className="inline-flex rounded-full border border-pink-500/20 p-0.5"
      >
        {(["open", "resolved"] as const).map((key) => (
          <button
            key={key}
            onClick={() => setView(key)}
            aria-pressed={view === key}
            className={`min-h-9 rounded-full px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
              view === key
                ? "bg-pink-500/20 text-pink-200"
                : "text-sand-300 hover:text-sand-100"
            }`}
          >
            {key}
            <span className="ml-1.5 tabular-nums opacity-80">{counts[key]}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-sand-400/10 px-6 py-12 text-center text-sand-300">
          {view === "open"
            ? isAdmin
              ? "Nothing open. New reports from members show up here."
              : reports.length === 0
                ? "You haven't reported anything. If a name, a year, a badge or a balance looks wrong, use the button above."
                : "Nothing open. Everything you reported has been handled."
            : "Nothing resolved yet."}
        </p>
      ) : (
        <ul className="glass-card divide-y divide-pink-500/10 overflow-hidden rounded-2xl">
          {shown.map((r) => (
            <li key={r.id} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                <span className="font-semibold text-sand-100">
                  {areaLabel(r.area)}
                </span>
                {r.reporterName && (
                  <span className="text-sand-300">from {r.reporterName}</span>
                )}
                <span className="text-sand-400">{formatDate(r.createdAt)}</span>
                {r.pagePath && (
                  <Link
                    href={r.pagePath}
                    className="text-pink-300 underline-offset-2 hover:underline"
                  >
                    {r.pagePath.replace("/dashboard", "") || "Overview"}
                  </Link>
                )}
              </div>

              <p className="max-w-prose whitespace-pre-wrap text-sand-200">
                {r.body}
              </p>

              {r.status === "resolved" && (
                <div className="rounded-xl bg-emerald-500/10 px-4 py-3 text-sm">
                  <p className="text-emerald-300">
                    Resolved{r.resolvedAt ? ` ${formatDate(r.resolvedAt)}` : ""}
                  </p>
                  {r.adminNote && (
                    <p className="mt-1 max-w-prose whitespace-pre-wrap text-sand-200">
                      {r.adminNote}
                    </p>
                  )}
                </div>
              )}

              {isAdmin && (
                <div>
                  {r.status === "open" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full border-pink-500/30 text-pink-200 hover:bg-pink-500/10"
                      onClick={() => {
                        setNote("");
                        setResolving(r);
                      }}
                    >
                      Mark resolved
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-sand-300 hover:text-sand-100"
                      disabled={pending}
                      onClick={() => reopen(r)}
                    >
                      Reopen
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ReportDiscrepancyDialog open={reportOpen} onOpenChange={setReportOpen} />

      <Dialog
        open={!!resolving}
        onOpenChange={(open) => {
          if (!open) setResolving(null);
        }}
      >
        <DialogContent className="border-pink-500/10 bg-[rgba(36,3,68,0.92)] backdrop-blur-xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sand-100">Mark as resolved</DialogTitle>
            <DialogDescription className="text-pretty text-sand-300">
              {resolving?.reporterName ?? "The member"} will see this as
              resolved, along with your note.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="resolve-note" className="text-sand-200">
              Note to the member (optional)
            </Label>
            <Textarea
              id="resolve-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              maxLength={BODY_MAX}
              placeholder="Added 2019 to your NODE years."
            />
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              className="text-sand-300 hover:text-sand-100"
              onClick={() => setResolving(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={resolve}
              className="rounded-full bg-pink-600 text-white hover:bg-pink-700"
            >
              {pending ? "Saving…" : "Mark resolved"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
