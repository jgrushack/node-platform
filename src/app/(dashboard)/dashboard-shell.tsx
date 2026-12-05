"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  User,
  LogOut,
  FileText,
  CalendarDays,
  Menu,
  UsersRound,
  Eye,
  ArrowLeft,
  BarChart3,
  Shield,
  Mail,
  Wallet,
  BookOpen,
  ClipboardList,
  Gift,
  Flag,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { createClient } from "@/lib/supabase/client";
import { ReportDiscrepancyDialog } from "@/components/dashboard/report-discrepancy-dialog";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }> };
type NavGroup = { label: string; items: NavItem[] };

// Jobs, Lock Screen and Rentals are burn-week tools: hidden post-burn, still
// reachable by URL.
function buildNav(role: string): NavGroup[] {
  const ops: NavItem[] = [
    // Everyone sees Applications — non-committee members get the join prompt.
    { href: "/dashboard/applications", label: "Applications", icon: FileText },
    // Reports (roster / arrivals / rides) is camp-wide; payments inside it
    // are still admin-gated server-side.
    { href: "/dashboard/reports", label: "Reports", icon: BarChart3 },
    // Members see what they've flagged; admins see everyone's.
    { href: "/dashboard/discrepancies", label: "Discrepancies", icon: Flag },
  ];
  if (role === "super_admin") {
    ops.push({ href: "/dashboard/users", label: "Users", icon: Shield });
  }

  return [
    {
      label: "Camp",
      items: [
        { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
        { href: "/dashboard/members", label: "Members", icon: UsersRound },
        { href: "/dashboard/messages", label: "Messages", icon: Mail },
        { href: "/dashboard/calendar", label: "Calendar", icon: CalendarDays },
        { href: "/dashboard/wiki", label: "Wiki", icon: BookOpen },
      ],
    },
    {
      label: "This season",
      items: [
        { href: "/dashboard/nodes-getting", label: "Nodes Getting", icon: Gift },
        { href: "/dashboard/survey", label: "2026 Survey", icon: ClipboardList },
      ],
    },
    {
      label: "You",
      items: [
        { href: "/dashboard/payments", label: "Payments", icon: Wallet },
        { href: "/dashboard/profile", label: "Profile", icon: User },
      ],
    },
    { label: "Camp ops", items: ops },
  ];
}

export function DashboardShell({
  children,
  role,
  initials,
}: {
  children: React.ReactNode;
  /** The signed-in member's real role, resolved on the server. */
  role: string;
  initials: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [viewAsRole, setViewAsRole] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [openReports, setOpenReports] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);

  // "View as" is a super-admin preview kept in localStorage.
  useEffect(() => {
    const stored = localStorage.getItem("viewAsRole");
    if (stored) setTimeout(() => setViewAsRole(stored), 0);
  }, []);

  const realRole = role;
  const effectiveRole = viewAsRole && role === "super_admin" ? viewAsRole : role;
  const navGroups = buildNav(effectiveRole);
  const userInitials = initials;

  // Re-fetch unread message count when navigating between pages
  useEffect(() => {
    let ignore = false;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user || ignore) return;
      supabase
        .from("message_recipients")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", user.id)
        .is("read_at", null)
        .then(({ count }) => {
          if (!ignore) setUnreadCount(count || 0);
        });
      // Admins get a count of reports waiting on them.
      if (role === "admin" || role === "super_admin") {
        supabase
          .from("discrepancy_reports")
          .select("id", { count: "exact", head: true })
          .eq("status", "open")
          .then(({ count }) => {
            if (!ignore) setOpenReports(count || 0);
          });
      }
    });
    // Guard against out-of-order responses on fast navigation.
    return () => { ignore = true; };
  }, [pathname, role]);

  async function handleLogout() {
    setLoggingOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = (onNavigate?: () => void) =>
    navGroups.map((group) => (
      <div key={group.label} role="group" aria-label={group.label}>
        <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-sand-400">
          {group.label}
        </p>
        <div className="space-y-0.5">
          {group.items.map((item) => {
            // Sub-pages keep their section lit; Overview only matches itself.
            const isActive =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
            const unread =
              item.href === "/dashboard/messages"
                ? unreadCount
                : item.href === "/dashboard/discrepancies"
                  ? openReports
                  : 0;
            const unreadLabel =
              item.href === "/dashboard/messages" ? " unread" : " open";
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${isActive
                    ? "bg-pink-500/15 text-pink-300"
                    : "text-sand-300 hover:bg-pink-500/5 hover:text-sand-100"
                  }`}
              >
                <item.icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
                {unread > 0 && (
                  <span className="ml-auto rounded-full bg-pink-600 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">
                    {unread}
                    <span className="sr-only">{unreadLabel}</span>
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    ));

  return (
    <div className="flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 flex-col border-r border-pink-500/10 glass-sidebar md:flex">
        <div className="flex h-16 items-center gap-3 border-b border-pink-500/10 px-6">
          <Image
            src="/node-mark.svg"
            alt="NODE"
            width={28}
            height={28}
          />
          <span className="text-lg font-bold font-brand text-sand-100">NODE</span>
        </div>
        <ScrollArea className="flex-1 px-3 py-4">
          <nav aria-label="Dashboard" className="space-y-5">{navLinks()}</nav>
        </ScrollArea>
        <div className="border-t border-pink-500/10 p-3">
          <button
            onClick={() => setReportOpen(true)}
            className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-sand-300 transition-colors hover:bg-pink-500/5 hover:text-sand-100"
          >
            <Flag className="h-4 w-4" aria-hidden="true" />
            Report a discrepancy
          </button>
        </div>
      </aside>

      {/* Main area — min-w-0 lets wide children (tables, emails) scroll inside
          their own cards instead of widening the whole page on mobile. */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top header */}
        <header className="flex h-16 items-center justify-between border-b border-pink-500/10 px-4 md:px-6">
          {/* Mobile: hamburger + logo */}
          <div className="flex items-center gap-3 md:hidden">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-sand-300 hover:bg-pink-500/10 hover:text-sand-100"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="glass w-64 border-r-pink-500/10 p-0">
                <div className="flex h-16 items-center gap-3 border-b border-pink-500/10 px-6">
                  <Image src="/node-mark.svg" alt="NODE" width={28} height={28} />
                  <SheetTitle className="text-lg font-bold font-brand text-sand-100">NODE</SheetTitle>
                </div>
                <nav aria-label="Dashboard" className="space-y-5 overflow-y-auto px-3 py-4 pb-36" style={{ maxHeight: "calc(100dvh - 4rem)" }}>
                  {navLinks(() => setMobileOpen(false))}
                </nav>
                <div className="absolute bottom-0 left-0 right-0 border-t border-pink-500/10 bg-blue-950/90 p-4">
                  <button
                    onClick={() => { setMobileOpen(false); setReportOpen(true); }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sand-300 hover:bg-pink-500/5 hover:text-sand-100"
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" />
                    Report a discrepancy
                  </button>
                  <button
                    onClick={() => { setMobileOpen(false); handleLogout(); }}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sand-300 hover:bg-pink-500/5 hover:text-sand-100"
                  >
                    <LogOut className="h-4 w-4" />
                    {loggingOut ? "Logging out..." : "Log out"}
                  </button>
                </div>
              </SheetContent>
            </Sheet>
            <Image src="/node-mark.svg" alt="NODE" width={24} height={24} />
          </div>
          <div className="hidden md:block" />
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="Account menu" className="flex h-11 w-11 items-center justify-center rounded-full">
              <Avatar className="h-8 w-8 border border-pink-500/20">
                <AvatarFallback className="bg-pink-500/20 text-xs text-pink-400">
                  {userInitials || "?"}
                </AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass">
              <DropdownMenuItem asChild className="text-sand-200">
                <Link href="/dashboard/profile">
                  <User className="mr-2 h-4 w-4" />
                  Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-sand-200"
                onClick={handleLogout}
                disabled={loggingOut}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {loggingOut ? "Logging out..." : "Log out"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {/* View-as banner */}
        {viewAsRole && realRole === "super_admin" && (
          <div className="flex items-center justify-between bg-amber/15 px-4 py-2 md:px-6">
            <div className="flex items-center gap-2 text-sm text-amber">
              <Eye className="h-4 w-4" />
              <span>
                Viewing as{" "}
                <span className="font-semibold capitalize">
                  {viewAsRole.replace("_", " ")}
                </span>
              </span>
            </div>
            <button
              onClick={() => {
                localStorage.removeItem("viewAsRole");
                setViewAsRole(null);
                window.location.reload();
              }}
              className="flex items-center gap-1.5 rounded-full bg-amber/20 px-3 py-1 text-xs font-medium text-amber hover:bg-amber/30 transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              Exit Preview
            </button>
          </div>
        )}

        {/* Unread messages banner */}
        {unreadCount > 0 && pathname !== "/dashboard/messages" && (
          <Link
            href="/dashboard/messages"
            className="flex items-center gap-2 bg-pink-500/10 px-4 py-2 md:px-6 text-sm text-pink-400 hover:bg-pink-500/15 transition-colors"
          >
            <Mail className="h-4 w-4" />
            <span>
              You have {unreadCount} unread message{unreadCount !== 1 ? "s" : ""}
            </span>
          </Link>
        )}

        {/* Page content. Radix wraps viewport children in an inline
            `display:table; min-width:100%` div, which sizes to the content's
            min-content width — so any nowrap/truncate text (e.g. hype card
            "Your week" rows) pushes <main> wider than a phone screen and
            body's overflow-x:clip chops the right edge. Force it to block. */}
        <ScrollArea className="flex-1 min-w-0 [&_[data-slot=scroll-area-viewport]>div]:block!">
          <main className="p-4 md:p-8">{children}</main>
        </ScrollArea>
      </div>
      <ReportDiscrepancyDialog open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  );
}
