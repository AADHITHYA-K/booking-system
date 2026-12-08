"use client";

import Link from "next/link";
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  DoorOpen,
  LayoutDashboard,
  LogOut,
  X,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export const APP_NAVIGATION: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Rooms",
    href: "/dashboard/rooms",
    icon: DoorOpen,
  },
  {
    label: "Book a Hall",
    href: "/dashboard/book",
    icon: CalendarPlus,
  },
  {
    label: "Schedule",
    href: "/dashboard/schedule",
    icon: CalendarDays,
  },
  {
    label: "All Bookings",
    href: "/dashboard/bookings",
    icon: ClipboardList,
  },
];

export function AppSidebar({
  pathname,
  userName,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  onLogout,
}: {
  pathname: string;
  userName?: string;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onLogout: () => void;
}) {
  function isActive(href: string) {
    if (href === "/dashboard") return pathname === href;
    if (href === "/dashboard/bookings" && pathname === "/dashboard/my-bookings") {
      return true;
    }
    if (href === "/dashboard/rooms" && pathname === "/dashboard/room-management") {
      return true;
    }
    return pathname === href || pathname.startsWith(href + "/");
  }

  const sidebarWidth = collapsed ? "w-[72px]" : "w-[240px]";

  return (
    <aside
      aria-label="Primary sidebar navigation"
      className={`rf-sidebar fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-slate-800/80 transition-all duration-200 ${sidebarWidth} ${
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      } lg:translate-x-0`}
    >
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
        <Link
          href="/dashboard"
          onClick={onCloseMobile}
          className="flex min-w-0 items-center gap-2.5"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-xs font-bold tracking-tight text-white">
            RF
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-white">
                ROOMFLOW
              </p>
              <p className="truncate text-[11px] text-slate-400">
                Room Management
              </p>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {!collapsed && (
          <p className="mb-2 px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
            Workspace
          </p>
        )}
        <nav className="space-y-1" aria-label="Main navigation">
          {APP_NAVIGATION.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={`rf-sidebar-link ${
                  active ? "rf-sidebar-link-active" : ""
                } ${collapsed ? "justify-center px-2" : ""}`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer Controls */}
      <div className="space-y-1.5 border-t border-slate-800/80 p-3">
        {!collapsed && userName && (
          <div className="mb-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2">
            <p className="truncate text-xs font-semibold text-slate-100">
              {userName}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Authorized Operator
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? "Sign out" : undefined}
          className={`rf-sidebar-link w-full text-left hover:bg-red-500/15 hover:text-red-300 ${
            collapsed ? "justify-center px-2" : ""
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span>Sign out</span>}
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-800 text-xs font-medium text-slate-400 transition hover:bg-white/5 hover:text-slate-200 lg:flex"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
