"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Building2, CheckCircle2, RefreshCw, Search, XCircle } from "lucide-react";
import { useDashboardUser } from "@/components/dashboard-shell";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { AccessRestricted, ConfirmDialog } from "@/components/confirm-modal";
import { getHallProfile } from "@/lib/ui-config";

type Room = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  capacity: number;
  location: string | null;
  isActive: boolean;
};

type RoomFormData = {
  name: string;
  code: string;
  description: string;
  capacity: string;
  location: string;
};

const emptyForm: RoomFormData = {
  name: "",
  code: "",
  description: "",
  capacity: "",
  location: "",
};

export default function RoomManagementClient() {
  const user = useDashboardUser();
  const { showToast } = useToast();
  const isAdmin = user?.role?.toUpperCase() === "ADMIN";

  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState<RoomFormData>(emptyForm);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [statusTarget, setStatusTarget] = useState<{
    room: Room;
    action: "DEACTIVATE" | "REACTIVATE";
  } | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const loadRooms = useCallback(async () => {
    try {
      const response = await fetch("/api/rooms/admin", {
        credentials: "include",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to fetch halls");
      }

      setError("");
      setRooms(data.rooms || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void (async () => {
      if (active) await loadRooms();
    })();
    return () => {
      active = false;
    };
  }, [isAdmin, loadRooms]);

  const filteredRooms = useMemo(() => {
    const search = searchTerm.toLowerCase().trim();
    return rooms.filter((room) => {
      const matchesSearch =
        !search ||
        room.name.toLowerCase().includes(search) ||
        room.code.toLowerCase().includes(search) ||
        (room.location || "").toLowerCase().includes(search) ||
        (room.description || "").toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && room.isActive) ||
        (statusFilter === "INACTIVE" && !room.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [rooms, searchTerm, statusFilter]);

  if (user && !isAdmin) {
    return <AccessRestricted requiredRole="Administrator" />;
  }

  function resetForm() {
    setFormData(emptyForm);
    setEditingRoomId(null);
  }

  async function handleSubmitRoom(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const capacity = Number(formData.capacity);
    if (!Number.isInteger(capacity) || capacity <= 0 || capacity > 10000) {
      setError("Capacity must be an integer between 1 and 10,000.");
      return;
    }

    const payload = {
      name: formData.name.trim(),
      code: formData.code.trim().toUpperCase(),
      description: formData.description.trim() || null,
      capacity,
      location: formData.location.trim() || null,
    };

    try {
      setSubmitting(true);
      const url = editingRoomId
        ? `/api/rooms/${editingRoomId}`
        : "/api/rooms";
      const method = editingRoomId ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            (editingRoomId ? "Failed to update hall" : "Failed to create hall")
        );
      }

      showToast({
        type: "success",
        title: editingRoomId ? "Hall updated" : "Hall created",
        description: payload.name,
      });
      resetForm();
      await loadRooms();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Operation failed";
      setError(msg);
      showToast({ type: "error", title: "Save failed", description: msg });
    } finally {
      setSubmitting(false);
    }
  }

  function handleStartEdit(room: Room) {
    setError("");
    setEditingRoomId(room.id);
    setFormData({
      name: room.name,
      code: room.code,
      description: room.description || "",
      capacity: String(room.capacity),
      location: room.location || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function confirmStatusChange() {
    if (!statusTarget) return;

    const { room, action } = statusTarget;
    setError("");
    setStatusUpdating(true);

    try {
      const endpoint =
        action === "DEACTIVATE"
          ? `/api/rooms/${room.id}/deactivate`
          : `/api/rooms/${room.id}/reactivate`;

      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update hall status");
      }

      showToast({
        type: "success",
        title:
          action === "DEACTIVATE"
            ? `${room.name} deactivated`
            : `${room.name} reactivated`,
      });
      setStatusTarget(null);
      await loadRooms();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to update hall status";
      setError(msg);
      showToast({ type: "error", title: "Status update failed", description: msg });
    } finally {
      setStatusUpdating(false);
    }
  }

  const activeCount = rooms.filter((room) => room.isActive).length;
  const inactiveCount = rooms.filter((room) => !room.isActive).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="Manage rooms"
        description="Configure Incubation Centre spaces, capacity limits, and booking status."
        actions={
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadRooms();
            }}
            disabled={loading}
            className="rf-btn rf-btn-secondary"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total rooms" value={rooms.length} icon={Building2} />
        <StatCard
          label="Active spaces"
          value={activeCount}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard label="Inactive" value={inactiveCount} icon={XCircle} />
      </div>

      {/* Create / Edit Form */}
      <section className="rf-card p-6">
        <div className="mb-5 border-b border-(--border) pb-3">
          <h2 className="text-base font-semibold text-(--text-primary)">
            {editingRoomId ? "Edit hall configuration" : "Add new space"}
          </h2>
          <p className="mt-0.5 text-xs text-(--text-secondary)">
            {editingRoomId
              ? "Modify capacity, code, or metadata for the selected room."
              : "Register a new bookable space in RoomFlow."}
          </p>
        </div>

        <form onSubmit={handleSubmitRoom} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="roomName" className="rf-label">
                Hall name <span className="text-(--danger-text)">*</span>
              </label>
              <input
                id="roomName"
                type="text"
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
              <label htmlFor="roomCode" className="rf-label">
                Hall code <span className="text-(--danger-text)">*</span>
              </label>
              <input
                id="roomCode"
                type="text"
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

            <div>
              <label htmlFor="roomCapacity" className="rf-label">
                Capacity (seats){" "}
                <span className="text-(--danger-text)">*</span>
              </label>
              <input
                id="roomCapacity"
                type="number"
                required
                min="1"
                max="10000"
                step="1"
                value={formData.capacity}
                onChange={(e) =>
                  setFormData({ ...formData, capacity: e.target.value })
                }
                placeholder="Enter seating capacity"
                className="rf-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="roomLocation" className="rf-label">
                Location
              </label>
              <input
                id="roomLocation"
                type="text"
                maxLength={200}
                value={formData.location}
                onChange={(e) =>
                  setFormData({ ...formData, location: e.target.value })
                }
                placeholder="e.g. Incubation Centre"
                className="rf-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="roomDescription" className="rf-label">
              Description
            </label>
            <textarea
              id="roomDescription"
              maxLength={1000}
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              placeholder="Describe room equipment, layout, or intended usage..."
              rows={3}
              className="rf-textarea"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-(--danger-border) bg-(--danger-bg) p-3 text-xs text-(--danger-text)"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={submitting}
              className="rf-btn rf-btn-primary"
            >
              {editingRoomId
                ? submitting
                  ? "Saving..."
                  : "Save changes"
                : submitting
                ? "Creating..."
                : "Create hall"}
            </button>

            {editingRoomId && (
              <button
                type="button"
                onClick={resetForm}
                className="rf-btn rf-btn-secondary"
              >
                Cancel edit
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Inventory Table */}
      <section className="rf-card overflow-hidden">
        <div className="border-b border-(--border) p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold text-(--text-primary)">
                Room inventory
              </h2>
              <p className="tabular-nums mt-0.5 text-xs text-(--text-secondary)">
                Showing {filteredRooms.length} of {rooms.length} spaces
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--text-secondary)"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search name, code, location..."
                  className="rf-input pl-9 sm:min-w-60"
                />
              </div>

              <select
                aria-label="Filter by hall status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rf-select sm:w-44"
              >
                <option value="ALL">All halls</option>
                <option value="ACTIVE">Active only</option>
                <option value="INACTIVE">Inactive only</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-6">
            <LoadingSkeleton rows={3} />
          </div>
        ) : filteredRooms.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No spaces found"
            description="Adjust your search query or status filter to see registered halls."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setStatusFilter("ALL");
                }}
                className="rf-btn rf-btn-secondary"
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <div className="rf-table-wrapper rounded-none border-0">
            <table className="rf-table">
              <thead>
                <tr>
                  <th>Hall</th>
                  <th>Code</th>
                  <th className="text-right">Capacity</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredRooms.map((room) => {
                  const profile = getHallProfile(room.name, room.code);
                  return (
                    <tr key={room.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Image
                            src={profile.image}
                            alt=""
                            width={56}
                            height={36}
                            unoptimized
                            className="h-9 w-14 shrink-0 rounded-md object-cover"
                          />
                          <div>
                            <p className="font-semibold text-(--text-primary)">
                              {room.name}
                            </p>
                            <p className="mt-0.5 max-w-xs truncate text-xs text-(--text-secondary)">
                              {room.description || "No description"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className="rounded bg-(--surface-elevated) px-2 py-0.5 font-mono text-xs text-(--text-primary)">
                          {room.code}
                        </span>
                      </td>

                      <td className="tabular-nums text-right font-semibold text-(--text-primary)">
                        {room.capacity}
                      </td>

                      <td className="text-(--text-secondary)">
                        {room.location || "Not specified"}
                      </td>

                      <td>
                        <span
                          className={`rf-badge ${
                            room.isActive
                              ? "rf-badge-approved"
                              : "rf-badge-cancelled"
                          }`}
                        >
                          {room.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(room)}
                            className="rounded-md border border-(--border) bg-(--surface) px-2.5 py-1 text-xs font-medium text-(--text-primary) hover:bg-(--surface-elevated)"
                          >
                            Edit
                          </button>
                          {room.isActive ? (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusTarget({ room, action: "DEACTIVATE" })
                              }
                              className="rounded-md border border-(--danger-border) bg-(--danger-bg) px-2.5 py-1 text-xs font-medium text-(--danger-text)"
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusTarget({ room, action: "REACTIVATE" })
                              }
                              className="rounded-md bg-(--primary) px-2.5 py-1 text-xs font-medium text-white hover:bg-(--primary-hover)"
                            >
                              Reactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={statusTarget !== null}
        title={
          statusTarget?.action === "DEACTIVATE"
            ? "Deactivate hall"
            : "Reactivate hall"
        }
        description={
          statusTarget?.action === "DEACTIVATE"
            ? `Deactivate ${statusTarget.room.name}? It will no longer appear for new bookings.`
            : `Reactivate ${statusTarget?.room.name} so users can book it again?`
        }
        confirmLabel={
          statusTarget?.action === "DEACTIVATE" ? "Deactivate" : "Reactivate"
        }
        variant={statusTarget?.action === "DEACTIVATE" ? "danger" : "primary"}
        loading={statusUpdating}
        onConfirm={confirmStatusChange}
        onCancel={() => {
          if (!statusUpdating) setStatusTarget(null);
        }}
      />
    </div>
  );
}
