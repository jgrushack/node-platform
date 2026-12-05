"use client";

import { useState, useTransition, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Link2,
  Search,
  VideoOff,
  CheckCircle,
  XCircle,
  Clock,
  Loader2,
  Send,
  ArrowLeft,
  Video,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Hourglass,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type {
  ApplicationWithVotes,
  ApplicationComment,
  VoteValue,
} from "@/lib/types/application";
import {
  castVote,
  adminOverrideStatus,
  deleteApplication,
  getVideoSignedUrl,
  getApplicationComments,
  addApplicationComment,
} from "@/lib/actions/applications";

const statusStyles: Record<ApplicationWithVotes["status"], string> = {
  pending: "bg-amber/20 text-amber",
  approved: "bg-green-500/20 text-green-400",
  rejected: "bg-red-500/20 text-red-400",
  waitlist: "bg-blue-400/20 text-blue-300",
};

const voteStyles: Record<VoteValue, { bg: string; text: string }> = {
  yes: { bg: "bg-green-500/20", text: "text-green-400" },
  no: { bg: "bg-red-500/20", text: "text-red-400" },
  waitlist: { bg: "bg-blue-400/20", text: "text-blue-300" },
};

const statusLabels: Record<ApplicationWithVotes["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  waitlist: "Waitlisted",
};

const voteLabels: Record<VoteValue, string> = {
  yes: "Yes",
  no: "No",
  waitlist: "Waitlist",
};

// Mirrors AUTO_APPROVE_THRESHOLD in src/lib/actions/applications.ts.
const YES_VOTES_TO_APPROVE = 4;

const statusFilters = [
  "all",
  "pending",
  "approved",
  "rejected",
  "waitlist",
] as const;

export function ApplicationReview({
  applications: allApplications,
  userRole,
  currentSeason,
}: {
  applications: ApplicationWithVotes[];
  userRole: string;
  /** Applications for earlier camp years live in the archive. */
  currentSeason: number;
}) {
  const [view, setView] = useState<"current" | "archive">("current");
  const currentCount = allApplications.filter(
    (a) => a.season >= currentSeason
  ).length;
  const archiveCount = allApplications.length - currentCount;
  const applications = allApplications.filter((a) =>
    view === "current" ? a.season >= currentSeason : a.season < currentSeason
  );
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  // The open application lives in the URL (?app=<id>) so it can be shared
  // in the committee chat and survives a refresh.
  const selectedId = searchParams.get("app");
  const selected = selectedId
    ? allApplications.find((a) => a.id === selectedId) ?? null
    : null;

  const needle = query.trim().toLowerCase();
  const filtered = applications.filter((a) => {
    if (filter !== "all" && a.status !== filter) return false;
    if (!needle) return true;
    return [a.first_name, a.last_name, a.playa_name, a.email, a.referred_by]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });

  const hrefFor = (id: string) => `${pathname}?app=${id}`;

  if (selected) {
    // Step through whatever list the reviewer was looking at; fall back to
    // everything if the open application isn't in the current filter.
    const queue = filtered.some((a) => a.id === selected.id)
      ? filtered
      : allApplications.filter(
          (a) =>
            (a.season >= currentSeason) === (selected.season >= currentSeason)
        );
    const index = queue.findIndex((a) => a.id === selected.id);
    const prevApp = index > 0 ? queue[index - 1] : null;
    const nextApp = index < queue.length - 1 ? queue[index + 1] : null;

    return (
      <ApplicationDetail
        key={selected.id}
        application={selected}
        userRole={userRole}
        position={`${index + 1} of ${queue.length}`}
        prevHref={prevApp ? hrefFor(prevApp.id) : null}
        nextHref={nextApp ? hrefFor(nextApp.id) : null}
        onBack={() => router.push(pathname)}
        onStatusChange={() => {
          router.push(pathname);
          router.refresh();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {selectedId && (
        <p role="alert" className="rounded-lg border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
          That application link doesn&apos;t match anything here. It may have
          been deleted.
        </p>
      )}

      {/* This season vs. everything from before the last burn */}
      <div
        role="group"
        aria-label="Season"
        className="inline-flex rounded-full border border-pink-500/20 p-0.5"
      >
        {(
          [
            ["current", `NODE ${currentSeason}`, currentCount],
            ["archive", "Archive", archiveCount],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            onClick={() => {
              setView(key);
              setFilter("all");
            }}
            aria-pressed={view === key}
            className={`min-h-9 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              view === key
                ? "bg-pink-600 text-white"
                : "text-sand-300 hover:text-sand-100"
            }`}
          >
            {label}
            <span className="ml-1.5 tabular-nums opacity-80">{count}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Filter tabs */}
        <div className="flex flex-wrap gap-2">
          {statusFilters.map((s) => {
            const count =
              s === "all"
                ? applications.length
                : applications.filter((a) => a.status === s).length;
            return (
              <button
                key={s}
                onClick={() => setFilter(s)}
                aria-pressed={filter === s}
                className={`min-h-9 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === s
                    ? "bg-pink-500/20 text-pink-300"
                    : "text-sand-300 hover:text-sand-100 hover:bg-pink-500/5"
                }`}
              >
                {s === "all" ? "All" : statusLabels[s]}
                <span className="ml-1.5 tabular-nums text-sand-400">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sand-400"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, email or referrer"
            aria-label="Search applications"
            className="pl-9"
          />
        </div>
      </div>

      {/* Table */}
      <div className="glass-card overflow-x-auto rounded-2xl">
        <Table className="min-w-[700px]">
          <TableHeader>
            <TableRow className="border-pink-500/10 hover:bg-transparent">
              <TableHead className="text-sand-400">Name</TableHead>
              <TableHead className="text-sand-400 hidden sm:table-cell">
                Email
              </TableHead>
              <TableHead className="text-sand-400 hidden md:table-cell">
                Referred By
              </TableHead>
              <TableHead className="text-sand-400">Date</TableHead>
              <TableHead className="text-sand-400">Votes</TableHead>
              <TableHead className="text-sand-400">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-12 text-center text-sand-300"
                >
                  {applications.length === 0
                    ? view === "archive"
                      ? "Nothing archived yet. Each season's applications move here after the burn."
                      : `No applications for NODE ${currentSeason} yet. Last season's are in the archive.`
                    : needle
                      ? `Nothing matches "${query.trim()}". Try a different name or clear the search.`
                      : `No ${statusLabels[filter as ApplicationWithVotes["status"]].toLowerCase()} applications right now.`}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((app) => (
                <TableRow
                  key={app.id}
                  className="border-pink-500/10 hover:bg-pink-500/5 cursor-pointer"
                  onClick={() => router.push(hrefFor(app.id))}
                >
                  <TableCell className="font-medium text-sand-100">
                    {/* The link is the keyboard and screen-reader path; the
                        row click is a mouse convenience on top of it. */}
                    <Link
                      href={hrefFor(app.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-400"
                    >
                      {app.first_name} {app.last_name}
                    </Link>
                    {app.playa_name && (
                      <span className="ml-1 text-pink-300 text-xs">
                        &quot;{app.playa_name}&quot;
                      </span>
                    )}
                    {!app.video_url && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber/15 px-2 py-0.5 text-xs font-medium text-amber">
                        <VideoOff className="h-3 w-3" aria-hidden="true" />
                        No video
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-sand-300 hidden sm:table-cell">
                    {app.email}
                  </TableCell>
                  <TableCell className="text-sand-300 hidden md:table-cell">
                    {app.referred_by || "—"}
                  </TableCell>
                  <TableCell className="text-sand-300 tabular-nums">
                    {new Date(app.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <VoteTally summary={app.vote_summary} />
                  </TableCell>
                  <TableCell>
                    <Badge className={statusStyles[app.status]}>
                      {statusLabels[app.status]}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// One tally for the list and the detail view: icon plus number, with the
// meaning spelled out for screen readers and on hover.
function VoteTally({
  summary,
  showTotal = false,
}: {
  summary: ApplicationWithVotes["vote_summary"];
  showTotal?: boolean;
}) {
  const total = summary.yes + summary.no + summary.waitlist;
  const parts = [
    { key: "yes", count: summary.yes, Icon: ThumbsUp, color: "text-green-400" },
    { key: "no", count: summary.no, Icon: ThumbsDown, color: "text-red-400" },
    { key: "waitlist", count: summary.waitlist, Icon: Hourglass, color: "text-blue-300" },
  ] as const;
  return (
    <div className="flex items-center gap-3 text-xs tabular-nums">
      {parts.map(({ key, count, Icon, color }) => (
        <span
          key={key}
          title={`${count} ${key}`}
          className={`inline-flex items-center gap-1 font-medium ${count === 0 ? "text-sand-500" : color}`}
        >
          <Icon className="h-3 w-3" aria-hidden="true" />
          {count}
          <span className="sr-only"> {key}</span>
        </span>
      ))}
      {showTotal && <span className="ml-auto text-sand-400">{total} total</span>}
    </div>
  );
}

type PendingAction =
  | { kind: "status"; status: "approved" | "rejected" | "waitlist" }
  | { kind: "final-yes" }
  | { kind: "delete" };

function ApplicationDetail({
  application,
  userRole,
  position,
  prevHref,
  nextHref,
  onBack,
  onStatusChange,
}: {
  application: ApplicationWithVotes;
  userRole: string;
  position: string;
  prevHref: string | null;
  nextHref: string | null;
  onBack: () => void;
  onStatusChange: () => void;
}) {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const fullName = `${application.first_name} ${application.last_name}`;
  const [comments, setComments] = useState<ApplicationComment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [isVoting, startVotingTransition] = useTransition();
  const [isOverriding, startOverrideTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const [isCommenting, startCommentTransition] = useTransition();
  const [currentVote, setCurrentVote] = useState<VoteValue | null>(
    application.current_user_vote
  );

  const isAdmin = ["admin", "super_admin"].includes(userRole);

  const refreshVideoUrl = useCallback(async () => {
    if (!application.video_url) return;
    setVideoLoading(true);
    const r = await getVideoSignedUrl(application.video_url);
    if ("url" in r) setVideoUrl(r.url);
    else toast.error("Failed to load video");
    setVideoLoading(false);
  }, [application.video_url]);

  useEffect(() => {
    getApplicationComments(application.id).then((r) => {
      if (!("error" in r)) setComments(r);
    });
    setTimeout(() => refreshVideoUrl(), 0);
    const interval = application.video_url
      ? setInterval(refreshVideoUrl, 50 * 60 * 1000)
      : undefined;
    return () => clearInterval(interval);
  }, [application.id, application.video_url, refreshVideoUrl]);

  // Yes votes from everyone else. If this reviewer hasn't voted yes yet,
  // their yes may be the one that approves.
  const otherYesVotes =
    application.vote_summary.yes -
    (application.current_user_vote === "yes" ? 1 : 0);
  const yesVotes = otherYesVotes + (currentVote === "yes" ? 1 : 0);
  const yesWouldApprove =
    currentVote !== "yes" && otherYesVotes + 1 >= YES_VOTES_TO_APPROVE;

  function requestVote(vote: VoteValue) {
    if (vote === "yes" && yesWouldApprove) {
      setPendingAction({ kind: "final-yes" });
      return;
    }
    handleVote(vote);
  }

  function copyLink() {
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => toast.success("Link copied. Paste it in the committee chat."))
      .catch(() => toast.error("Couldn't copy. Copy the address from your browser instead."));
  }

  function confirmPendingAction() {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;
    if (action.kind === "final-yes") handleVote("yes");
    if (action.kind === "status") handleAdminOverride(action.status);
    if (action.kind === "delete") handleDelete();
  }

  function handleVote(vote: VoteValue) {
    startVotingTransition(async () => {
      const result = await castVote(application.id, vote);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      setCurrentVote(vote);
      if (result.autoApproved) {
        toast.success(
          `${fullName} is approved. Their account is created and the welcome email is on its way.`
        );
        onStatusChange();
      } else {
        toast.success(`Your vote: ${voteLabels[vote]}`);
      }
    });
  }

  function handleAdminOverride(status: "approved" | "rejected" | "waitlist") {
    startOverrideTransition(async () => {
      const result = await adminOverrideStatus(application.id, status);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success(
        status === "approved"
          ? `${fullName} is approved. Their account is created and the welcome email is on its way.`
          : status === "waitlist"
            ? `${fullName} moved to the waitlist.`
            : `${fullName} marked rejected.`
      );
      onStatusChange();
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const result = await deleteApplication(application.id);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      toast.success("Application deleted.");
      onStatusChange();
    });
  }

  function handleAddComment() {
    if (!newComment.trim()) return;
    startCommentTransition(async () => {
      const result = await addApplicationComment(
        application.id,
        newComment.trim()
      );
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      setNewComment("");
      const updated = await getApplicationComments(application.id);
      if (!("error" in updated)) setComments(updated);
    });
  }

  return (
    <div className="space-y-6">
      {/* Back button + header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex items-center gap-1 self-start">
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="text-sand-300 hover:text-sand-100"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            All applications
          </Button>
          <StepLink href={prevHref} label="Previous application">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </StepLink>
          <span className="text-xs tabular-nums text-sand-400">{position}</span>
          <StepLink href={nextHref} label="Next application">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </StepLink>
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-bold text-sand-100 sm:text-2xl">
            {application.first_name} {application.last_name}
            {application.playa_name && (
              <span className="ml-2 text-pink-400 text-base font-normal sm:text-lg">
                &quot;{application.playa_name}&quot;
              </span>
            )}
          </h2>
          <p className="text-xs text-sand-400 sm:text-sm">
            {application.email}
            {application.phone && ` · ${application.phone}`} — Applied{" "}
            {new Date(application.created_at).toLocaleDateString()}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            variant="ghost"
            size="sm"
            onClick={copyLink}
            className="text-sand-300 hover:text-sand-100"
          >
            <Link2 className="mr-2 h-4 w-4" />
            Copy link
          </Button>
          <Badge className={`${statusStyles[application.status]} text-sm`}>
            {statusLabels[application.status]}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Application details — left 2 cols */}
        <div className="lg:col-span-2 space-y-6">
          {/* Info card */}
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <Field label="Years Attended" value={application.years_attended} />
            <Field label="Previous Camps" value={application.previous_camps} />
            <Field
              label="Favorite Principle"
              value={application.favorite_principle}
            />
            <Field
              label="Why This Principle"
              value={application.principle_reason}
            />
            <Field label="Skills" value={application.skills} />
            <Field label="Referred By" value={application.referred_by} />
          </div>

          {/* Video */}
          {application.video_url && (
            <div className="glass-card rounded-2xl p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium text-pink-400 flex items-center gap-2">
                  <Video className="h-4 w-4" />
                  Video Submission
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={refreshVideoUrl}
                  disabled={videoLoading}
                  className="text-sand-400 hover:text-sand-200"
                  aria-label="Refresh video URL"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${videoLoading ? "animate-spin" : ""}`}
                  />
                </Button>
              </div>
              {videoUrl ? (
                <video
                  src={videoUrl}
                  controls
                  className="w-full rounded-lg border border-blue-900/50"
                  onError={refreshVideoUrl}
                />
              ) : (
                <p className="text-sm text-sand-500">
                  {videoLoading ? "Loading video…" : "Failed to load video."}
                </p>
              )}
            </div>
          )}

          {!application.video_url && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber/30 bg-amber/10 p-4 text-sm text-amber">
              <VideoOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                No video on file. The upload may have failed or been
                abandoned; consider emailing {application.first_name} before
                voting.
              </p>
            </div>
          )}

          {/* Voting panel */}
          {application.status === "pending" && (
            <div className="glass-card rounded-2xl p-4 sm:p-6">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-medium text-sand-300">Your Vote</h3>
                <p className="text-sm font-medium tabular-nums text-sand-200">
                  {Math.min(yesVotes, YES_VOTES_TO_APPROVE)} of {YES_VOTES_TO_APPROVE} yes votes to approve
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
                <Button
                  onClick={() => requestVote("yes")}
                  disabled={isVoting}
                  className={`flex-1 ${
                    currentVote === "yes"
                      ? "bg-green-600 text-white ring-2 ring-green-400"
                      : "bg-green-600/20 text-green-400 hover:bg-green-600/40"
                  }`}
                >
                  {isVoting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ThumbsUp className="mr-2 h-4 w-4" />
                  )}
                  Yes
                  {currentVote === "yes" && " (your vote)"}
                </Button>
                <Button
                  onClick={() => requestVote("waitlist")}
                  disabled={isVoting}
                  className={`flex-1 ${
                    currentVote === "waitlist"
                      ? "bg-blue-600 text-white ring-2 ring-blue-400"
                      : "bg-blue-600/20 text-blue-300 hover:bg-blue-600/40"
                  }`}
                >
                  <Hourglass className="mr-2 h-4 w-4" />
                  Waitlist
                  {currentVote === "waitlist" && " (your vote)"}
                </Button>
                <Button
                  onClick={() => requestVote("no")}
                  disabled={isVoting}
                  className={`flex-1 ${
                    currentVote === "no"
                      ? "bg-red-600 text-white ring-2 ring-red-400"
                      : "bg-red-600/20 text-red-400 hover:bg-red-600/40"
                  }`}
                >
                  <ThumbsDown className="mr-2 h-4 w-4" />
                  No
                  {currentVote === "no" && " (your vote)"}
                </Button>
              </div>
              <p className="text-xs text-sand-400 mt-2">
                {yesWouldApprove
                  ? `Your yes would be the deciding vote: it approves ${application.first_name}, creates their account and emails them. We'll ask you to confirm.`
                  : `The ${ordinal(YES_VOTES_TO_APPROVE)} yes approves the application, creates the account and sends the welcome email.`}
              </p>
            </div>
          )}

          {/* Admin override panel */}
          {isAdmin && (
            <div className="glass-card rounded-2xl p-4 sm:p-6 border border-amber/20">
              <div className="flex items-center gap-2 mb-3">
                <ShieldAlert className="h-4 w-4 text-amber" />
                <h3 className="text-sm font-medium text-amber">
                  Admin Override
                </h3>
              </div>
              <p className="text-xs text-sand-400 mb-3">
                Skip the vote and set the outcome directly. Approve creates an
                account and emails the applicant; you&apos;ll confirm first.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
                <Button
                  onClick={() => setPendingAction({ kind: "status", status: "approved" })}
                  disabled={isOverriding || application.status === "approved"}
                  className="flex-1 bg-green-600 text-white hover:bg-green-700"
                >
                  {isOverriding ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle className="mr-2 h-4 w-4" />
                  )}
                  Approve
                </Button>
                <Button
                  onClick={() => setPendingAction({ kind: "status", status: "waitlist" })}
                  disabled={isOverriding || application.status === "waitlist"}
                  variant="outline"
                  className="flex-1 border-blue-400/30 text-blue-300 hover:bg-blue-400/10"
                >
                  <Clock className="mr-2 h-4 w-4" />
                  Waitlist
                </Button>
                <Button
                  onClick={() => setPendingAction({ kind: "status", status: "rejected" })}
                  disabled={isOverriding || application.status === "rejected"}
                  variant="outline"
                  className="flex-1 border-red-500/30 text-red-400 hover:bg-red-500/10"
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  Reject
                </Button>
              </div>
            </div>
          )}

          {/* Deleting is a different kind of act from deciding, so it sits
              apart from the outcome buttons. */}
          {isAdmin && (
            <div className="flex justify-end">
              <Button
                onClick={() => setPendingAction({ kind: "delete" })}
                disabled={isDeleting}
                variant="ghost"
                size="sm"
                className="text-red-300 hover:bg-red-500/10 hover:text-red-200"
              >
                {isDeleting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                Delete this application
              </Button>
            </div>
          )}
        </div>

        {/* Right column — Votes + Comments */}
        <div className="space-y-4">
          {/* Transparent votes panel */}
          <div className="glass-card rounded-2xl p-6">
            <h3 className="text-sm font-medium text-sand-300 mb-4">
              Votes
              <span className="ml-2 text-sand-500">
                ({application.votes.length})
              </span>
            </h3>

            {application.votes.length === 0 ? (
              <p className="text-sm text-sand-500 text-center py-4">
                No votes yet.
              </p>
            ) : (
              <div className="space-y-3">
                {application.votes.map((v) => (
                  <div key={v.id} className="flex items-center gap-3">
                    <Avatar className="h-7 w-7 border border-pink-500/20">
                      {v.voter.avatar_url ? (
                        <AvatarImage src={v.voter.avatar_url} />
                      ) : null}
                      <AvatarFallback className="bg-pink-500/20 text-[11px] text-pink-400">
                        {getVoterInitials(v.voter)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="flex-1 text-xs text-sand-200 truncate">
                      {getVoterName(v.voter)}
                    </span>
                    <Badge
                      className={`${voteStyles[v.vote].bg} ${voteStyles[v.vote].text} text-xs`}
                    >
                      {voteLabels[v.vote]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            {/* Vote summary bar */}
            {application.votes.length > 0 && (
              <div className="mt-4 pt-3 border-t border-pink-500/10">
                <VoteTally summary={application.vote_summary} showTotal />
              </div>
            )}
          </div>

          {/* Comments */}
          <div
            className="glass-card rounded-2xl p-6 flex flex-col"
            style={{ minHeight: "350px" }}
          >
            <h3 className="text-sm font-medium text-sand-300 mb-4">
              Committee Discussion
              {comments.length > 0 && (
                <span className="ml-2 text-sand-500">({comments.length})</span>
              )}
            </h3>

            <div className="flex-1 space-y-4 overflow-y-auto mb-4">
              {comments.length === 0 ? (
                <p className="text-sm text-sand-500 text-center py-8">
                  No comments yet. Be the first to weigh in.
                </p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Avatar className="h-6 w-6 border border-pink-500/20">
                        <AvatarFallback className="bg-pink-500/20 text-[11px] text-pink-400">
                          {getInitials(c.author)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs font-medium text-sand-200">
                        {getAuthorName(c.author)}
                      </span>
                      <span className="text-[11px] text-sand-500">
                        {formatRelativeTime(c.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-sand-300 pl-8">{c.body}</p>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 border-t border-pink-500/10 pt-4">
              <Textarea
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add your review comment…"
                aria-label="Add a comment for the committee"
                className="min-h-[80px] text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    handleAddComment();
                  }
                }}
              />
              <Button
                onClick={handleAddComment}
                disabled={isCommenting || !newComment.trim()}
                size="sm"
                className="w-full bg-pink-600 text-white hover:bg-pink-700"
              >
                {isCommenting ? (
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                ) : (
                  <Send className="mr-2 h-3 w-3" />
                )}
                Comment
              </Button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmActionDialog
        action={pendingAction}
        name={fullName}
        firstName={application.first_name}
        email={application.email}
        onCancel={() => setPendingAction(null)}
        onConfirm={confirmPendingAction}
      />
    </div>
  );
}

function StepLink({
  href,
  label,
  children,
}: {
  href: string | null;
  label: string;
  children: React.ReactNode;
}) {
  const className =
    "inline-flex h-9 w-9 items-center justify-center rounded-md text-sand-300 transition-colors";
  if (!href) {
    return (
      <span aria-hidden="true" className={`${className} opacity-30`}>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-label={label}
      className={`${className} hover:bg-pink-500/10 hover:text-sand-100`}
    >
      {children}
    </Link>
  );
}

function ordinal(n: number): string {
  const suffix = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${suffix[(v - 20) % 10] ?? suffix[v] ?? suffix[0]}`;
}

// Every action here either emails a real person or can't be undone, so each
// one names who it affects and what will happen before it runs.
function ConfirmActionDialog({
  action,
  name,
  firstName,
  email,
  onCancel,
  onConfirm,
}: {
  action: PendingAction | null;
  name: string;
  firstName: string;
  email: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const copy = !action
    ? null
    : action.kind === "delete"
      ? {
          title: `Delete ${name}'s application?`,
          body: `This removes the application, its votes and its comments for good. ${firstName} isn't notified.`,
          confirm: "Delete application",
          destructive: true,
        }
      : action.kind === "final-yes"
        ? {
            title: `Approve ${name} with your vote?`,
            body: `Yours is the deciding yes. An account is created for ${email} and the "You're In" email goes out right away. The email can't be unsent.`,
            confirm: `Vote yes and approve`,
            destructive: false,
          }
        : action.status === "approved"
          ? {
              title: `Approve ${name}?`,
              body: `An account is created for ${email} and the "You're In" email goes out right away. The email can't be unsent.`,
              confirm: `Approve ${firstName}`,
              destructive: false,
            }
          : action.status === "waitlist"
            ? {
                title: `Move ${name} to the waitlist?`,
                body: `This overrides the committee vote. ${firstName} isn't emailed, so let them know yourself.`,
                confirm: "Move to waitlist",
                destructive: false,
              }
            : {
                title: `Reject ${name}?`,
                body: `This overrides the committee vote. ${firstName} isn't emailed, so let them know yourself.`,
                confirm: `Reject ${firstName}`,
                destructive: true,
              };

  return (
    <Dialog open={!!action} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        {copy && (
          <>
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>{copy.body}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
              <Button
                onClick={onConfirm}
                className={
                  copy.destructive
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-green-700 text-white hover:bg-green-800"
                }
              >
                {copy.confirm}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;
  return (
    <div>
      <p className="text-xs font-semibold text-pink-300 uppercase tracking-wide">
        {label}
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-sand-200">{value}</p>
    </div>
  );
}

function getVoterInitials(voter: {
  first_name: string | null;
  last_name: string | null;
  email: string;
}): string {
  if (voter.first_name && voter.last_name) {
    return `${voter.first_name[0]}${voter.last_name[0]}`.toUpperCase();
  }
  return voter.email.slice(0, 2).toUpperCase();
}

function getVoterName(voter: {
  first_name: string | null;
  last_name: string | null;
  playa_name: string | null;
  email: string;
}): string {
  if (voter.playa_name) return voter.playa_name;
  if (voter.first_name)
    return `${voter.first_name} ${voter.last_name || ""}`.trim();
  return voter.email;
}

function getInitials(author: ApplicationComment["author"]): string {
  if (author.first_name && author.last_name) {
    return `${author.first_name[0]}${author.last_name[0]}`.toUpperCase();
  }
  return author.email.slice(0, 2).toUpperCase();
}

function getAuthorName(author: ApplicationComment["author"]): string {
  if (author.playa_name) return author.playa_name;
  if (author.first_name)
    return `${author.first_name} ${author.last_name || ""}`.trim();
  return author.email;
}

function formatRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
