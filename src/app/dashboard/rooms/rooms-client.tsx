"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  DoorOpen,
  MapPin,
  Search,
  Users,
  X,
} from "lucide-react";
import { getISTParts } from "@/lib/booking-policy";
import { formatTimeIST, getHallProfile } from "@/lib/ui-config";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterBar } from "@/components/ui/FilterBar";
import { RoomCard, type RoomCardData } from "@/components/ui/RoomCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { StatusBadge } from "@/components/status-badge";

type AvailabilitySlot = {
  id: string;
  purpose: string;
  startAt: string;
  endAt: string;
  status: string;
};

function getTodayDateIST(): string {
  const parts = getISTParts(new Date());
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

export default function BrowseRoomsClient() {
  const [rooms, setRooms] = useState<RoomCardData[]>([]);
  const [availabilityByRoom, setAvailabilityByRoom] = useState<
    Record<string, AvailabilitySlot[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [minCapacity, setMinCapacity] = useState("");
  const [detailRoom, setDetailRoom] = useState<RoomCardData | null>(null);
  const [todayDate] = useState(getTodayDateIST);

  const loadRooms = useCallback(async () => {
    try {
      const res = await fetch("/api/rooms", { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Unable to fetch rooms.");
      }

      const loaded: RoomCardData[] = Array.isArray(data.rooms)
        ? data.rooms
        : [];
      setRooms(loaded);

      const availPairs = await Promise.all(
        loaded.map(async (r) => {
          try {
            const aRes = await fetch(
              `/api/rooms/${r.id}/availability?date=${todayDate}`,
              { credentials: "include" },
            );
            const aData = await aRes.json();
            return [r.id, aData.bookings || []] as const;
          } catch {
            return [r.id, []] as const;
          }
        }),
      );

      setAvailabilityByRoom(Object.fromEntries(availPairs));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load spaces.");
    } finally {
      setLoading(false);
    }
  }, [todayDate]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await loadRooms();
    })();
    return () => {
      active = false;
    };
  }, [loadRooms]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minCap = Number(minCapacity) || 0;

    return rooms.filter((r) => {
      if (r.capacity < minCap) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.location || "").toLowerCase().includes(q) ||
        (r.description || "").toLowerCase().includes(q)
      );
    });
  }, [minCapacity, rooms, search]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="Browse rooms"
        description="Inspect hall capacity, institutional facilities, and today’s live slot occupancy."
        actions={
          <Link href="/dashboard/schedule" className="rf-btn rf-btn-secondary">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            <span>View schedule</span>
          </Link>
        }
      />

      <FilterBar>
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--text-secondary)"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="     Search by hall name, code, or floor..."
            aria-label="Search rooms"
            className="rf-input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Minimum capacity filter"
            value={minCapacity}
            onChange={(e) => setMinCapacity(e.target.value)}
            className="rf-select w-44"
          >
            <option value="">Any capacity</option>
            <option value="20">20+ seats</option>
            <option value="50">50+ seats</option>
            <option value="100">100+ seats</option>
          </select>

          <span className="tabular-nums text-xs text-(--text-secondary)">
            {filteredRooms.length} space{filteredRooms.length === 1 ? "" : "s"}
          </span>
        </div>
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <div className="rf-card border-(--danger-border) p-8 text-center">
          <p className="text-sm font-medium text-(--danger-text)">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadRooms();
            }}
            className="rf-btn rf-btn-primary mt-4"
          >
            Retry
          </button>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="rf-card">
          <EmptyState
            icon={DoorOpen}
            title="No spaces match your filters"
            description="Adjust your search query or capacity threshold to view available halls."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setMinCapacity("");
                }}
                className="rf-btn rf-btn-secondary"
              >
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredRooms.map((room) => {
            const slots = availabilityByRoom[room.id] || [];
            const bookedHours = slots.reduce(
              (sum, s) =>
                sum +
                Math.max(
                  0,
                  (new Date(s.endAt).getTime() -
                    new Date(s.startAt).getTime()) /
                    3600000,
                ),
              0,
            );
            const openSlots = Math.max(0, Math.round(9 - bookedHours));
            const label =
              openSlots === 9
                ? "Open all day"
                : openSlots === 0
                  ? "Booked today"
                  : `${openSlots}h open today`;
            const tone =
              openSlots === 0
                ? "danger"
                : openSlots <= 3
                  ? "warning"
                  : "success";

            return (
              <RoomCard
                key={room.id}
                room={room}
                availabilityLabel={label}
                availabilityTone={tone}
                onViewDetails={() => setDetailRoom(room)}
                bookHref={`/dashboard/book?roomId=${room.id}`}
              />
            );
          })}
        </div>
      )}

      {/* Room Details Drawer */}
      {detailRoom && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/55"
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailRoom(null)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-(--border) bg-(--surface) p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const profile = getHallProfile(detailRoom.name, detailRoom.code);
              const todaySlots = availabilityByRoom[detailRoom.id] || [];

              return (
                <>
                  <div className="flex items-start justify-between gap-4 border-b border-(--border) pb-4">
                    <div>
                      <span className="font-mono text-xs text-(--primary)">
                        {detailRoom.code}
                      </span>
                      <h2 className="mt-0.5 text-lg font-semibold text-(--text-primary)">
                        {detailRoom.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailRoom(null)}
                      aria-label="Close room details"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-(--border) text-(--text-secondary) hover:bg-(--surface-elevated)"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-5 flex-1 space-y-5 text-sm">
                    <p className="leading-relaxed text-(--text-primary)">
                      {detailRoom.description || profile.tagline}
                    </p>

                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-(--border) bg-(--surface-elevated) p-4 text-xs">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-(--text-secondary)" />
                        <span className="tabular-nums font-semibold text-(--text-primary)">
                          {detailRoom.capacity} seats
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-(--text-secondary)" />
                        <span className="text-(--text-primary)">
                          {detailRoom.location || profile.floor}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-(--text-secondary)">
                        Facilities &amp; equipment
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.amenities.map((amenity) => (
                          <span
                            key={amenity}
                            className="inline-flex items-center gap-1 rounded-md border border-(--border) bg-(--surface-elevated) px-2.5 py-1 text-xs text-(--text-primary)"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                            {amenity}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-(--text-secondary)">
                        Today’s scheduled slots ({todaySlots.length})
                      </p>
                      {todaySlots.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-(--border) bg-(--surface-elevated) p-4 text-xs text-(--text-secondary)">
                          No sessions booked today. All operating hours (9 AM –
                          6 PM IST) are currently open.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {todaySlots.map((slot) => (
                            <div
                              key={slot.id}
                              className="flex items-center justify-between gap-3 rounded-lg border border-(--border) bg-(--surface-elevated) px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-medium text-(--text-primary)">
                                  {slot.purpose}
                                </p>
                                <p className="tabular-nums mt-0.5 text-(--text-secondary)">
                                  {formatTimeIST(slot.startAt)} –{" "}
                                  {formatTimeIST(slot.endAt)}
                                </p>
                              </div>
                              <StatusBadge status={slot.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 flex gap-2 border-t border-(--border) pt-4">
                    <button
                      type="button"
                      onClick={() => setDetailRoom(null)}
                      className="rf-btn rf-btn-secondary flex-1"
                    >
                      Close
                    </button>
                    <Link
                      href={`/dashboard/book?roomId=${detailRoom.id}`}
                      className="rf-btn rf-btn-primary flex-1"
                    >
                      <span>Book this room</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
