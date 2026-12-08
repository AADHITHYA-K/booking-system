"use client";

import { useEffect, useRef } from "react";
import { Bell, CheckCheck, Menu, Search } from "lucide-react";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { formatDateShortIST, formatTimeIST } from "@/lib/ui-config";

export type HeaderNotificationItem = {
  id: string;
  subject: string;
  message: string | null;
  isRead: boolean;
  createdAt: string;
};

function cleanPreview(raw: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function AppHeader({
  userName,
  unreadCount,
  notifications,
  notificationsOpen,
  notificationsLoading,
  profileOpen,
  onToggleNotifications,
  onCloseNotifications,
  onMarkNotificationRead,
  onMarkAllRead,
  onOpenMobileMenu,
  onOpenSearch,
  onOpenProfile,
}: {
  userName?: string;
  unreadCount: number;
  notifications: HeaderNotificationItem[];
  notificationsOpen: boolean;
  notificationsLoading: boolean;
  profileOpen: boolean;
  onToggleNotifications: () => void;
  onCloseNotifications: () => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
}) {
  const bellWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notificationsOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        bellWrapperRef.current &&
        !bellWrapperRef.current.contains(event.target as Node)
      ) {
        onCloseNotifications();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [notificationsOpen, onCloseNotifications]);

  const initials = userName
    ? userName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "RF";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenSearch}
          className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:inline-flex"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Search</span>
          <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
            Ctrl K
          </kbd>
        </button>

        <ThemeSwitcher compact />

        {/* Bell Popover Dropdown (replaces dedicated Notifications page) */}
        <div ref={bellWrapperRef} className="relative">
          <button
            type="button"
            onClick={onToggleNotifications}
            aria-expanded={notificationsOpen}
            aria-haspopup="menu"
            aria-label={`Notifications${
              unreadCount > 0 ? ` (${unreadCount} unread)` : ""
            }`}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] transition hover:bg-[var(--surface-elevated)]"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="tabular-nums absolute -right-1 -top-1 flex min-w-[16px] items-center justify-center rounded-full bg-[var(--primary)] px-1 py-0.5 text-[10px] font-bold leading-none text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div
              role="menu"
              aria-label="Recent notifications"
              className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl sm:w-96"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Notifications
                  </p>
                  <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                    {unreadCount} unread
                  </p>
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--primary)] hover:bg-[var(--surface-elevated)]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              <div className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto">
                {notificationsLoading ? (
                  <p className="px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                    Loading alerts...
                  </p>
                ) : notifications.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                    No notifications yet. Booking confirmations, edits, and
                    cancellations will appear here.
                  </p>
                ) : (
                  notifications.map((item) => {
                    const preview = cleanPreview(item.message);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!item.isRead) onMarkNotificationRead(item.id);
                        }}
                        className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-[var(--surface-elevated)] ${
                          !item.isRead ? "bg-[var(--primary-soft)]/40" : ""
                        }`}
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            item.isRead
                              ? "bg-[var(--border-strong)]"
                              : "bg-[var(--primary)]"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs ${
                              item.isRead
                                ? "font-medium text-[var(--text-secondary)]"
                                : "font-semibold text-[var(--text-primary)]"
                            }`}
                          >
                            {item.subject}
                          </p>
                          {preview && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                              {preview}
                            </p>
                          )}
                          <p className="tabular-nums mt-1 text-[10px] text-[var(--text-secondary)]">
                            {formatDateShortIST(item.createdAt)} ·{" "}
                            {formatTimeIST(item.createdAt)}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open operator profile"
          aria-expanded={profileOpen}
          className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--primary)] text-[11px] font-semibold text-white">
            {initials}
          </span>
          <span className="hidden max-w-[120px] truncate text-xs font-medium text-[var(--text-primary)] sm:inline">
            {userName || "Operator"}
          </span>
        </button>
      </div>
    </header>
  );
}
