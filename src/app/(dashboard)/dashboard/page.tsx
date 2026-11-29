"use client";

import { pressableProps } from "@/lib/a11y";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Flame,
  Shield,
  CalendarDays,
  CreditCard,
  Users,
  FileText,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  Instagram,
  Megaphone,
  ExternalLink,
  Clock,
  CalendarPlus,
  Video,
  Briefcase,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { bmCalendarEvents } from "@/lib/data/bm-calendar";
import { OnboardingChecklist } from "@/components/onboarding/onboarding-checklist";
import { StorageSurveyModal } from "@/components/dashboard/storage-survey-modal";
import { NodesGettingBanner } from "@/components/dashboard/nodes-getting-banner";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Lock,
  Loader2 as Spinner,
  Ticket,
  Package,
  Bus,
  Wallet,
  UserCircle,
  CalendarCheck,
} from "lucide-react";
import { ArrivalDatesModal } from "@/components/dashboard/arrival-dates-modal";
import {
  RoadTo2026,
  isChecklistComplete,
  type ChecklistRow,
  type ChecklistState,
} from "@/components/dashboard/road-to-2026";
import { Celebration } from "@/components/dashboard/celebration";
import { HypeCard } from "@/components/dashboard/hype-card";
import { SurveyCard } from "@/components/dashboard/survey-card";
import { PhotoUploadCard } from "@/components/dashboard/photo-upload-card";
import { getHypeData, markReady, type HypeData } from "@/lib/actions/hype";
import {
  getStorageSurvey,
  type GetStorageSurveyResult,
} from "@/lib/actions/storage-survey";
import { getMyJobProgress, getMyNextShift } from "@/lib/actions/jobs";
import type { MyNextShift } from "@/lib/types/job";
import type { MyJobProgress } from "@/lib/types/job";
import type { CarPassStatus } from "@/lib/actions/registrations";
import { getMySapPass } from "@/lib/actions/registrations";
import { useRouter } from "next/navigation";

interface UserData {
  firstName: string;
  role: string;
  isCommitteeMember: boolean;
}

interface AppCounts {
  newCount: number;
  needsResponse: number;
}

type CampStatusLabel = "Unknown" | "Undecided" | "Approved" | "Attending" | "Not Attending";
type PaymentState = "unpaid" | "partial" | "paid" | null;

interface CampStatus {
  label: CampStatusLabel;
  payment: PaymentState;
}

function getStatusColor(status: CampStatus): string {
  if (status.label === "Attending") {
    if (status.payment === "paid") return "text-green-400";
    if (status.payment === "partial") return "text-yellow-400";
    return "text-red-400";
  }
  if (status.label === "Not Attending") return "text-sand-500";
  return "text-sand-400";
}

function getStatusIconColor(status: CampStatus): string {
  if (status.label === "Attending") {
    if (status.payment === "paid") return "text-green-400";
    if (status.payment === "partial") return "text-yellow-400";
    return "text-red-400";
  }
  if (status.label === "Approved") return "text-amber";
  if (status.label === "Not Attending") return "text-sand-500";
  return "text-sand-500";
}

function getStatusDisplay(status: CampStatus): string {
  if (status.label === "Not Attending") return "Not Attending";
  if (status.label !== "Attending") return status.label;
  return "Attending";
}

function getStatusSubtext(status: CampStatus): string | null {
  if (status.label !== "Attending") return null;
  if (status.payment === "paid") return "Paid";
  if (status.payment === "partial") return "Partial Payment";
  return "Unpaid";
}

const BUDGET_EMBED_URL =
  "https://docs.google.com/spreadsheets/d/1r-21HgEud7MnJqEanASO2JaC7AEJyav19bbEEJ97Abo/htmlview?widget=true";

const FILTERED_BM_KEYWORDS = ["office hours", "campfire talk"];

// ── Post-burn mode ─────────────────────────────────────────────────
// Once NODE 2026 is over the dashboard stops nagging about the 2026
// checklist and pivots to 2027: survey, photos, countdown. Dues still owed
// keep their nudge.
const CAMP_2026_END = "2026-09-07";
// Burning Man 2027: the Man burns Sat Sep 4, 2027 (gate opens Aug 29).
const MAN_BURN_2027 = "2027-09-04";
const PLAYA_TZ = "America/Los_Angeles";

function playaToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PLAYA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
function daysUntil(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [ty, tm, td] = playaToday().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
}
const POST_BURN = playaToday() > CAMP_2026_END;

function formatEventDate(dateStr: string, tz: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: tz,
  });
}

function getUpcomingBmEvents(tz: string) {
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  return bmCalendarEvents
    .filter((e) => {
      const endDate = e.end || e.start;
      if (endDate < todayStr) return false;
      const lower = e.title.toLowerCase();
      return !FILTERED_BM_KEYWORDS.some((kw) => lower.includes(kw));
    })
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 10)
    .map((e) => {
      const dateLabel = e.end
        ? `${formatEventDate(e.start, tz)} – ${formatEventDate(e.end, tz)}`
        : formatEventDate(e.start, tz);
      return { date: dateLabel, label: e.title };
    });
}

const documents: { label: string; type: "action" | "view"; comingSoon: boolean }[] = [
  { label: "Camp Agreement / Liability", type: "action", comingSoon: true },
  { label: "Budget", type: "view", comingSoon: false },
];

// ── Road to 2026 helpers ───────────────────────────────────────────
function transportLabel(s: CarPassStatus | null): string {
  switch (s) {
    case "car_pass_parking":
      return "Car Pass + Parking";
    case "burner_express":
      return "Burner Express";
    case "ride_sorted":
      return "Getting a ride";
    case "ride_unsorted":
    case "need_ride": // legacy
      return "Need a ride (unsorted)";
    case "other":
      return "Other (plane / bike / etc.)";
    case "yes": // legacy
      return "Car Pass";
    default:
      return "Not set yet";
  }
}

function transportState(s: CarPassStatus | null): ChecklistState {
  if (!s || s === "no") return "todo";
  if (s === "ride_unsorted" || s === "need_ride") return "attention";
  return "done";
}

function storageRow(info: GetStorageSurveyResult | null): {
  state: ChecklistState;
  detail: string;
} {
  if (!info || "error" in info || !info.completed)
    return { state: "todo", detail: "Tell us what you're storing" };
  if (!info.hasInvoice) return { state: "done", detail: "Nothing in storage" };
  if (info.status === "processing")
    return { state: "attention", detail: "Bank payment pending" };
  const due = Math.max(0, info.amountCents - info.amountPaidCents);
  if (due <= 0) return { state: "done", detail: "Paid" };
  return {
    state: "attention",
    detail: `$${(due / 100).toLocaleString("en-US")} due`,
  };
}

