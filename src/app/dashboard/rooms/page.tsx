"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { getISTParts } from "@/lib/booking-policy";
import {
  getClientCache,
  invalidateClientCache,
  setClientCache,
} from "@/lib/client-cache";
import { formatTimeIST, getHallProfile } from "@/lib/ui-config";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { FilterBar } from "@/components/ui/FilterBar";
import { RoomCard } from "@/components/ui/RoomCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { ConfirmDialog } from "@/components/confirm-modal";
import { StatusBadge } from "@/components/status-badge";

type ManagedRoom = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  capacity: number;
  location: string | null;
  isActive: boolean;
  _count?: {
    bookings: number;
  };
};

type AvailabilitySlot = {
  id: string;
  purpose: string;
  startAt: string;
  endAt: string;
  status: string;
};

type RoomFormData = {
  name: string;
  code: string;
  capacity: string;
  location: string;
  description: string;
};

const EMPTY_FORM: RoomFormData = {
  name: "",
  code: "",
  capacity: "",
  location: "",
  description: "",
};

function getTodayDateIST(): string {
  const parts = getISTParts(new Date());
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day
  ).padStart(2, "0")}`;
}

export default function RoomsPage() {
  const { showToast } = useToast();
  const [todayDate] = useState(getTodayDateIST);
  const [rooms, setRooms] = useState<ManagedRoom[]>(
    () =>
      getClientCache<{
        rooms: ManagedRoom[];
        availabilityByRoom: Record<string, AvailabilitySlot[]>;
      }>(`rooms:data:${todayDate}`)?.rooms ?? []
  );
  const [availabilityByRoom, setAvailabilityByRoom] = useState<
    Record<string, AvailabilitySlot[]>
  >(
    () =>
      getClientCache<{
        rooms: ManagedRoom[];
        availabilityByRoom: Record<string, AvailabilitySlot[]>;
      }>(`rooms:data:${todayDate}`)?.availabilityByRoom ?? {}
  );
  const [loading, setLoading] = useState(
    () => !getClientCache(`rooms:data:${todayDate}`)
  );
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [detailRoom, setDetailRoom] = useState<ManagedRoom | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<ManagedRoom | null>(null);
  const [formData, setFormData] = useState<RoomFormData>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Confirm Deactivate / Reactivate / Delete
  const [confirmAction, setConfirmAction] = useState<{
    room: ManagedRoom;
    type: "DEACTIVATE" | "REACTIVATE" | "DELETE";
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadRooms = useCallback(async () => {
    try {
      const [res, calRes] = await Promise.all([
        fetch("/api/rooms/admin", { credentials: "include" }),
        fetch(`/api/bookings/calendar?start=${todayDate}&end=${todayDate}`, {
          credentials: "include",
        }),
      ]);

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Unable to fetch rooms.");
      }

      const loaded: ManagedRoom[] = Array.isArray(data.rooms)
        ? data.rooms
        : [];
      setRooms(loaded);

      const calData = calRes.ok ? await calRes.json() : { bookings: [] };
      const allCalBookings: Array<
        AvailabilitySlot & { roomId?: string; room?: { id: string } }
      > = Array.isArray(calData.bookings) ? calData.bookings : [];

      const grouped: Record<string, AvailabilitySlot[]> = {};
      for (const b of allCalBookings) {
        if (b.status !== "APPROVED" && b.status !== "PENDING") continue;
        const rId = b.room?.id || b.roomId;
        if (!rId) continue;
        if (!grouped[rId]) grouped[rId] = [];
        grouped[rId].push(b);
      }

      setAvailabilityByRoom(grouped);
      setClientCache(`rooms:data:${todayDate}`, {
        rooms: loaded,
        availabilityByRoom: grouped,
      });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load rooms.");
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
    return rooms.filter((r) => {
      if (statusFilter === "ACTIVE" && !r.isActive) return false;
      if (statusFilter === "INACTIVE" && r.isActive) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.location || "").toLowerCase().includes(q) ||
        (r.description || "").toLowerCase().includes(q)
      );
    });
  }, [rooms, search, statusFilter]);

  function openCreateModal() {
    setEditingRoom(null);
    setFormData(EMPTY_FORM);
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(room: ManagedRoom) {
    setEditingRoom(room);
    setFormData({
      name: room.name,
      code: room.code,
      capacity: String(room.capacity),
      location: room.location || "",
      description: room.description || "",
    });
    setFormError("");
    setModalOpen(true);
  }

  async function handleSaveRoom(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    const capacity = Number(formData.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) {
      setFormError("Capacity must be a whole number between 1 and 10,000.");
      return;
    }

    const payload = {
      name: formData.name.trim(),
      code: formData.code.trim().toUpperCase(),
      capacity,
      location: formData.location.trim() || null,
      description: formData.description.trim() || null,
    };

    try {
      setSubmitting(true);
      const url = editingRoom ? `/api/rooms/${editingRoom.id}` : "/api/rooms";
      const method = editingRoom ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Unable to save room.");
      }

      showToast({
        type: "success",
        title: editingRoom ? "Room updated" : "Room created",
        description: payload.name,
      });
      setModalOpen(false);
      invalidateClientCache();
      await loadRooms();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Operation failed.";
      setFormError(msg);
      showToast({ type: "error", title: "Save failed", description: msg });
    } finally {
      setSubmitting(false);
    }
  }

  async function executeConfirmAction() {
    if (!confirmAction) return;
    const { room, type } = confirmAction;
    setActionLoading(true);

    try {
      let res: Response;
      if (type === "DELETE") {
        res = await fetch(`/api/rooms/${room.id}`, {
          method: "DELETE",
          credentials: "include",
        });
      } else {
        const endpoint =
          type === "DEACTIVATE"
            ? `/api/rooms/${room.id}/deactivate`
            : `/api/rooms/${room.id}/reactivate`;
        res = await fetch(endpoint, {
          method: "POST",
          credentials: "include",
        });
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Action failed.");
      }

      showToast({
        type: "success",
        title:
          type === "DELETE"
            ? `${room.name} deleted`
            : type === "DEACTIVATE"
            ? `${room.name} deactivated`
            : `${room.name} reactivated`,
      });
      setConfirmAction(null);
      invalidateClientCache();
      await loadRooms();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Operation failed.";
      showToast({ type: "error", title: "Action failed", description: msg });
    } finally {
      setActionLoading(false);
    }
  }

  const activeCount = rooms.filter((r) => r.isActive).length;
  const inactiveCount = rooms.length - activeCount;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="Rooms"
        description="View available halls, manage capacity and descriptions, or register new rooms."
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="rf-btn rf-btn-primary"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add room</span>
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total rooms" value={rooms.length} icon={Building2} />
        <StatCard
          label="Active halls"
          value={activeCount}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard label="Inactive halls" value={inactiveCount} icon={XCircle} />
      </div>

      <FilterBar>
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by room name, code, or location..."
            aria-label="Search rooms"
            className="rf-input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by active status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rf-select w-40"
          >
            <option value="ALL">All rooms</option>
            <option value="ACTIVE">Active only</option>
            <option value="INACTIVE">Inactive only</option>
          </select>

          <span className="tabular-nums text-xs text-[var(--text-secondary)]">
            {filteredRooms.length} room{filteredRooms.length === 1 ? "" : "s"}
          </span>
        </div>
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <div className="rf-card border-[var(--danger-border)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--danger-text)]">
            {error}
          </p>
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
            icon={Building2}
            title="No rooms match your filter"
            description="Clear your search or add a new room to get started."
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="rf-btn rf-btn-primary"
              >
                Add room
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
                  (new Date(s.endAt).getTime() - new Date(s.startAt).getTime()) /
                    3600000
                ),
              0
            );
            const openSlots = Math.max(0, Math.round(9 - bookedHours));
            const bookingCount = room._count?.bookings ?? 0;
            const canDelete = bookingCount === 0;

            const label = !room.isActive
              ? "Inactive"
              : openSlots === 9
              ? "Open all day"
              : openSlots === 0
              ? "Booked today"
              : `${openSlots}h open today`;
            const tone = !room.isActive
              ? "danger"
              : openSlots === 0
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
                footerSlot={
                  <div className="space-y-2.5">
                    <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      {bookingCount} booking record
                      {bookingCount === 1 ? "" : "s"}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      {room.isActive ? (
                        <Link
                          href={`/dashboard/book?roomId=${room.id}`}
                          className="rf-btn rf-btn-primary flex-1"
                        >
                          Book
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({ room, type: "REACTIVATE" })
                          }
                          className="rf-btn rf-btn-primary flex-1"
                        >
                          Reactivate
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(room)}
                        aria-label={`Edit ${room.name}`}
                        className="rf-btn rf-btn-secondary px-3"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDetailRoom(room)}
                        className="rf-btn rf-btn-secondary px-3"
                      >
                        Details
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-xs">
                      {room.isActive ? (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({ room, type: "DEACTIVATE" })
                          }
                          className="font-medium text-amber-600 hover:underline dark:text-amber-400"
                        >
                          Deactivate room
                        </button>
                      ) : (
                        <span className="text-[var(--text-secondary)]">
                          Inactive
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() =>
                          setConfirmAction({ room, type: "DELETE" })
                        }
                        title={
                          canDelete
                            ? `Delete ${room.name}`
                            : "Cannot delete room with existing bookings; deactivate instead"
                        }
                        className={`inline-flex items-center gap-1 font-medium ${
                          canDelete
                            ? "text-[var(--danger-text)] hover:underline"
                            : "cursor-not-allowed text-[var(--text-secondary)] opacity-50"
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                }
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
            className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const profile = getHallProfile(detailRoom.name, detailRoom.code);
              const todaySlots = availabilityByRoom[detailRoom.id] || [];

              return (
                <>
                  <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                    <div>
                      <span className="font-mono text-xs text-[var(--primary)]">
                        {detailRoom.code}
                      </span>
                      <h2 className="mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                        {detailRoom.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailRoom(null)}
                      aria-label="Close room details"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-5 flex-1 space-y-5 text-sm">
                    <p className="leading-relaxed text-[var(--text-primary)]">
                      {detailRoom.description || profile.tagline}
                    </p>

                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-xs">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-[var(--text-secondary)]" />
                        <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                          {detailRoom.capacity} seats
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[var(--text-secondary)]" />
                        <span className="text-[var(--text-primary)]">
                          {detailRoom.location || profile.floor}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Facilities
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.amenities.map((amenity) => (
                          <span
                            key={amenity}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                            {amenity}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Today’s scheduled slots ({todaySlots.length})
                      </p>
                      {todaySlots.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-xs text-[var(--text-secondary)]">
                          No sessions scheduled today. Operating window 9 AM – 6
                          PM IST is open.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {todaySlots.map((slot) => (
                            <div
                              key={slot.id}
                              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-medium text-[var(--text-primary)]">
                                  {slot.purpose}
                                </p>
                                <p className="tabular-nums mt-0.5 text-[var(--text-secondary)]">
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

                  <div className="mt-6 flex gap-2 border-t border-[var(--border)] pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailRoom;
                        setDetailRoom(null);
                        openEditModal(target);
                      }}
                      className="rf-btn rf-btn-secondary flex-1"
                    >
                      Edit room
                    </button>
                    {detailRoom.isActive && (
                      <Link
                        href={`/dashboard/book?roomId=${detailRoom.id}`}
                        className="rf-btn rf-btn-primary flex-1"
                      >
                        <span>Book hall</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Create / Edit Room Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {editingRoom ? `Edit ${editingRoom.name}` : "Add new room"}
              </h2>
              <button
                type="button"
                onClick={() => !submitting && setModalOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger-text)]"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveRoom} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="modalRoomName" className="rf-label">
                    Room name{" "}
                    <span className="text-[var(--danger-text)]">*</span>
                  </label>
                  <input
                    id="modalRoomName"
                    required
                    maxLength={100}
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    placeholder="e.g. Newton Hall"
                    className="rf-input"
                  />
                </div>

                <div>
                  <label htmlFor="modalRoomCode" className="rf-label">
                    Code <span className="text-[var(--danger-text)]">*</span>
                  </label>
                  <input
                    id="modalRoomCode"
                    required
                    maxLength={30}
                    value={formData.code}
                    onChange={(e) =>
                      setFormData({ ...formData, code: e.target.value })
                    }
                    placeholder="e.g. NEWTON-HALL"
                    className="rf-input"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="modalRoomCapacity" className="rf-label">
                    Capacity (seats){" "}
                    <span className="text-[var(--danger-text)]">*</span>
                  </label>
                  <input
                    id="modalRoomCapacity"
                    type="number"
                    required
                    min={1}
                    max={10000}
                    value={formData.capacity}
                    onChange={(e) =>
                      setFormData({ ...formData, capacity: e.target.value })
                    }
                    placeholder="e.g. 60"
                    className="rf-input tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="modalRoomLocation" className="rf-label">
                    Location
                  </label>
                  <input
                    id="modalRoomLocation"
                    maxLength={200}
                    value={formData.location}
                    onChange={(e) =>
                      setFormData({ ...formData, location: e.target.value })
                    }
                    placeholder="e.g. Ground Floor · Block A"
                    className="rf-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="modalRoomDescription" className="rf-label">
                  Description
                </label>
                <textarea
                  id="modalRoomDescription"
                  rows={3}
                  maxLength={1000}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Describe equipment, seating setup, or usage..."
                  className="rf-textarea"
                />
              </div>

              <div className="flex gap-2.5 border-t border-[var(--border)] pt-4">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="rf-btn rf-btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rf-btn rf-btn-primary flex-1"
                >
                  {submitting
                    ? "Saving..."
                    : editingRoom
                    ? "Save changes"
                    : "Create room"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction?.type === "DELETE"
            ? "Delete room permanently"
            : confirmAction?.type === "DEACTIVATE"
            ? "Deactivate room"
            : "Reactivate room"
        }
        description={
          confirmAction?.type === "DELETE"
            ? `Delete ${confirmAction.room.name}? Only rooms with zero bookings can be removed.`
            : confirmAction?.type === "DEACTIVATE"
            ? `Deactivate ${confirmAction.room.name}? It will no longer appear for new bookings.`
            : `Reactivate ${confirmAction?.room.name} so it can be booked again?`
        }
        confirmLabel={
          confirmAction?.type === "DELETE"
            ? "Delete room"
            : confirmAction?.type === "DEACTIVATE"
            ? "Deactivate"
            : "Reactivate"
        }
        variant={confirmAction?.type === "REACTIVATE" ? "primary" : "danger"}
        loading={actionLoading}
        onConfirm={executeConfirmAction}
        onCancel={() => !actionLoading && setConfirmAction(null)}
      />
    </div>
  );
}
