"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { getStatusPresentation } from "@/lib/ui-config";
import { invalidateClientCache } from "@/lib/client-cache";
import { APP_NAVIGATION, AppSidebar } from "./AppSidebar";
import { AppHeader, type HeaderNotificationItem } from "./AppHeader";

export type DashboardUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type SearchRoom = {
  id: string;
  name: string;
  code: string;
  capacity: number;
};

type SearchBooking = {
  id: string;
  purpose: string;
  status: string;
  startAt: string;
  room?: { name?: string };
};

const DashboardUserContext = createContext<DashboardUser | null>(null);

export function useDashboardUser(): DashboardUser | null {
  return useContext(DashboardUserContext);
}

export function notifyNotificationsUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("roomflow:notifications-updated"));
  }
}

export function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<DashboardUser | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<HeaderNotificationItem[]>(
    []
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchRooms, setSearchRooms] = useState<SearchRoom[]>([]);
  const [searchBookings, setSearchBookings] = useState<SearchBooking[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const loadNotifications = useCallback(async (withSpinner = false) => {
    if (withSpinner) setNotificationsLoading(true);
    try {
      const response = await fetch("/api/notifications?limit=15", {
        credentials: "include",
      });
      if (!response.ok) return;
      const data = await response.json();
      if (data.success) {
        if (typeof data.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
        if (Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      }
    } catch {
      // Ignore transient errors
    } finally {
      if (withSpinner) setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function loadUser() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "include",
        });

        if (response.status === 401) {
          router.replace("/login");
          return;
        }

        const data = await response.json();
        if (mounted) {
          setUser(data.user ?? null);
        }
      } catch {
        if (mounted) setUser(null);
      }
    }

    loadUser();
    return () => {
      mounted = false;
    };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    fetch("/api/notifications?limit=15", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success) {
          if (typeof data.unreadCount === "number") {
            setUnreadCount(data.unreadCount);
          }
          if (Array.isArray(data.notifications)) {
            setNotifications(data.notifications);
          }
        }
      })
      .catch(() => {});

    const handleUpdated = () => {
      void loadNotifications(false);
    };
    window.addEventListener("roomflow:notifications-updated", handleUpdated);

    return () => {
      active = false;
      window.removeEventListener(
        "roomflow:notifications-updated",
        handleUpdated
      );
    };
  }, [user, pathname, loadNotifications]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setProfileOpen(false);
        setNotificationsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function markNotificationRead(id: string) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await fetch(`/api/notifications/${id}`, {
        method: "PATCH",
        credentials: "include",
      });
    } catch {
      void loadNotifications(false);
    }
  }

  async function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await fetch("/api/notifications/read-all", {
        method: "PATCH",
        credentials: "include",
      });
    } catch {
      void loadNotifications(false);
    }
  }

  async function openQuickSearch() {
    setNotificationsOpen(false);
    setSearchOpen(true);
    setSearchQuery("");
    setSearchLoading(true);
    try {
      const [roomsRes, bookingsRes] = await Promise.all([
        fetch("/api/rooms", { credentials: "include" }),
        fetch("/api/bookings", { credentials: "include" }),
      ]);
      if (roomsRes.ok) {
        const roomsData = await roomsRes.json();
        setSearchRooms(roomsData.rooms ?? []);
      }
      if (bookingsRes.ok) {
        const bookingsData = await bookingsRes.json();
        setSearchBookings((bookingsData.bookings ?? []).slice(0, 25));
      }
    } finally {
      setSearchLoading(false);
    }
  }

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = APP_NAVIGATION.filter(
      (item) => !q || item.label.toLowerCase().includes(q)
    );
    const rooms = searchRooms.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q)
    );
    const bookings = searchBookings
      .filter(
        (b) =>
          !q ||
          b.purpose.toLowerCase().includes(q) ||
          (b.room?.name || "").toLowerCase().includes(q) ||
          b.status.toLowerCase().includes(q)
      )
      .slice(0, 5);

    return { pages, rooms, bookings };
  }, [searchQuery, searchRooms, searchBookings]);

  async function handleLogout() {
    try {
      invalidateClientCache();
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <DashboardUserContext.Provider value={user}>
      <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)]">
        {mobileOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-950/55 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <AppSidebar
          pathname={pathname}
          userName={user?.name}
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onCloseMobile={() => setMobileOpen(false)}
          onLogout={handleLogout}
        />

        <div
          className={`min-h-screen min-w-0 overflow-x-hidden transition-all duration-200 ${
            collapsed ? "lg:ml-[72px]" : "lg:ml-[240px]"
          }`}
        >
          <AppHeader
            userName={user?.name}
            unreadCount={unreadCount}
            notifications={notifications}
            notificationsOpen={notificationsOpen}
            notificationsLoading={notificationsLoading}
            profileOpen={profileOpen}
            onToggleNotifications={() => {
              const next = !notificationsOpen;
              setNotificationsOpen(next);
              if (next) void loadNotifications(notifications.length === 0);
            }}
            onCloseNotifications={() => setNotificationsOpen(false)}
            onMarkNotificationRead={markNotificationRead}
            onMarkAllRead={markAllRead}
            onOpenMobileMenu={() => setMobileOpen(true)}
            onOpenSearch={openQuickSearch}
            onOpenProfile={() => {
              setNotificationsOpen(false);
              setProfileOpen(true);
            }}
          />

          <main className="min-h-[calc(100vh-116px)] p-4 sm:p-6 lg:p-8">
            {children}
          </main>

          <footer className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-center text-xs text-[var(--text-secondary)]">
            ROOMFLOW · Room &amp; Hall Booking Platform
          </footer>
        </div>

        {/* Quick Search Modal */}
        {searchOpen && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-20"
            role="dialog"
            aria-modal="true"
            aria-label="Quick search"
            onClick={() => setSearchOpen(false)}
          >
            <div
              className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
                <Search
                  className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                  aria-hidden="true"
                />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pages, rooms, or bookings..."
                  className="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="rounded border border-[var(--border)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]"
                >
                  Esc
                </button>
              </div>

              <div className="max-h-[400px] space-y-5 overflow-y-auto p-4">
                {searchLoading ? (
                  <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                    Indexing workspace...
                  </p>
                ) : (
                  <>
                    {searchResults.pages.length > 0 && (
                      <div>
                        <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          Navigation
                        </p>
                        <div className="space-y-0.5">
                          {searchResults.pages.map((item) => (
                            <button
                              key={item.href}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                router.push(item.href);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]"
                            >
                              <span>{item.label}</span>
                              <span className="text-xs text-[var(--text-secondary)]">
                                Open
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchResults.rooms.length > 0 && (
                      <div>
                        <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          Rooms
                        </p>
                        <div className="space-y-0.5">
                          {searchResults.rooms.map((room) => (
                            <button
                              key={room.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                router.push(
                                  `/dashboard/book?roomId=${room.id}`
                                );
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-elevated)]"
                            >
                              <div>
                                <p className="font-medium text-[var(--text-primary)]">
                                  {room.name}
                                </p>
                                <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                                  {room.code} · {room.capacity} seats
                                </p>
                              </div>
                              <span className="text-xs font-medium text-[var(--primary)]">
                                Book →
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchResults.bookings.length > 0 && (
                      <div>
                        <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          Bookings
                        </p>
                        <div className="space-y-0.5">
                          {searchResults.bookings.map((booking) => {
                            const statusInfo = getStatusPresentation(
                              booking.status
                            );
                            return (
                              <button
                                key={booking.id}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  router.push("/dashboard/bookings");
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-elevated)]"
                              >
                                <div className="min-w-0 pr-3">
                                  <p className="truncate font-medium text-[var(--text-primary)]">
                                    {booking.purpose}
                                  </p>
                                  <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                                    {booking.room?.name || "Hall"} ·{" "}
                                    {new Date(
                                      booking.startAt
                                    ).toLocaleDateString("en-IN")}
                                  </p>
                                </div>
                                <span
                                  className={`rf-badge shrink-0 ${statusInfo.badgeClass}`}
                                >
                                  {statusInfo.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {searchResults.pages.length === 0 &&
                      searchResults.rooms.length === 0 &&
                      searchResults.bookings.length === 0 && (
                        <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                          No results for &ldquo;{searchQuery}&rdquo;.
                        </p>
                      )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Operator Profile Modal */}
        {profileOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-modal-title"
            onClick={() => setProfileOpen(false)}
          >
            <div
              className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-xs font-bold text-white">
                    {user?.name
                      ? user.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()
                      : "RF"}
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="profile-modal-title"
                      className="truncate text-base font-semibold text-[var(--text-primary)]"
                    >
                      {user?.name || "Authorized Operator"}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      RoomFlow Operator
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  aria-label="Close profile dialog"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-4 p-6 text-sm">
                <dl className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[var(--text-secondary)]">Name</dt>
                    <dd className="font-medium text-[var(--text-primary)]">
                      {user?.name || "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[var(--text-secondary)]">Email</dt>
                    <dd className="break-all font-medium text-[var(--text-primary)]">
                      {user?.email || "—"}
                    </dd>
                  </div>
                </dl>

                <div className="flex gap-2">
                  <Link
                    href="/dashboard/rooms"
                    onClick={() => setProfileOpen(false)}
                    className="rf-btn rf-btn-secondary flex-1"
                  >
                    Rooms
                  </Link>
                  <Link
                    href="/dashboard/bookings"
                    onClick={() => setProfileOpen(false)}
                    className="rf-btn rf-btn-secondary flex-1"
                  >
                    All Bookings
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    handleLogout();
                  }}
                  className="rf-btn rf-btn-danger w-full"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardUserContext.Provider>
  );
}
