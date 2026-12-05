"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createDiscrepancyReport } from "@/lib/actions/discrepancies";
import {
  BODY_MAX,
  DISCREPANCY_AREAS,
  type DiscrepancyArea,
} from "@/lib/types/discrepancy";

const LIST_PATH = "/dashboard/discrepancies";

/** Best guess at the topic from the page the member is on. */
function areaForPath(path: string): DiscrepancyArea {
  if (path.startsWith("/dashboard/profile")) return "profile";
  if (path.startsWith("/dashboard/members")) return "history";
  if (path.startsWith("/dashboard/payments")) return "payments";
  if (path.startsWith("/dashboard/reports")) return "roster";
  if (path.startsWith("/dashboard/jobs")) return "jobs";
  return "other";
}

export function ReportDiscrepancyDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [area, setArea] = useState<DiscrepancyArea | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Until the member picks a topic, follow the page they are on.
  const chosenArea = area ?? areaForPath(pathname);
  // The list page says nothing about where the problem is.
  const pagePath = pathname === LIST_PATH ? null : pathname;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 5) {
      setError("Say what looks wrong and what it should be.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await createDiscrepancyReport({
        area: chosenArea,
        body,
        pagePath,
      });
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setBody("");
      setArea(null);
      onOpenChange(false);
      toast.success("Sent to the admins.", {
        action:
          pathname === LIST_PATH
            ? undefined
            : { label: "View your reports", onClick: () => router.push(LIST_PATH) },
      });
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-pink-500/10 bg-[rgba(36,3,68,0.92)] backdrop-blur-xl sm:max-w-md">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="text-sand-100">Report a discrepancy</DialogTitle>
            <DialogDescription className="text-pretty text-sand-300">
              If something in the app is wrong, such as a name, a year, a badge
              or a balance, tell the admins here. Only you and the admins see it.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="discrepancy-area" className="text-sand-200">
              What is it about?
            </Label>
            <Select
              value={chosenArea}
              onValueChange={(v) => setArea(v as DiscrepancyArea)}
            >
              <SelectTrigger id="discrepancy-area" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DISCREPANCY_AREAS.map((a) => (
                  <SelectItem key={a.value} value={a.value}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="discrepancy-body" className="text-sand-200">
              What looks wrong, and what should it be?
            </Label>
            <Textarea
              id="discrepancy-body"
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (error) setError(null);
              }}
              rows={5}
              maxLength={BODY_MAX}
              placeholder="My card shows 5 NODE years, but I also camped in 2019."
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "discrepancy-error" : undefined}
            />
            {error && (
              <p id="discrepancy-error" role="alert" className="text-sm text-red-300">
                {error}
              </p>
            )}
            {pagePath && (
              <p className="text-xs text-sand-400">
                We&apos;ll include the page you&apos;re on: {pagePath}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className="text-sand-300 hover:text-sand-100"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="rounded-full bg-pink-600 text-white hover:bg-pink-700"
            >
              {pending ? "Sending…" : "Send report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