function formatDateShort(d: string | null): string | null {
  if (!d) return null;
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export default function DashboardPage() {
  const [user, setUser] = useState<UserData | null>(null);
  const [appCounts, setAppCounts] = useState<AppCounts | null>(null);
  const [totalCampers, setTotalCampers] = useState<number | null>(null);
  const [campStatus, setCampStatus] = useState<CampStatus | null>(null);
  const [yearsAtNode, setYearsAtNode] = useState<number | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [hasTicket, setHasTicket] = useState<boolean | null>(null);
  const [carPassStatus, setCarPassStatus] = useState<CarPassStatus | null>(null);
  const [editingTicketStatus, setEditingTicketStatus] = useState(false);
  const [showTicketSaleModal, setShowTicketSaleModal] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);
  const [nextEvent, setNextEvent] = useState<{
    id: string;
    title: string;
    date: string;
    rawDate: string;
    startTime: string | null;
    endTime: string | null;
    eventType: string;
    description: string | null;
    joinLink: string | null;
  } | null>(null);
  const [showEventDialog, setShowEventDialog] = useState(false);
  const [showPwaPrompt, setShowPwaPrompt] = useState(false);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [showStorageSurvey, setShowStorageSurvey] = useState(false);
  const [showTicketPopup, setShowTicketPopup] = useState(false);
  const [savingTicket, setSavingTicket] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  // Road to 2026 checklist data + entry-point modals
  const [storageInfo, setStorageInfo] = useState<GetStorageSurveyResult | null>(null);
  const [arrivalDate, setArrivalDate] = useState<string | null>(null);
  const [departureDate, setDepartureDate] = useState<string | null>(null);
  const [renoArrivalDate, setRenoArrivalDate] = useState<string | null>(null);
  const [renoAnswered, setRenoAnswered] = useState(true);
  const [showRenoPrompt, setShowRenoPrompt] = useState(false);
  const [duesState, setDuesState] = useState<ChecklistState>("todo");
  const [duesProcessing, setDuesProcessing] = useState(false);
  const [showTicketTravelModal, setShowTicketTravelModal] = useState(false);
  const [ticketTravelStep, setTicketTravelStep] = useState<"ticket" | "carpass">("ticket");
  const [showStorageEdit, setShowStorageEdit] = useState(false);
  const [showArrivalModal, setShowArrivalModal] = useState(false);
  const [jobProgress, setJobProgress] = useState<MyJobProgress | null>(null);
  // Ready-mode: hype card + one-time celebration once the checklist is complete
  const [hype, setHype] = useState<HypeData | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [nextShift, setNextShift] = useState<MyNextShift | null>(null);
  const [sapPass, setSapPass] = useState<{ url: string; validFrom: string | null } | null>(null);
  const [readyChecked, setReadyChecked] = useState(false);
  const router = useRouter();

  const userTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    []
  );
  const upcomingBmEvents = useMemo(() => getUpcomingBmEvents(userTz), [userTz]);

  useEffect(() => {
    getMyJobProgress().then((res) => {
      if (!("error" in res)) setJobProgress(res);
    });
    getMySapPass().then((res) => {
      if ("url" in res) setSapPass({ url: res.url, validFrom: res.validFrom });
    });
  }, []);

  useEffect(() => {
    const supabase = createClient();

    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      if (!authUser) return;
      const name =
        authUser.user_metadata?.full_name ||
        authUser.email?.split("@")[0] ||
        "there";

      // Prompt password setup if user hasn't set one yet
      if (!authUser.user_metadata?.password_set) {
        setShowPasswordDialog(true);
      }

      // Show PWA install prompt on iOS if not already installed
      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const isStandalone = ("standalone" in window.navigator) && (window.navigator as unknown as { standalone: boolean }).standalone;
      const dismissed = localStorage.getItem("pwa-prompt-dismissed");
      if (isIos && !isStandalone && !dismissed) {
        setShowPwaPrompt(true);
      }

      supabase
        .from("profiles")
        .select("role, onboarding_completed_at, is_committee_member, storage_survey_completed_at")
        .eq("id", authUser.id)
        .single()
        .then(({ data: profile }) => {
          const realRole = profile?.role || "member";
          setOnboardingComplete(!!profile?.onboarding_completed_at);
          const storageDismissed =
            sessionStorage.getItem("storageSurveyDismissed") === "1";
          setShowStorageSurvey(
            !profile?.storage_survey_completed_at && !storageDismissed
          );
          getStorageSurvey().then((res) => setStorageInfo(res));
          // Support view-as mode for super_admins
          const viewAs = localStorage.getItem("viewAsRole");
          const role =
            viewAs && realRole === "super_admin" ? viewAs : realRole;
          setUser({ firstName: name.split(" ")[0], role, isCommitteeMember: !!profile?.is_committee_member });

          // Fetch 2026 camp status
          supabase
            .from("camp_years")
            .select("id")
            .eq("year", 2026)
            .single()
            .then(({ data: campYear }) => {
              if (!campYear) {
                setCampStatus({ label: "Unknown", payment: null });
                return;
              }

              // Check registration
              supabase
                .from("registrations")
                .select("status, has_ticket, has_car_pass, arrival_date, departure_date, reno_arrival_date, reno_arrival_answered")
                .eq("profile_id", authUser.id)
                .eq("camp_year_id", campYear.id)
                .maybeSingle()
                .then(({ data: reg }) => {
                  if (reg) {
                    setArrivalDate(reg.arrival_date ?? null);
                    setDepartureDate(reg.departure_date ?? null);
                    setRenoArrivalDate(reg.reno_arrival_date ?? null);
                    setRenoAnswered(!!reg.reno_arrival_answered);
                    // Dates set before the Reno step existed → re-prompt once per session.
                    if (
                      reg.status === "confirmed" &&
                      reg.arrival_date &&
                      !reg.reno_arrival_answered &&
                      sessionStorage.getItem("renoPromptDismissed") !== "1"
                    ) {
                      setShowRenoPrompt(true);
                    }
                  }
                  if (reg && reg.status === "confirmed") {
                    setHasTicket(!!reg.has_ticket);
                    setCarPassStatus((reg.has_car_pass as CarPassStatus) || "no");
                    if (!reg.has_ticket && typeof window !== "undefined") {
                      const dismissed = window.localStorage.getItem(
                        "node:ticketModalDismissed:v2"
                      );
                      if (!dismissed) setShowTicketSaleModal(true);
                    }
                    // Registration confirmed — check invoices for payment state
                    supabase
                      .from("invoices")
                      .select("amount_cents, amount_paid_cents, status, kind")
                      .eq("profile_id", authUser.id)
                      .eq("camp_year_id", campYear.id)
                      .then(({ data: invoices }) => {
                        if (!invoices || invoices.length === 0) {
                          setCampStatus({ label: "Attending", payment: null });
                          setBalance(0);
                          return;
                        }
                        // Exclude cancelled/refunded — matches the Payments page.
                        const active = invoices.filter(
                          (i) => i.status !== "cancelled" && i.status !== "refunded"
                        );
                        const totalOwed = active.reduce((s, i) => s + i.amount_cents, 0);
                        const totalPaid = active.reduce((s, i) => s + i.amount_paid_cents, 0);
                        setBalance(Math.max(0, totalOwed - totalPaid));
                        let payment: PaymentState = "unpaid";
                        if (totalPaid >= totalOwed) payment = "paid";
                        else if (totalPaid > 0) payment = "partial";
                        setCampStatus({ label: "Attending", payment });

                        // Dues row of the Road to 2026 checklist.
                        const dues = active.filter((i) => i.kind === "dues_2026");
                        setDuesProcessing(
                          dues.some((i) => i.status === "processing")
                        );
                        if (dues.length === 0) {
                          setDuesState("todo");
                        } else {
                          const owed = dues.reduce((s, i) => s + i.amount_cents, 0);
                          const paid = dues.reduce((s, i) => s + i.amount_paid_cents, 0);
                          setDuesState(paid >= owed ? "done" : "attention");
                        }
                      });
                  } else if (reg && reg.status === "cancelled") {
                    setCampStatus({ label: "Not Attending", payment: null });
                  } else if (reg) {
                    // Registration exists but not confirmed (pending/waitlisted)
                    setCampStatus({ label: "Undecided", payment: null });
                  } else {
                    // No registration yet
                    setCampStatus({ label: "Undecided", payment: null });
                  }
                });
            });

          // Fetch application counts for committee members or admins
          if (profile?.is_committee_member || ["admin", "super_admin"].includes(role)) {
            supabase
              .from("applications")
              .select("status", { count: "exact", head: false })
              .then(({ data: apps }) => {
                if (apps) {
                  const newCount = apps.filter((a) => a.status === "pending").length;
                  const needsResponse = apps.filter(
                    (a) => a.status === "pending" || a.status === "waitlist"
                  ).length;
                  setAppCounts({ newCount, needsResponse });
                }
              });
          }

          // Fetch 2026 campers (confirmed registrations) for super_admin
          if (role === "super_admin") {
            supabase
              .from("camp_years")
              .select("id")
              .eq("year", 2026)
              .single()
              .then(({ data: cy }) => {
                if (!cy) { setTotalCampers(0); return; }
                supabase
                  .from("registrations")
                  .select("id", { count: "exact", head: true })
                  .eq("camp_year_id", cy.id)
                  .eq("status", "confirmed")
                  .then(({ count }) => {
                    setTotalCampers(count ?? 0);
                  });
              });
          }

          // Fetch years at NODE
          supabase
            .from("registrations")
            .select("camp_years(year)")
            .eq("profile_id", authUser.id)
            .eq("status", "confirmed")
            .then(({ data: regs }) => {
              if (regs) {
                setYearsAtNode(
                  regs
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    .map((r: any) => r.camp_years?.year)
                    .filter(Boolean).length
                );
              }
            });

          // Fetch next upcoming event
          supabase
            .from("node_events")
            .select("id, title, event_date, start_time, end_time, event_type, description, join_link")
            .gte("event_date", new Date().toISOString().split("T")[0])
            .order("event_date", { ascending: true })
            .limit(1)
            .maybeSingle()
            .then(({ data: evt }) => {
              if (evt) {
                const dateStr = new Date(evt.event_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
                const timeStr = evt.start_time
                  ? new Date(`${evt.event_date}T${evt.start_time}`).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      timeZoneName: "short",
                    })
                  : null;
                setNextEvent({
                  id: evt.id,
                  title: evt.title,
                  date: timeStr ? `${dateStr} · ${timeStr}` : dateStr,
                  rawDate: evt.event_date,
                  startTime: evt.start_time,
                  endTime: evt.end_time,
                  eventType: evt.event_type,
                  description: evt.description,
                  joinLink: evt.join_link,
                });
              }
            });
        });
    });
  }, []);

  const isCommittee =
    user && (user.isCommitteeMember || ["admin", "super_admin"].includes(user.role));
  const isSuperAdmin = user?.role === "super_admin";
  const canSeeBmEvents =
    user && ["lead", "admin", "super_admin"].includes(user.role);

  // Build attention items
  const attentionItems: { label: string; urgent: boolean }[] = [];
  if (appCounts && appCounts.newCount > 0) {
    attentionItems.push({
      label: `${appCounts.newCount} new application${appCounts.newCount > 1 ? "s" : ""} to review`,
      urgent: true,
    });
  }
  // An unpaid balance always counts, so this card can never say "all clear"
  // underneath a balance-owed nudge.
  if (balance !== null && balance > 0) {
    attentionItems.push({
      label: `$${(balance / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })} still owed for 2026`,
      urgent: true,
    });
  }
  // Documents attention items — will be enabled when docs are completable
  const actionDocs = documents.filter((d) => d.type === "action" && !d.comingSoon);
  if (actionDocs.length > 0) {
    attentionItems.push({
      label: `${actionDocs.length} document${actionDocs.length > 1 ? "s" : ""} still need to be completed`,
      urgent: false,
    });
  }

  async function handleSetPassword() {
    setPasswordError("");
    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords don't match.");
      return;
    }
    setSavingPassword(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
      data: { password_set: true },
    });
    setSavingPassword(false);
    if (error) {
      setPasswordError(error.message);
    } else {
      setShowPasswordDialog(false);
      setNewPassword("");
      setConfirmPassword("");
    }
  }

  async function handleSaveTicketStatus(ticket: boolean, carPass: CarPassStatus) {
    setSavingTicket(true);
    const { updateTicketAndCarPass } = await import("@/lib/actions/registrations");
    await updateTicketAndCarPass(ticket, carPass);
    setSavingTicket(false);
    setHasTicket(ticket);
    setCarPassStatus(carPass);
    setEditingTicketStatus(false);
  }

  function refreshDashboardData() {
    // Re-fetch camp status after onboarding changes
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      if (!authUser) return;
      supabase
        .from("camp_years")
        .select("id")
        .eq("year", 2026)
        .single()
        .then(({ data: campYear }) => {
          if (!campYear) return;
          supabase
            .from("registrations")
            .select("status")
            .eq("profile_id", authUser.id)
            .eq("camp_year_id", campYear.id)
            .maybeSingle()
            .then(({ data: reg }) => {
              if (reg?.status === "confirmed") {
                setCampStatus({ label: "Attending", payment: null });
              } else if (reg?.status === "cancelled") {
                setCampStatus({ label: "Not Attending", payment: null });
              } else {
                setCampStatus({ label: "Undecided", payment: null });
              }
            });
        });
    });
  }

  async function handlePayStorage() {
    const { createStoragePaymentCheckout } = await import(
      "@/lib/actions/payments"
    );
    const res = await createStoragePaymentCheckout();
    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    window.location.href = res.url;
  }

  function refreshBalance() {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      if (!authUser) return;
      supabase
        .from("camp_years")
        .select("id")
        .eq("year", 2026)
        .single()
        .then(({ data: campYear }) => {
          if (!campYear) return;
          supabase
            .from("invoices")
            .select("amount_cents, amount_paid_cents, status")
            .eq("profile_id", authUser.id)
            .eq("camp_year_id", campYear.id)
            .then(({ data: invoices }) => {
              if (!invoices) return;
              const active = invoices.filter(
                (i) => i.status !== "cancelled" && i.status !== "refunded"
              );
              const totalOwed = active.reduce((s, i) => s + i.amount_cents, 0);
              const totalPaid = active.reduce(
                (s, i) => s + i.amount_paid_cents,
                0
              );
              setBalance(Math.max(0, totalOwed - totalPaid));
            });
        });
    });
  }

  const statusDisplay = campStatus ? getStatusDisplay(campStatus) : "—";
  const statusSubtext = campStatus ? getStatusSubtext(campStatus) : null;
  const statusIconColor = campStatus
    ? getStatusIconColor(campStatus)
    : "text-sand-500";
  const statusValueColor = campStatus
    ? getStatusColor(campStatus)
    : "text-sand-400";

  const stats = [
    {
      label: "Years at Node",
      value: yearsAtNode !== null ? String(yearsAtNode) : "—",
      icon: Flame,
      color: "text-pink-400",
      valueColor: "text-sand-100",
      subtext: null as string | null,
    },
    POST_BURN
      ? {
          label: "NODE 2027",
          value: `${daysUntil(MAN_BURN_2027)} days`,
          icon: Flame,
          color: "text-amber",
          valueColor: "text-sand-100",
          subtext: "until the Man burns · Sep 4, 2027" as string | null,
        }
      : {
          label: "2026 Status",
          value: statusDisplay,
          icon: Shield,
          color: statusIconColor,
          valueColor: statusValueColor,
          subtext: statusSubtext,
        },
    {
      label: "Next Event",
      value: nextEvent?.title ?? "TBD",
      icon: CalendarDays,
      color: "text-coral",
      valueColor: "text-sand-100",
      subtext: nextEvent?.date ?? null,
      clickable: !!nextEvent,
      onClick: () => nextEvent && setShowEventDialog(true),
    },
    {
      // Scoped to this camp year; Payments shows the total across everything.
      label: "2026 Balance",
      value:
        balance !== null
          ? `$${(balance / 100).toLocaleString("en-US", {
            minimumFractionDigits: 2,
          })}`
          : "—",
      icon: CreditCard,
      color: "text-golden",
      valueColor: "text-sand-100",
      subtext: (balance !== null && balance > 0 ? "Pay or see details" : "See payments") as string | null,
      clickable: true,
      onClick: () => router.push("/dashboard/payments"),
    },
  ];

  // ── Road to 2026 checklist rows ──────────────────────────────────
  const storage = storageRow(storageInfo);
  const checklistRows: ChecklistRow[] = [
    {
      key: "ticket",
      label: "Burning Man Ticket",
      icon: Ticket,
      state: hasTicket ? "done" : "todo",
      detail: hasTicket ? "Got my ticket" : "Still need a ticket",
      onClick: () => {
        setTicketTravelStep("ticket");
        setShowTicketTravelModal(true);
      },
    },
    {
      key: "transport",
      label: "Transport",
      icon: Bus,
      state: transportState(carPassStatus),
      detail: transportLabel(carPassStatus),
      onClick: () => {
        setTicketTravelStep("carpass");
        setShowTicketTravelModal(true);
      },
    },
    {
      key: "storage",
      label: "Storage",
      icon: Package,
      state: storage.state,
      detail: storage.detail,
      onClick: () => setShowStorageEdit(true),
    },
    {
      key: "dues",
      label: "Dues",
      icon: Wallet,
      state: duesState,
      detail:
        duesState === "done"
          ? "Paid"
          : duesProcessing
            ? "Bank payment processing"
            : duesState === "attention"
              ? "Balance due"
              : "Not set up yet",
      onClick: () => router.push("/dashboard/payments"),
    },
    {
      key: "camper",
      label: "Camper Info",
      icon: UserCircle,
      state: onboardingComplete ? "done" : "todo",
      detail: onboardingComplete ? "Profile complete" : "Finish your profile",
      onClick: () => router.push("/dashboard/profile"),
    },
    {
      key: "arrival",
      label: "Arrival Dates",
      icon: CalendarCheck,
      state: arrivalDate && renoAnswered ? "done" : "todo",
      detail: arrivalDate
        ? renoAnswered
          ? `${renoArrivalDate ? `Reno ${formatDateShort(renoArrivalDate)} · ` : ""}Arriving ${formatDateShort(arrivalDate)}${departureDate ? ` – ${formatDateShort(departureDate)}` : ""}`
          : "Add your Reno landing day"
        : "Set your playa dates",
      onClick: () => setShowArrivalModal(true),
    },
    {
      key: "jobs",
      label: "Camp Jobs",
      icon: Briefcase,
      state: jobProgress?.onTrack ? "done" : "todo",
      detail: jobProgress
        ? jobProgress.pointsTarget > 0
          ? jobProgress.onTrack
            ? `${jobProgress.totalPoints} pts — target met`
            : `${jobProgress.totalPoints} / ${jobProgress.pointsTarget} pts signed up`
          : jobProgress.shiftCount > 0
            ? `${jobProgress.shiftCount} shift${jobProgress.shiftCount === 1 ? "" : "s"} signed up`
            : "Sign up for shifts"
        : "Sign up for shifts",
      onClick: () => router.push("/dashboard/jobs"),
    },
  ];

  const checklistComplete = isChecklistComplete(checklistRows);
  const dataLoaded =
    campStatus?.label === "Attending" &&
    hasTicket !== null &&
    onboardingComplete !== null &&
    storageInfo !== null &&
    jobProgress !== null;

  // Load hype data for confirmed campers (countdown, your week, camp pulse).
  useEffect(() => {
    if (campStatus?.label !== "Attending") return;
    getHypeData().then((res) => {
      if (!("error" in res)) setHype(res);
    });
    getMyNextShift().then(setNextShift).catch(() => {});
  }, [campStatus?.label]);

  // First time every row is done → stamp ready_at, email, and celebrate.
  useEffect(() => {
    if (POST_BURN || !dataLoaded || !checklistComplete || readyChecked) return;
    setReadyChecked(true);
    markReady().then((res) => {
      if ("error" in res) return;
      const seenKey = "node:celebrated:2026";
      const seen = typeof window !== "undefined" && localStorage.getItem(seenKey);
      if (res.firstTime || !seen) {
        setShowCelebration(true);
        localStorage.setItem(seenKey, "1");
      }
      // Refresh pulse so "campers ready" ticks up.
      getHypeData().then((r) => {
        if (!("error" in r)) setHype(r);
      });
    });
  }, [dataLoaded, checklistComplete, readyChecked]);

  // One load-time modal at a time (priority order). Each modal's own dismissal
  // flips its flag false, which surfaces the next eligible one.
  const loadModal = POST_BURN
    ? showPasswordDialog
      ? "password"
      : showPwaPrompt
        ? "pwa"
        : null
    : showStorageSurvey
      ? "storage"
      : showTicketSaleModal
        ? "ticket"
        : showRenoPrompt
          ? "reno"
          : showPasswordDialog
            ? "password"
            : showPwaPrompt
              ? "pwa"
              : null;

  return (
    <div className="space-y-8">
      <NodesGettingBanner />

      {/* One-time storage survey — every user answers once */}
      <StorageSurveyModal
        open={loadModal === "storage"}
        onSubmitted={(chargeCents) => {
          setShowStorageSurvey(false);
          if (chargeCents > 0) refreshBalance();
          getStorageSurvey().then((res) => setStorageInfo(res));
        }}
        onDismiss={() => {
          sessionStorage.setItem("storageSurveyDismissed", "1");
          setShowStorageSurvey(false);
        }}
      />

      {/* Still-need-a-ticket reminder — shown once for members without a ticket */}
      <Dialog
        open={loadModal === "ticket"}
        onOpenChange={(open) => {
          if (!open) {
            setShowTicketSaleModal(false);
            if (typeof window !== "undefined") {
              window.localStorage.setItem("node:ticketModalDismissed:v2", "1");
            }
          }
        }}
      >
        <DialogContent className="glass border-pink-500/10 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sand-100">
              <Ticket className="h-5 w-5 text-pink-400" />
              Still need a ticket?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-sand-300">
            <p>
              The <strong className="text-sand-100">Main Sale</strong> has
              closed — but you&apos;ve still got options:
            </p>
            <ul className="space-y-2">
              <li className="rounded-lg border border-pink-500/15 bg-pink-500/5 p-3">
                <span className="font-medium text-sand-100">STEP</span> — Burning
                Man&apos;s official face-value resale. Open{" "}
                <strong className="text-sand-100">now through Aug 28</strong>.
              </li>
              <li className="rounded-lg border border-pink-500/15 bg-pink-500/5 p-3">
                <span className="font-medium text-sand-100">OMG Sale</span> — the
                last public sale,{" "}
                <strong className="text-sand-100">late July / early August</strong>.
                Limited tickets.
              </li>
            </ul>
            <p className="text-amber-300 text-xs">
              Tickets are limited — register and watch for announcements.
            </p>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowTicketSaleModal(false);
                if (typeof window !== "undefined") {
                  window.localStorage.setItem(
                    "node:ticketModalDismissed:v2",
                    "1"
                  );
                }
              }}
              className="text-sand-400 hover:text-sand-200"
            >
              Got it
            </Button>
            <Button
              size="sm"
              asChild
              className="bg-pink-600 text-white hover:bg-pink-700"
            >
              <a
                href="https://tickets.burningman.org"
                target="_blank"
                rel="noopener noreferrer"
              >
                Ticket info
              </a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Greeting */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="text-3xl font-bold text-sand-100">
          Welcome back{user ? `, ${user.firstName}` : ""}
        </h1>
        <p className="mt-1 text-sand-400">
          {hype && checklistComplete && hype.phase === "before" && hype.daysToGate !== null
            ? hype.daysToGate <= 0
              ? "Gate is open. Go."
              : `${hype.daysToGate} day${hype.daysToGate === 1 ? "" : "s"} until gate. You're all set.`
            : hype?.phase === "during"
              ? "Welcome home. Check the board for today."
              : POST_BURN
                ? "2026 is in the books. 2027 starts here."
                : "Here\u2019s your NODE dashboard."}
        </p>
      </motion.div>

      {/* Onboarding Checklist */}
      {onboardingComplete === false && (
        <OnboardingChecklist
          onStatusChange={refreshDashboardData}
          onComplete={() => setOnboardingComplete(true)}
        />
      )}

      {/* Post-burn survey — confirmed campers once gate has opened. */}
      {campStatus?.label === "Attending" && <SurveyCard />}

      {/* Post-burn: 2026 balance still owed keeps its nudge. */}
      {POST_BURN && campStatus?.label === "Attending" && balance !== null && balance > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <Card className="glass-card border-0 ring-1 ring-red-400/40">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-red-500/15 ring-1 ring-red-500/30">
                  <Wallet className="h-5 w-5 text-red-400" />
                </span>
                <div>
                  <p className="font-medium text-sand-100">
                    Your 2026 balance: $
                    {(balance / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </p>
                  <p className="text-sm text-sand-400">
                    Dues, storage, or gear still owed for the burn that just happened.
                    Settle up before 2027 planning kicks off.
                  </p>
                </div>
              </div>
              <Button
                onClick={() => router.push("/dashboard/payments")}
                className="rounded-full bg-pink-600 text-white hover:bg-pink-700"
              >
                Pay now
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Post-burn: push photos into the communal Drive. */}
      {POST_BURN && campStatus?.label === "Attending" && <PhotoUploadCard />}

      {/* Road to 2026 — permanent progress checklist for confirmed campers.
          Collapses to a slim "you're ready" bar once every row is done.
          Retired once the burn is over. */}
      {!POST_BURN && campStatus?.label === "Attending" && (
        <RoadTo2026 rows={checklistRows} collapsible />
      )}

      {/* Setup Access Pass — early arrivals only. Signed URL, print it. */}
      {!POST_BURN && campStatus?.label === "Attending" && sapPass && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <Card className="glass-card border-0">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-amber/15 ring-1 ring-amber/30">
                  <Ticket className="h-5 w-5 text-amber" />
                </span>
                <div>
                  <p className="font-medium text-sand-100">
                    Your Setup Access Pass is ready
                  </p>
                  <p className="text-sm text-sand-400">
                    {sapPass.validFrom
                      ? `Valid ${formatDateShort(sapPass.validFrom)} & later — `
                      : ""}
                    print it and bring it with your ticket. A printed stack
                    will also be at the Reno Airbnb.
                  </p>
                </div>
              </div>
              <a
                href={sapPass.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-gradient-to-r from-pink-500 to-amber px-4 py-2 text-sm font-medium text-white"
              >
                View / Print PDF
              </a>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Ready mode — countdown, your week, camp pulse. Shown once the
          checklist is complete (or once we're on playa regardless). */}
      {!POST_BURN &&
        campStatus?.label === "Attending" &&
        hype &&
        (checklistComplete || hype.phase !== "before") && (
          <HypeCard
            data={hype}
            nextShift={
              nextShift
                ? {
                    title: nextShift.title,
                    label: nextShift.label,
                    shiftDate: nextShift.date,
                    startTime: nextShift.start,
                  }
                : null
            }
            onOpenJobs={() => router.push("/dashboard/jobs")}
            onOpenArrival={() => setShowArrivalModal(true)}
          />
        )}

      <Celebration
        open={showCelebration && !POST_BURN}
        onClose={() => setShowCelebration(false)}
        firstName={user?.firstName}
      />

      {/* Storage — for previous campers NOT attending 2026 who still have gear
          in NODE storage, so they can pay/edit without the 2026 checklist. */}
      {campStatus &&
        campStatus.label !== "Attending" &&
        storageInfo &&
        !("error" in storageInfo) &&
        storageInfo.hasInvoice && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <Card className="glass-card border-0">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sand-200">
                  <Package className="h-4 w-4 text-pink-400" />
                  NODE Storage
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-sand-400">Storage balance</span>
                  <span className="font-medium text-sand-100">
                    {storageInfo.status === "processing"
                      ? "Bank payment pending"
                      : storageInfo.amountCents - storageInfo.amountPaidCents > 0
                        ? `$${((storageInfo.amountCents - storageInfo.amountPaidCents) / 100).toLocaleString("en-US")} due`
                        : "Paid"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {storageInfo.status !== "processing" &&
                    storageInfo.amountCents - storageInfo.amountPaidCents > 0 && (
                      <Button
                        size="sm"
                        onClick={handlePayStorage}
                        className="rounded-full bg-pink-600 text-white hover:bg-pink-700"
                      >
                        Pay storage
                      </Button>
                    )}
                  {storageInfo.editable && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowStorageEdit(true)}
                      className="text-sand-400 hover:text-sand-200"
                    >
                      Edit items
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: i * 0.03 }}
          >
            <Card
              className={`glass-card border-0 h-full ${
                "clickable" in stat && stat.clickable
                  ? "cursor-pointer transition-all hover:ring-1 hover:ring-pink-500/30"
                  : ""
              }`}
              {...("onClick" in stat && stat.onClick
                ? { role: "button", ...pressableProps(stat.onClick) }
                : {})}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-sm font-medium text-sand-400">
                  {stat.label}
                </CardTitle>
                <stat.icon className={`h-4 w-4 ${stat.color}`} />
              </CardHeader>
              <CardContent className="pb-4">
                <div className={`text-xl sm:text-2xl font-bold ${stat.valueColor} truncate`}>
                  {stat.value}
                </div>
                <p className="text-xs mt-0.5 flex items-center gap-1.5 min-h-[1rem]">
                  {stat.subtext && (
                    <span className={stat.valueColor}>{stat.subtext}</span>
                  )}
                  {stat.label === "2026 Status" && hasTicket !== null && campStatus?.label === "Attending" && (
                    <span className={hasTicket ? "text-green-400" : "text-red-400"}>
                      {stat.subtext ? "· " : ""}{hasTicket ? "Ticket \u2713" : "No Ticket"}
                    </span>
                  )}
                </p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Role-based sections: Applications + Total Campers */}
      {(isCommittee || isSuperAdmin) && (
        <div className={`grid gap-4 ${isSuperAdmin ? "sm:grid-cols-2" : ""}`}>
          {/* Applications — committee/admin/super_admin */}
          {isCommittee && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <Card className="glass-card border-0">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-sand-400">
                    Applications
                  </CardTitle>
                  <FileText className="h-4 w-4 text-pink-400" />
                </CardHeader>
                <CardContent>
                  {appCounts ? (
                    <div className="flex items-baseline gap-4">
                      <div>
                        <span className="text-2xl font-bold text-sand-100">
                          {appCounts.newCount}
                        </span>
                        <span className="ml-1.5 text-sm text-sand-400">new</span>
                      </div>
                      <div>
                        <span className="text-2xl font-bold text-sand-100">
                          {appCounts.needsResponse}
                        </span>
                        <span className="ml-1.5 text-sm text-sand-400">needs response</span>
                      </div>
                    </div>
                  ) : (
                    <div className="h-8 w-32 animate-pulse rounded bg-pink-500/10" />
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* 2026 Campers — super_admin only */}
          {isSuperAdmin && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <Card className="glass-card border-0">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-sand-400">
                    2026 Campers
                  </CardTitle>
                  <Users className="h-4 w-4 text-amber" />
                </CardHeader>
                <CardContent>
                  {totalCampers !== null ? (
                    <div className="text-2xl font-bold text-sand-100">
                      {totalCampers}
                    </div>
                  ) : (
                    <div className="h-8 w-16 animate-pulse rounded bg-pink-500/10" />
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}
        </div>
      )}

      {/* Requires Attention */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <Card className="glass-card border-0">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-sand-400">
              Needs your attention
            </CardTitle>
            <AlertCircle className="h-4 w-4 text-coral" />
          </CardHeader>
          <CardContent>
            {attentionItems.length === 0 ? (
              <div className="flex items-center gap-3 py-2">
                <CheckCircle2 className="h-5 w-5 text-green-400" />
                <p className="text-sm text-sand-200">
                  Nothing needs you right now.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {attentionItems.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center gap-3 text-sm"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${item.urgent ? "bg-coral" : "bg-amber"
                        }`}
                    />
                    <span className="text-sand-200">{item.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Upcoming Burning Man Events — lead/admin/super_admin only */}
      {canSeeBmEvents && (
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          <Card className="glass-card border-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sand-200">
                <Flame className="h-4 w-4 text-amber" />
                Upcoming Burning Man Events
              </CardTitle>
            </CardHeader>
            <CardContent>
              {upcomingBmEvents.length === 0 ? (
                <p className="py-2 text-sm text-sand-400">
                  No upcoming Burning Man events.
                </p>
              ) : (
                <ul className="space-y-3">
                  {upcomingBmEvents.map((event) => (
                    <li key={event.label} className="flex items-start gap-3">
                      <span className="w-20 sm:w-28 flex-shrink-0 text-xs font-medium text-sand-400 pt-0.5">
                        {event.date}
                      </span>
                      <span className="text-sm text-sand-200">
                        {event.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Bottom grid: Documents + Recent Updates */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Documents + Ticket & Travel */}
        <div className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Card className="glass-card border-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sand-200">
                  <FileCheck className="h-4 w-4 text-pink-400" />
                  Documents
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {/* Unfinished documents stay out of sight until they exist. */}
                  {documents.filter((doc) => !doc.comingSoon).map((doc) => (
                    <li
                      key={doc.label}
                      className={`flex items-center gap-3 ${
                        !doc.comingSoon && doc.type === "view"
                          ? "cursor-pointer hover:bg-white/5 -mx-2 px-2 py-1.5 rounded-lg transition-colors"
                          : ""
                      }`}
                      {...(!doc.comingSoon && doc.type === "view"
                        ? { role: "button", ...pressableProps(() => setBudgetOpen(true)) }
                        : {})}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                          doc.type === "view"
                            ? "bg-blue-500/20 text-blue-400"
                            : "bg-sand-700/30 text-sand-500"
                        }`}
                      >
                        {doc.type === "view" ? "!" : ""}
                      </span>
                      <span className="text-sm text-sand-200">
                        {doc.label}
                      </span>
                      {doc.comingSoon ? (
                        <Badge className="ml-auto bg-sand-700/30 text-sand-500 text-[11px]">
                          Coming Soon
                        </Badge>
                      ) : doc.type === "view" ? (
                        <Badge className="ml-auto bg-blue-500/15 text-blue-300 text-xs">
                          View only
                        </Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </motion.div>

          {/* Ticket & Travel — 2026 logistics, retired once the burn is over. */}
          {!POST_BURN && campStatus?.label === "Attending" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <Card className="glass-card border-0">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sand-200">
                    <Ticket className="h-4 w-4 text-amber" />
                    Ticket &amp; Travel
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {hasTicket === null || editingTicketStatus ? (
                    <TicketStatusForm
                      initialTicket={editingTicketStatus ? (hasTicket ?? undefined) : undefined}
                      initialCarPass={editingTicketStatus ? (carPassStatus ?? undefined) : undefined}
                      saving={savingTicket}
                      onSave={handleSaveTicketStatus}
                      onCancel={hasTicket !== null ? () => setEditingTicketStatus(false) : undefined}
                    />
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-sand-400">Burning Man Ticket:</span>
                            <span className={hasTicket ? "text-green-400 font-medium" : "text-red-400 font-medium"}>
                              {hasTicket ? "Yes" : "No"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-sand-400">Driving:</span>
                            <span className="text-sand-200 font-medium">
                              {transportLabel(carPassStatus)}
                            </span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-sand-400 hover:text-pink-400"
                          onClick={() => setEditingTicketStatus(true)}
                        >
                          Edit
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
          )}
        </div>

        {/* Recent Updates */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          <Card className="glass-card border-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sand-200">
                <Megaphone className="h-4 w-4 text-pink-400" />
                Recent Updates
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Instagram className="h-3.5 w-3.5 text-pink-400" />
                  <span className="text-xs font-medium text-sand-400">
                    @node_brc
                  </span>
                </div>
                <div className="overflow-hidden rounded-xl border border-pink-500/10 mx-auto" style={{ maxWidth: "480px" }}>
                  <iframe
                    src="https://www.instagram.com/p/DVTzj2NEbhB/embed"
                    className="border-0"
                    style={{ width: "480px", height: "640px", maxWidth: "100%" }}
                    loading="lazy"
                    scrolling="no"
                    title="NODE Instagram"
                  />
                </div>
                <a
                  href="https://www.instagram.com/node_brc/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-pink-400 hover:text-pink-300 transition-colors"
                >
                  <Instagram className="h-3 w-3" />
                  Follow @node_brc on Instagram
                </a>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Next Event Dialog */}
      <Dialog open={showEventDialog} onOpenChange={setShowEventDialog}>
        <DialogContent className="glass border-pink-500/10 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sand-100">
              <CalendarDays className="h-5 w-5 text-coral" />
              {nextEvent?.title}
            </DialogTitle>
          </DialogHeader>
          {nextEvent && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-sand-300">
                  <CalendarDays className="h-4 w-4 text-sand-400" />
                  {new Date(nextEvent.rawDate + "T00:00:00").toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </div>
                {nextEvent.startTime && (
                  <div className="flex items-center gap-2 text-sm text-sand-300">
                    <Clock className="h-4 w-4 text-sand-400" />
                    {new Date(`${nextEvent.rawDate}T${nextEvent.startTime}`).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      timeZoneName: "short",
                    })}
                    {nextEvent.endTime && (
                      <>
                        {" — "}
                        {new Date(`${nextEvent.rawDate}T${nextEvent.endTime}`).toLocaleTimeString("en-US", {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </>
                    )}
                  </div>
                )}
                {nextEvent.eventType && (
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={
                      nextEvent.eventType === "call"
                        ? "bg-blue-500/15 text-blue-400 border-blue-500/20"
                        : nextEvent.eventType === "deadline"
                          ? "bg-red-500/15 text-red-400 border-red-500/20"
                          : "bg-emerald-500/15 text-emerald-400 border-emerald-500/20"
                    }>
                      {nextEvent.eventType === "call" ? "Video Call" : nextEvent.eventType === "deadline" ? "Deadline" : "Event"}
                    </Badge>
                  </div>
                )}
              </div>

              {nextEvent.description && (
                <p className="text-sm text-sand-400">{nextEvent.description}</p>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                {nextEvent.joinLink && (
                  <a
                    href={nextEvent.joinLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 border border-blue-500/20 px-3 py-1.5 text-xs font-medium text-blue-400 hover:bg-blue-500/25 transition-colors"
                  >
                    <Video className="h-3 w-3" />
                    Join Call
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <button
                  onClick={() => {
                    const start = nextEvent.startTime
                      ? `${nextEvent.rawDate.replace(/-/g, "")}T${nextEvent.startTime.replace(/:/g, "")}00`
                      : `${nextEvent.rawDate.replace(/-/g, "")}`;
                    const end = nextEvent.endTime
                      ? `${nextEvent.rawDate.replace(/-/g, "")}T${nextEvent.endTime.replace(/:/g, "")}00`
                      : nextEvent.startTime
                        ? `${nextEvent.rawDate.replace(/-/g, "")}T${nextEvent.startTime.replace(/:/g, "")}00`
                        : `${nextEvent.rawDate.replace(/-/g, "")}`;
                    const dates = nextEvent.startTime ? `${start}/${end}` : `${start}/${end}`;
                    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(nextEvent.title)}&dates=${dates}${nextEvent.description ? `&details=${encodeURIComponent(nextEvent.description)}` : ""}${nextEvent.joinLink ? `&location=${encodeURIComponent(nextEvent.joinLink)}` : ""}`;
                    window.open(url, "_blank");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/15 border border-pink-500/20 px-3 py-1.5 text-xs font-medium text-pink-400 hover:bg-pink-500/25 transition-colors"
                >
                  <CalendarPlus className="h-3 w-3" />
                  Add to Calendar
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Budget Dialog */}
      <Dialog open={budgetOpen} onOpenChange={setBudgetOpen}>
        <DialogContent className="glass border-pink-500/10 sm:max-w-5xl h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle className="flex items-center gap-2 text-sand-100">
              <CreditCard className="h-5 w-5 text-blue-400" />
              NODE 2026 Budget
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden px-6 pb-6">
            <iframe
              src={BUDGET_EMBED_URL}
              className="h-full w-full rounded-xl border border-pink-500/10"
              loading="lazy"
              title="NODE 2026 Budget"
            />
          </div>
        </DialogContent>
      </Dialog>



      {/* PWA Install Prompt (iOS) */}
      <Dialog open={loadModal === "pwa"} onOpenChange={setShowPwaPrompt}>
        <DialogContent className="glass border-pink-500/10 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sand-100">
              Add NODE to Home Screen
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm text-sand-300">
            <p>Get the full app experience — quick access, no browser bar, and notifications.</p>
            <ol className="space-y-2 list-decimal list-inside text-sand-400">
              <li>Tap the <strong className="text-sand-200">Share</strong> button at the bottom of Safari</li>
              <li>Scroll down and tap <strong className="text-sand-200">Add to Home Screen</strong></li>
              <li>Tap <strong className="text-sand-200">Add</strong></li>
            </ol>
          </div>
          <Button
            onClick={() => { setShowPwaPrompt(false); localStorage.setItem("pwa-prompt-dismissed", "1"); }}
            className="w-full rounded-full bg-pink-600 text-white hover:bg-pink-700"
          >
            Got it
          </Button>
        </DialogContent>
      </Dialog>

      {/* Set Password Dialog */}
      <Dialog open={loadModal === "password"} onOpenChange={setShowPasswordDialog}>
        <DialogContent className="glass border-pink-500/10 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sand-100">
              <Lock className="h-5 w-5 text-pink-400" />
              Set Your Password
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-sand-400">
            Set a password so you can sign in anytime without a magic link.
          </p>
          {passwordError && (
            <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {passwordError}
            </div>
          )}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password" className="text-sand-300">
                New Password
              </Label>
              <Input
                id="new-password"
                type="password"
                placeholder="At least 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password" className="text-sand-300">
                Confirm Password
              </Label>
              <Input
                id="confirm-password"
                type="password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSetPassword()}
              />
            </div>
            <div className="flex gap-3">
              <Button
                onClick={handleSetPassword}
                disabled={savingPassword}
                className="flex-1 rounded-full bg-pink-600 text-white hover:bg-pink-700"
              >
                {savingPassword && (
                  <Spinner className="mr-2 h-4 w-4 animate-spin" />
                )}
                {savingPassword ? "Saving..." : "Set Password"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setShowPasswordDialog(false)}
                className="text-sand-400 hover:text-sand-200"
              >
                Skip
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Ticket & Travel editor — opened from the Road to 2026 checklist */}
      <Dialog open={showTicketTravelModal} onOpenChange={setShowTicketTravelModal}>
        <DialogContent className="glass border-pink-500/10 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sand-100">
              <Ticket className="h-5 w-5 text-amber" />
              Ticket &amp; Travel
            </DialogTitle>
          </DialogHeader>
          <TicketStatusForm
            initialStep={ticketTravelStep}
            initialTicket={hasTicket ?? undefined}
            initialCarPass={carPassStatus ?? undefined}
            saving={savingTicket}
            onSave={async (t, c) => {
              await handleSaveTicketStatus(t, c);
              setShowTicketTravelModal(false);
            }}
            onCancel={() => setShowTicketTravelModal(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Storage edit — opened from the checklist Storage row.
          key remounts it on open so it re-reads the latest fetched items. */}
      <StorageSurveyModal
        key={`storage-edit-${showStorageEdit}`}
        open={showStorageEdit}
        mode="edit"
        initialItems={
          storageInfo && !("error" in storageInfo) ? storageInfo.items : null
        }
        onSubmitted={() => {
          setShowStorageEdit(false);
          refreshBalance();
          getStorageSurvey().then((res) => setStorageInfo(res));
        }}
        onDismiss={() => setShowStorageEdit(false)}
      />

      {/* Arrival dates — opened from the checklist Arrival row, or auto-opened
          on the Reno step for campers who set dates before that step existed.
          key remounts it on open so it re-reads the saved dates. */}
      <ArrivalDatesModal
        key={`arrival-${showArrivalModal}-${loadModal === "reno"}`}
        open={showArrivalModal || loadModal === "reno"}
        initialArrival={arrivalDate}
        initialDeparture={departureDate}
        initialRenoArrival={renoArrivalDate}
        startAtReno={!showArrivalModal && loadModal === "reno"}
        onSaved={(a, d, rn) => {
          setArrivalDate(a);
          setDepartureDate(d);
          setRenoArrivalDate(rn);
          setRenoAnswered(true);
          setShowArrivalModal(false);
          setShowRenoPrompt(false);
        }}
        onDismiss={() => {
          if (showRenoPrompt) {
            sessionStorage.setItem("renoPromptDismissed", "1");
            setShowRenoPrompt(false);
          }
          setShowArrivalModal(false);
        }}
      />
    </div>
  );
}

function TicketStatusForm({
  initialStep = "ticket",
  initialTicket,
  initialCarPass,
  saving,
  onSave,
  onCancel,
}: {
  initialStep?: "ticket" | "carpass";
  initialTicket?: boolean;
  initialCarPass?: CarPassStatus;
  saving: boolean;
  onSave: (ticket: boolean, carPass: CarPassStatus) => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState<"ticket" | "carpass">(initialStep);
  const [ticket, setTicket] = useState<boolean | null>(initialTicket ?? null);
  const [carPass, setCarPass] = useState<CarPassStatus | null>(initialCarPass ?? null);

  function selectTicket(val: boolean) {
    setTicket(val);
    setStep("carpass");
  }

  function selectCarPass(val: CarPassStatus) {
    setCarPass(val);
    onSave(ticket ?? false, val);
  }

  const btnClass = "flex-1 rounded-xl border border-pink-500/20 bg-pink-500/5 px-4 py-3 text-sm font-medium text-sand-200 hover:bg-pink-500/15 hover:text-sand-100 transition-colors";
  const btnActiveClass = "flex-1 rounded-xl border border-pink-500/40 bg-pink-500/20 px-4 py-3 text-sm font-medium text-pink-400 transition-colors";

  return (
    <div className="space-y-4">
      {step === "ticket" && (
        <div className="space-y-3">
          <p className="text-sm text-sand-300">Do you have a ticket to Burning Man?</p>
          <div className="flex gap-3">
            <button onClick={() => selectTicket(true)} disabled={saving} className={ticket === true ? btnActiveClass : btnClass}>Yes</button>
            <button onClick={() => selectTicket(false)} disabled={saving} className={ticket === false ? btnActiveClass : btnClass}>No</button>
          </div>
        </div>
      )}
      {step === "carpass" && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-sand-400">Ticket:</span>
            <span className={ticket ? "text-green-400" : "text-red-400"}>{ticket ? "Yes" : "No"}</span>
            <button onClick={() => setStep("ticket")} className="text-xs text-pink-400 hover:text-pink-300 ml-1">change</button>
          </div>
          <p className="text-sm text-sand-300">How are you getting to the playa?</p>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => selectCarPass("car_pass_parking")} disabled={saving} className={carPass === "car_pass_parking" ? btnActiveClass : btnClass}>Car Pass + Parking</button>
            <button onClick={() => selectCarPass("burner_express")} disabled={saving} className={carPass === "burner_express" ? btnActiveClass : btnClass}>Burner Express</button>
            <button onClick={() => selectCarPass("ride_sorted")} disabled={saving} className={carPass === "ride_sorted" ? btnActiveClass : btnClass}>Getting a ride</button>
            <button onClick={() => selectCarPass("ride_unsorted")} disabled={saving} className={carPass === "ride_unsorted" ? btnActiveClass : btnClass}>Need a ride</button>
            <button onClick={() => selectCarPass("other")} disabled={saving} className={`col-span-2 ${carPass === "other" ? btnActiveClass : btnClass}`}>Other (plane / bike / etc.)</button>
          </div>
        </div>
      )}
      {onCancel && (
        <Button variant="ghost" size="sm" onClick={onCancel} className="text-sand-400 hover:text-sand-200">Cancel</Button>
      )}
    </div>
  );
}
