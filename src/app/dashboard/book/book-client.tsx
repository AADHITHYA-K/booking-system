"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { useDashboardUser } from "@/components/dashboard-shell";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { RoomCard } from "@/components/ui/RoomCard";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { StatusBadge } from "@/components/status-badge";
import {
  BOOKING_POLICY,
  getISTParts,
  validateBookingWindow,
} from "@/lib/booking-policy";
import {
  formatDateLongIST,
  formatTimeIST,
  getHallProfile,
} from "@/lib/ui-config";

type Room = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  capacity: number;
  location: string | null;
};

type ExistingBooking = {
  id: string;
  purpose: string;
  startAt: string;
  endAt: string;
  status: string;
};

type CreatedBooking = {
  id: string;
  purpose: string;
  attendees: number;
  startAt: string;
  endAt: string;
  status: string;
};

const TIMELINE_SLOTS = Array.from({ length: 18 }, (_, index) => {
  const totalMinutes = 9 * 60 + index * 30;
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const value = `${String(hour).padStart(2, "0")}:${String(minute).padStart(
    2,
    "0",
  )}`;
  const hour12 = hour > 12 ? hour - 12 : hour;
  const period = hour >= 12 ? "PM" : "AM";
  const label = `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
  return { index, totalMinutes, value, label };
});

const TIME_SELECTION_INTERVAL_MINUTES = 15;
const OPENING_MINUTES = BOOKING_POLICY.openingHour * 60;
const CLOSING_MINUTES = BOOKING_POLICY.closingHour * 60;
const LATEST_START_MINUTES =
  CLOSING_MINUTES - BOOKING_POLICY.minDurationMinutes;
const FIRST_END_MINUTES =
  OPENING_MINUTES + BOOKING_POLICY.minDurationMinutes;

const START_TIME_OPTIONS = Array.from(
  {
    length:
      (LATEST_START_MINUTES - OPENING_MINUTES) /
        TIME_SELECTION_INTERVAL_MINUTES +
      1,
  },
  (_, index) => {
    const totalMinutes =
      OPENING_MINUTES + index * TIME_SELECTION_INTERVAL_MINUTES;
    return {
      value: `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(
        totalMinutes % 60,
      ).padStart(2, "0")}`,
      label: formatSlotLabel(totalMinutes),
      totalMinutes,
    };
  },
);
const END_TIME_OPTIONS = Array.from(
  {
    length:
      (CLOSING_MINUTES - FIRST_END_MINUTES) /
        TIME_SELECTION_INTERVAL_MINUTES +
      1,
  },
  (_, index) => {
    const totalMinutes =
      FIRST_END_MINUTES + index * TIME_SELECTION_INTERVAL_MINUTES;
    return {
      value: `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(
        totalMinutes % 60,
      ).padStart(2, "0")}`,
      label: formatSlotLabel(totalMinutes),
      totalMinutes,
    };
  },
);

function getTodayDateIST(): string {
  const parts = getISTParts(new Date());
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

function getMaxDateIST(): string {
  const d = new Date();
  d.setDate(d.getDate() + BOOKING_POLICY.maxAdvanceDays);
  const parts = getISTParts(d);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

function toISTDate(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00+05:30`);
}

function formatSlotLabel(totalMinutes: number): string {
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const hour12 = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
  const period = hour >= 12 ? "PM" : "AM";
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

function minutesToTimeStr(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function timeStrToMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function BookRoomContent() {
  const user = useDashboardUser();
  const { showToast } = useToast();
  const searchParams = useSearchParams();
  const initialRoomId = searchParams.get("roomId") || "";
  const initialDateParam = searchParams.get("date") || "";
  const initialStartParam = searchParams.get("start") || "";

  const [minDate] = useState(getTodayDateIST);
  const [maxDate] = useState(getMaxDateIST);

  const validInitialDate =
    /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam) &&
    initialDateParam >= minDate &&
    initialDateParam <= maxDate
      ? initialDateParam
      : minDate;

  const matchedStartSlot = START_TIME_OPTIONS.find(
    (s) => s.value === initialStartParam,
  );
  const defaultStart = matchedStartSlot ? matchedStartSlot.value : "10:00";
  const defaultEnd = matchedStartSlot
    ? minutesToTimeStr(Math.min(18 * 60, matchedStartSlot.totalMinutes + 60))
    : "11:00";

  const [step, setStep] = useState<1 | 2 | 3>(initialRoomId ? 2 : 1);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");

  const [minCapacityFilter, setMinCapacityFilter] = useState("");
  const [equipmentFilter, setEquipmentFilter] = useState("ALL");
  const [floorFilter, setFloorFilter] = useState("ALL");

  const [roomId, setRoomId] = useState(initialRoomId);
  const [selectedDate, setSelectedDate] = useState(validInitialDate);
  const [startTime, setStartTime] = useState(defaultStart);
  const [endTime, setEndTime] = useState(defaultEnd);

  const [availabilityByRoom, setAvailabilityByRoom] = useState<
    Record<string, ExistingBooking[]>
  >({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");

  const [dragState, setDragState] = useState<{
    roomId: string;
    anchorIndex: number;
    currentIndex: number;
  } | null>(null);
  const [conflictShake, setConflictShake] = useState(false);

  const [purpose, setPurpose] = useState("");
  const [description, setDescription] = useState("");
  const [attendees, setAttendees] = useState("10");
  const [touched, setTouched] = useState({
    purpose: false,
    attendees: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdBooking, setCreatedBooking] = useState<CreatedBooking | null>(
    null,
  );
  const [nowMs] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    async function loadRooms() {
      try {
        const res = await fetch("/api/rooms", { credentials: "include" });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || "Unable to load halls.");
        }
        if (active) {
          const loaded: Room[] = data.rooms || [];
          setRooms(loaded);
          if (initialRoomId && loaded.some((r) => r.id === initialRoomId)) {
            setRoomId(initialRoomId);
          } else if (loaded.length > 0 && !initialRoomId) {
            setRoomId(loaded[0].id);
          }
        }
      } catch (err) {
        if (active) {
          setRoomsError(
            err instanceof Error ? err.message : "Unable to load halls.",
          );
        }
      } finally {
        if (active) setRoomsLoading(false);
      }
    }
    loadRooms();
    return () => {
      active = false;
    };
  }, [initialRoomId]);

  const loadAllRoomsAvailability = useCallback(
    async (targetRooms: Room[], dateStr: string) => {
      if (targetRooms.length === 0 || !dateStr) return;
      try {
        setAvailabilityLoading(true);
        setAvailabilityError("");
        const results = await Promise.all(
          targetRooms.map(async (room) => {
            const res = await fetch(
              `/api/rooms/${room.id}/availability?date=${dateStr}`,
              { credentials: "include" },
            );
            const data = await res.json();
            if (!res.ok) {
              throw new Error(data.message || "Unable to load availability.");
            }
            return [
              room.id,
              (data.bookings || []) as ExistingBooking[],
            ] as const;
          }),
        );
        const map: Record<string, ExistingBooking[]> = {};
        for (const [id, bookings] of results) {
          map[id] = bookings;
        }
        setAvailabilityByRoom(map);
      } catch (err) {
        setAvailabilityError(
          err instanceof Error ? err.message : "Unable to check availability.",
        );
      } finally {
        setAvailabilityLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (rooms.length === 0 || !selectedDate) return;
    let active = true;
    void (async () => {
      if (active) await loadAllRoomsAvailability(rooms, selectedDate);
    })();
    return () => {
      active = false;
    };
  }, [rooms, selectedDate, loadAllRoomsAvailability]);

  const selectedRoom = rooms.find((r) => r.id === roomId) || null;

  const filteredRooms = useMemo(() => {
    const minCap = Number(minCapacityFilter) || 0;
    return rooms.filter((room) => {
      const profile = getHallProfile(room.name, room.code);
      if (minCap > 0 && room.capacity < minCap) return false;
      if (
        equipmentFilter !== "ALL" &&
        !profile.amenities.some((a) =>
          a.toLowerCase().includes(equipmentFilter.toLowerCase()),
        )
      ) {
        return false;
      }
      if (
        floorFilter !== "ALL" &&
        !profile.floor.toLowerCase().includes(floorFilter.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [equipmentFilter, floorFilter, minCapacityFilter, rooms]);

  const requestedStart = useMemo(
    () =>
      selectedDate && startTime ? toISTDate(selectedDate, startTime) : null,
    [selectedDate, startTime],
  );
  const requestedEnd = useMemo(
    () => (selectedDate && endTime ? toISTDate(selectedDate, endTime) : null),
    [selectedDate, endTime],
  );

  const getConflictsForRange = useCallback(
    (targetRoomId: string, start: Date, end: Date) => {
      const bookings = availabilityByRoom[targetRoomId] || [];
      const reqStartMs = start.getTime();
      const reqEndMs = end.getTime();

      return bookings.filter((b) => {
        const bStart = new Date(b.startAt).getTime();
        const bEnd = new Date(b.endAt).getTime();
        return reqStartMs < bEnd && reqEndMs > bStart;
      });
    },
    [availabilityByRoom],
  );

  const windowValidation = useMemo(() => {
    if (!requestedStart || !requestedEnd) {
      return {
        valid: false as const,
        message: "Select a valid date and time.",
      };
    }
    return validateBookingWindow(requestedStart, requestedEnd);
  }, [requestedStart, requestedEnd]);

  const activeConflicts = useMemo(() => {
    if (!roomId || !requestedStart || !requestedEnd) return [];
    if (requestedStart >= requestedEnd) return [];
    return getConflictsForRange(roomId, requestedStart, requestedEnd);
  }, [getConflictsForRange, requestedEnd, requestedStart, roomId]);

  const conflictMessage = useMemo(() => {
    if (activeConflicts.length === 0) return "";
    const approvedConflict = activeConflicts.some(
      (c) => c.status === "APPROVED",
    );
    if (approvedConflict) {
      return "This slot overlaps an approved booking.";
    }
    return "This slot overlaps a request awaiting approval.";
  }, [activeConflicts]);

  const nearestAlternatives = useMemo(() => {
    if (!selectedDate || !roomId) return [];
    if (windowValidation.valid && activeConflicts.length === 0) return [];

    const requestedDurationMin =
      requestedStart && requestedEnd && requestedEnd > requestedStart
        ? Math.min(
            BOOKING_POLICY.maxDurationMinutes,
            Math.max(
              BOOKING_POLICY.minDurationMinutes,
              Math.round(
                (requestedEnd.getTime() - requestedStart.getTime()) /
                  (1000 * 60),
              ),
            ),
          )
        : 60;

    const suggestions: {
      roomId: string;
      roomName: string;
      startTime: string;
      endTime: string;
      label: string;
    }[] = [];

    const candidateRooms = [
      ...(selectedRoom ? [selectedRoom] : []),
      ...rooms.filter((r) => r.id !== roomId),
    ];

    for (const room of candidateRooms) {
      for (let m = 9 * 60; m + requestedDurationMin <= 18 * 60; m += 30) {
        const sStr = minutesToTimeStr(m);
        const eStr = minutesToTimeStr(m + requestedDurationMin);
        const sDate = toISTDate(selectedDate, sStr);
        const eDate = toISTDate(selectedDate, eStr);

        const winCheck = validateBookingWindow(sDate, eDate, new Date(nowMs));
        if (!winCheck.valid) continue;

        const conflicts = getConflictsForRange(room.id, sDate, eDate);
        if (conflicts.length === 0) {
          suggestions.push({
            roomId: room.id,
            roomName: room.name,
            startTime: sStr,
            endTime: eStr,
            label: `${
              room.id === roomId ? "Same hall" : room.name
            } · ${formatSlotLabel(m)} – ${formatSlotLabel(
              m + requestedDurationMin,
            )}`,
          });
          if (suggestions.length >= 3) return suggestions;
          break;
        }
      }
    }

    return suggestions;
  }, [
    activeConflicts.length,
    getConflictsForRange,
    nowMs,
    requestedEnd,
    requestedStart,
    roomId,
    rooms,
    selectedDate,
    selectedRoom,
    windowValidation.valid,
  ]);

  function triggerConflictFeedback() {
    setConflictShake(true);
    setTimeout(() => setConflictShake(false), 300);
  }

  function applySlotFromTimeline(
    targetRoomId: string,
    startIdx: number,
    endIdx: number,
  ) {
    const low = Math.min(startIdx, endIdx);
    const high = Math.max(startIdx, endIdx);
    const maxSlots = BOOKING_POLICY.maxDurationMinutes / 30;
    const clampedHigh = Math.min(high, low + maxSlots - 1);

    const startSlot = TIMELINE_SLOTS[low];
    const endMinutes = TIMELINE_SLOTS[clampedHigh].totalMinutes + 30;
    const endStr = minutesToTimeStr(endMinutes);

    setRoomId(targetRoomId);
    setStartTime(startSlot.value);
    setEndTime(endStr);

    const sDate = toISTDate(selectedDate, startSlot.value);
    const eDate = toISTDate(selectedDate, endStr);
    const conflicts = getConflictsForRange(targetRoomId, sDate, eDate);
    const valid = validateBookingWindow(sDate, eDate);
    if (conflicts.length > 0 || !valid.valid) {
      triggerConflictFeedback();
    }
  }

  useEffect(() => {
    if (!dragState) return;
    const handleMouseUp = () => {
      applySlotFromTimeline(
        dragState.roomId,
        dragState.anchorIndex,
        dragState.currentIndex,
      );
      setDragState(null);
    };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragState, selectedDate]);

  const attendeeNum = Number(attendees);
  const purposeError =
    touched.purpose && !purpose.trim()
      ? "Enter a brief purpose for your booking."
      : purpose.trim().length > 200
        ? "Purpose cannot exceed 200 characters."
        : "";

  const attendeesError =
    touched.attendees && (!Number.isInteger(attendeeNum) || attendeeNum < 1)
      ? "Enter a valid number of attendees (minimum 1)."
      : selectedRoom && attendeeNum > selectedRoom.capacity
        ? `Maximum capacity for ${selectedRoom.name} is ${selectedRoom.capacity} seats.`
        : "";

  const missingRequirements: string[] = [];
  if (!selectedRoom) missingRequirements.push("a hall");
  if (!windowValidation.valid || activeConflicts.length > 0) {
    missingRequirements.push("a valid non-conflicting time slot");
  }
  if (!purpose.trim()) missingRequirements.push("booking purpose");
  if (
    !Number.isInteger(attendeeNum) ||
    attendeeNum < 1 ||
    (selectedRoom && attendeeNum > selectedRoom.capacity)
  ) {
    missingRequirements.push("valid attendee count");
  }

  const canSubmit =
    !submitting &&
    !availabilityLoading &&
    availabilityError === "" &&
    missingRequirements.length === 0;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTouched({ purpose: true, attendees: true });
    setSubmitError("");

    if (!canSubmit || !requestedStart || !requestedEnd || !selectedRoom) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          roomId: selectedRoom.id,
          purpose: purpose.trim(),
          description: description.trim() || undefined,
          attendees: attendeeNum,
          startAt: requestedStart.toISOString(),
          endAt: requestedEnd.toISOString(),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to submit booking request.");
      }

      setCreatedBooking(data.booking);
      showToast({
        type: "success",
        title: "Booking request submitted",
        description: `${selectedRoom.name} · Awaiting supervisor approval`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Booking submission failed.";
      setSubmitError(msg);
      showToast({
        type: "error",
        title: "Submission failed",
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (createdBooking && selectedRoom) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <div className="rf-card overflow-hidden p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-(--success-border) bg-(--success-bg) text-(--success-text)">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="font-heading mt-4 text-xl font-bold text-(--text-primary)">
            Booking request submitted
          </h1>
          <p className="mt-1.5 text-sm text-(--text-secondary)">
            Your request has been queued for supervisor review and added to My
            bookings.
          </p>

          <div className="mt-6 rounded-lg border border-(--border) bg-(--surface-elevated) p-5 text-left text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--border) pb-3">
              <div>
                <p className="text-xs text-(--text-secondary)">Purpose</p>
                <p className="text-sm font-semibold text-(--text-primary)">
                  {createdBooking.purpose}
                </p>
              </div>
              <StatusBadge status={createdBooking.status} />
            </div>

            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-(--text-secondary)">Space</dt>
                <dd className="font-semibold text-(--text-primary)">
                  {selectedRoom.name}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-(--text-secondary)">Attendees</dt>
                <dd className="tabular-nums font-semibold text-(--text-primary)">
                  {createdBooking.attendees} / {selectedRoom.capacity}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-(--text-secondary)">Date</dt>
                <dd className="font-semibold text-(--text-primary)">
                  {formatDateLongIST(createdBooking.startAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-(--text-secondary)">Time</dt>
                <dd className="tabular-nums font-semibold text-(--text-primary)">
                  {formatTimeIST(createdBooking.startAt)} –{" "}
                  {formatTimeIST(createdBooking.endAt)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/dashboard/bookings" className="rf-btn rf-btn-primary">
              View in My bookings
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedBooking(null);
                setPurpose("");
                setDescription("");
                setStep(1);
                loadAllRoomsAvailability(rooms, selectedDate);
              }}
              className="rf-btn rf-btn-secondary"
            >
              Book another room
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <PageHeader
        title={
          step === 1
            ? "Choose a space"
            : step === 2
              ? "Select date and time"
              : "Review request"
        }
        description={`Step ${step} of 3 · ${
          step === 1
            ? "Compare active halls by capacity or equipment."
            : step === 2
              ? "Click or drag across 30-minute intervals on the availability timeline."
              : "Confirm event parameters before queuing for supervisor approval."
        }`}
        actions={
          <nav aria-label="Booking steps" className="flex flex-wrap gap-1.5">
            {(
              [
                { num: 1, label: "1. Choose hall" },
                { num: 2, label: "2. Date & time" },
                { num: 3, label: "3. Review" },
              ] as const
            ).map((item) => {
              const active = step === item.num;
              const reachable =
                item.num === 1 ||
                (item.num === 2 && Boolean(roomId)) ||
                (item.num === 3 &&
                  Boolean(roomId) &&
                  windowValidation.valid &&
                  activeConflicts.length === 0);

              return (
                <button
                  key={item.num}
                  type="button"
                  disabled={!reachable}
                  onClick={() => setStep(item.num)}
                  className={`h-8 rounded-lg border px-3 text-xs font-medium transition ${
                    active
                      ? "border-(--primary) bg-(--primary) text-white"
                      : reachable
                        ? "border-(--border) bg-(--surface) text-(--text-primary) hover:bg-(--surface-elevated)"
                        : "border-(--border) bg-(--surface-elevated) text-(--text-secondary) opacity-60"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        }
      />

      {roomsError && (
        <div
          role="alert"
          className="rounded-lg border border-(--danger-border) bg-(--danger-bg) p-4 text-sm text-(--danger-text)"
        >
          {roomsError}
        </div>
      )}

      {/* STEP 1 — CHOOSE A HALL */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="rf-card grid gap-4 p-4 sm:grid-cols-3">
            <div>
              <label htmlFor="minCap" className="rf-label">
                Minimum capacity
              </label>
              <select
                id="minCap"
                value={minCapacityFilter}
                onChange={(e) => setMinCapacityFilter(e.target.value)}
                className="rf-select"
              >
                <option value="">Any capacity</option>
                <option value="15">15+ seats</option>
                <option value="25">25+ seats</option>
                <option value="40">40+ seats</option>
              </select>
            </div>

            <div>
              <label htmlFor="equipFilter" className="rf-label">
                Equipment
              </label>
              <select
                id="equipFilter"
                value={equipmentFilter}
                onChange={(e) => setEquipmentFilter(e.target.value)}
                className="rf-select"
              >
                <option value="ALL">All equipment</option>
                <option value="Projector">Projector</option>
                <option value="Display">Smart Display</option>
                <option value="Whiteboard">Whiteboard</option>
                <option value="Stage">Stage</option>
                <option value="AC">Air Conditioning</option>
              </select>
            </div>

            <div>
              <label htmlFor="floorFilter" className="rf-label">
                Floor / Wing
              </label>
              <select
                id="floorFilter"
                value={floorFilter}
                onChange={(e) => setFloorFilter(e.target.value)}
                className="rf-select"
              >
                <option value="ALL">All floors</option>
                <option value="Ground">Ground Floor</option>
                <option value="First">First Floor</option>
              </select>
            </div>
          </div>

          {roomsLoading ? (
            <LoadingSkeleton rows={3} />
          ) : filteredRooms.length === 0 ? (
            <div className="rf-card p-10 text-center">
              <p className="font-semibold text-(--text-primary)">
                No halls match your filters
              </p>
              <button
                type="button"
                onClick={() => {
                  setMinCapacityFilter("");
                  setEquipmentFilter("ALL");
                  setFloorFilter("ALL");
                }}
                className="rf-btn rf-btn-secondary mt-4"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {filteredRooms.map((room) => {
                const selected = room.id === roomId;
                const todayBookings = availabilityByRoom[room.id] || [];
                const isBusy = todayBookings.length >= 6;
                const statusLabel =
                  todayBookings.length === 0
                    ? "Open all day"
                    : `${todayBookings.length} booking${
                        todayBookings.length === 1 ? "" : "s"
                      } on ${selectedDate}`;

                return (
                  <RoomCard
                    key={room.id}
                    room={room}
                    selected={selected}
                    availabilityLabel={statusLabel}
                    availabilityTone={isBusy ? "warning" : "success"}
                    footerSlot={
                      <button
                        type="button"
                        onClick={() => {
                          setRoomId(room.id);
                          setStep(2);
                        }}
                        className={`rf-btn w-full ${
                          selected ? "rf-btn-primary" : "rf-btn-secondary"
                        }`}
                      >
                        <span>
                          {selected
                            ? "Selected · Continue"
                            : "Select hall & continue"}
                        </span>
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    }
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* STEP 2 — SELECT DATE AND TIME */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="rf-card grid gap-4 p-4 md:grid-cols-4">
            <div>
              <label htmlFor="bookingDate" className="rf-label">
                Date
              </label>
              <input
                id="bookingDate"
                type="date"
                min={minDate}
                max={maxDate}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rf-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="hallSelector" className="rf-label">
                Selected hall
              </label>
              <select
                id="hallSelector"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="rf-select"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.capacity} seats)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="startTimeSelect" className="rf-label">
                Start time (IST)
              </label>
              <select
                id="startTimeSelect"
                value={startTime}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartTime(nextStart);
                  const minEndMinutes =
                    timeStrToMinutes(nextStart) +
                    BOOKING_POLICY.minDurationMinutes;
                  if (timeStrToMinutes(endTime) < minEndMinutes) {
                    setEndTime(minutesToTimeStr(minEndMinutes));
                  }
                }}
                className="rf-select tabular-nums"
              >
                {START_TIME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="endTimeSelect" className="rf-label">
                End time (IST)
              </label>
              <select
                id="endTimeSelect"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="rf-select tabular-nums"
              >
                {END_TIME_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    disabled={
                      opt.totalMinutes <
                      timeStrToMinutes(startTime) +
                        BOOKING_POLICY.minDurationMinutes
                    }
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <section className="rf-card overflow-hidden p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-(--text-primary)">
                  Three-hall availability timeline
                </h2>
                <p className="mt-0.5 text-xs text-(--text-secondary)">
                  Click or drag across 30-minute intervals, or use the time
                  selectors for :15 and :45 times.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-(--text-secondary)">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded border border-(--border) bg-(--surface-elevated)" />
                  Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-(--primary)" />
                  Selected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-emerald-500" />
                  Confirmed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-amber-500" />
                  Pending
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-slate-300 dark:bg-slate-700" />
                  Past
                </span>
              </div>
            </div>

            {availabilityLoading ? (
              <div className="py-12 text-center text-xs text-(--text-secondary)">
                Checking availability across all halls...
              </div>
            ) : availabilityError ? (
              <div className="rounded-lg border border-(--danger-border) bg-(--danger-bg) p-4 text-xs text-(--danger-text)">
                {availabilityError}
              </div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="min-w-190">
                  <div className="grid grid-cols-[180px_1fr] items-center border-b border-(--border) pb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-(--text-secondary)">
                      Space
                    </span>
                    <div className="tabular-nums grid grid-cols-9 text-[11px] font-medium text-(--text-secondary)">
                      {[
                        "9 AM",
                        "10 AM",
                        "11 AM",
                        "12 PM",
                        "1 PM",
                        "2 PM",
                        "3 PM",
                        "4 PM",
                        "5 PM",
                      ].map((hourLabel) => (
                        <div key={hourLabel} className="pl-1">
                          {hourLabel}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="divide-y divide-(--border)">
                    {rooms.map((room) => {
                      const roomBookings = availabilityByRoom[room.id] || [];
                      const isRowSelected = room.id === roomId;
                      const profile = getHallProfile(room.name, room.code);

                      return (
                        <div
                          key={room.id}
                          className={`grid grid-cols-[180px_1fr] items-center py-3 transition ${
                            isRowSelected
                              ? "bg-(--surface-elevated)/70"
                              : "bg-(--surface)"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setRoomId(room.id)}
                            className="pr-3 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: profile.accentHex }}
                              />
                              <span className="truncate text-sm font-semibold text-(--text-primary)">
                                {room.name}
                              </span>
                            </div>
                            <span className="tabular-nums pl-4 text-[11px] text-(--text-secondary)">
                              {room.capacity} seats
                            </span>
                          </button>

                          <div
                            className="grid gap-1"
                            style={{
                              gridTemplateColumns: "repeat(18, minmax(0, 1fr))",
                            }}
                          >
                            {TIMELINE_SLOTS.map((slot) => {
                              const slotStart = toISTDate(
                                selectedDate,
                                slot.value,
                              );
                              const slotEnd = new Date(
                                slotStart.getTime() + 30 * 60 * 1000,
                              );
                              const isPast = slotStart.getTime() <= nowMs;

                              const directBooking = roomBookings.find((b) => {
                                const bs = new Date(b.startAt).getTime();
                                const be = new Date(b.endAt).getTime();
                                return (
                                  slotStart.getTime() < be &&
                                  slotEnd.getTime() > bs
                                );
                              });

                              const isDraggingHere =
                                dragState &&
                                dragState.roomId === room.id &&
                                slot.index >=
                                  Math.min(
                                    dragState.anchorIndex,
                                    dragState.currentIndex,
                                  ) &&
                                slot.index <=
                                  Math.max(
                                    dragState.anchorIndex,
                                    dragState.currentIndex,
                                  );

                              const isSelectedCell =
                                isRowSelected &&
                                requestedStart &&
                                requestedEnd &&
                                slotStart.getTime() <
                                  requestedEnd.getTime() &&
                                slotEnd.getTime() >
                                  requestedStart.getTime();

                              let cellClass =
                                "border border-(--border) bg-(--surface-elevated) hover:border-(--primary) hover:bg-(--primary-soft)";
                              let title = `${room.name} · ${slot.label} (Available)`;

                              if (directBooking) {
                                if (directBooking.status === "APPROVED") {
                                  cellClass =
                                    "border-emerald-600 bg-emerald-500 text-white";
                                  title = `${room.name} · ${slot.label} (Confirmed: ${directBooking.purpose})`;
                                } else {
                                  cellClass =
                                    "border-amber-600 bg-amber-500 text-white";
                                  title = `${room.name} · ${slot.label} (Pending: ${directBooking.purpose})`;
                                }
                              } else if (isPast) {
                                cellClass =
                                  "border-(--border) bg-slate-200/70 opacity-55 dark:bg-slate-800/70";
                                title = `${slot.label} (Past slot)`;
                              } else if (isDraggingHere || isSelectedCell) {
                                cellClass =
                                  "border-(--primary) bg-(--primary) text-white";
                                title = `${room.name} · ${slot.label} (Selected)`;
                              }

                              return (
                                <button
                                  key={slot.value}
                                  type="button"
                                  title={title}
                                  aria-label={title}
                                  onMouseDown={() => {
                                    setDragState({
                                      roomId: room.id,
                                      anchorIndex: slot.index,
                                      currentIndex: slot.index,
                                    });
                                  }}
                                  onMouseEnter={() => {
                                    if (
                                      dragState &&
                                      dragState.roomId === room.id
                                    ) {
                                      setDragState({
                                        ...dragState,
                                        currentIndex: slot.index,
                                      });
                                    }
                                  }}
                                  onClick={() => {
                                    if (!dragState) {
                                      const endIdx = Math.min(
                                        TIMELINE_SLOTS.length - 1,
                                        slot.index + 1,
                                      );
                                      applySlotFromTimeline(
                                        room.id,
                                        slot.index,
                                        endIdx,
                                      );
                                    }
                                  }}
                                  className={`h-10 rounded-md transition-colors duration-150 ${cellClass}`}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {(conflictMessage || !windowValidation.valid) && (
            <div
              role="alert"
              className={`rounded-lg border border-(--danger-border) bg-(--danger-bg) p-4 ${
                conflictShake ? "rf-conflict-shake" : ""
              }`}
            >
              <p className="text-sm font-semibold text-(--danger-text)">
                {conflictMessage ||
                  (!windowValidation.valid ? windowValidation.message : "")}
              </p>

              {nearestAlternatives.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-(--text-primary)">
                    Nearest available alternatives:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {nearestAlternatives.map((alt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setRoomId(alt.roomId);
                          setStartTime(alt.startTime);
                          setEndTime(alt.endTime);
                        }}
                        className="rounded-lg border border-(--border) bg-(--surface) px-3 py-1.5 text-xs font-medium text-(--primary) transition hover:border-(--primary)"
                      >
                        {alt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {windowValidation.valid && activeConflicts.length === 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-(--success-border) bg-(--success-bg) px-4 py-3 text-xs font-medium text-(--success-text)">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Available: {selectedRoom?.name} ·{" "}
                {formatDateLongIST(requestedStart!)} ·{" "}
                <span className="tabular-nums">
                  {formatTimeIST(requestedStart!)} –{" "}
                  {formatTimeIST(requestedEnd!)}
                </span>
              </span>
            </div>
          )}

          <div className="rf-card grid gap-3 bg-(--surface-elevated) p-4 text-xs text-(--text-secondary) sm:grid-cols-3">
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-(--text-primary)">Duration:</strong> 30
                mins – 3 hours
              </span>
            </p>
            <p>
              <strong className="text-(--text-primary)">Advance notice:</strong>{" "}
              Up to {BOOKING_POLICY.maxAdvanceDays} days
            </p>
            <p>
              <strong className="text-(--text-primary)">Approval:</strong>{" "}
              Supervisor confirmation required
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rf-btn rf-btn-secondary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to spaces</span>
            </button>

            <button
              type="button"
              disabled={
                !windowValidation.valid ||
                activeConflicts.length > 0 ||
                !selectedRoom
              }
              onClick={() => setStep(3)}
              className="rf-btn rf-btn-primary"
            >
              <span>Continue to review</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 — REVIEW REQUEST */}
      {step === 3 && (
        <form onSubmit={handleSubmit}>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="rf-card space-y-5 p-6">
              <div>
                <h2 className="text-base font-semibold text-(--text-primary)">
                  Event details
                </h2>
                <p className="mt-0.5 text-xs text-(--text-secondary)">
                  Provide accurate details for fast supervisor review.
                </p>
              </div>

              <div>
                <label htmlFor="purpose" className="rf-label">
                  Purpose <span className="text-(--danger-text)">*</span>
                </label>
                <input
                  id="purpose"
                  required
                  maxLength={200}
                  value={purpose}
                  onBlur={() => setTouched((t) => ({ ...t, purpose: true }))}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Startup pitch review, AI Workshop"
                  className={`rf-input ${purposeError ? "border-red-500" : ""}`}
                />
                {purposeError && (
                  <p className="mt-1.5 text-xs font-medium text-(--danger-text)">
                    {purposeError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="attendees" className="rf-label">
                  Expected attendees{" "}
                  <span className="text-(--danger-text)">*</span>
                </label>
                <input
                  id="attendees"
                  type="number"
                  required
                  min={1}
                  max={selectedRoom?.capacity || 500}
                  step={1}
                  value={attendees}
                  onBlur={() => setTouched((t) => ({ ...t, attendees: true }))}
                  onChange={(e) => setAttendees(e.target.value)}
                  className={`rf-input tabular-nums ${
                    attendeesError ? "border-red-500" : ""
                  }`}
                />
                <p
                  className={`mt-1.5 text-xs ${
                    attendeesError
                      ? "font-medium text-(--danger-text)"
                      : "text-(--text-secondary)"
                  }`}
                >
                  {attendeesError ||
                    `Capacity limit: ${selectedRoom?.capacity ?? "—"} seats`}
                </p>
              </div>

              <div>
                <label htmlFor="description" className="rf-label">
                  Agenda &amp; equipment notes (optional)
                </label>
                <textarea
                  id="description"
                  rows={4}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Include audio/projector requirements or agenda summary..."
                  className="rf-textarea"
                />
                <p className="tabular-nums mt-1 text-right text-xs text-(--text-secondary)">
                  {description.length}/2000
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-(--danger-border) bg-(--danger-bg) p-3.5 text-xs text-(--danger-text)"
                >
                  {submitError}
                </div>
              )}

              <div className="border-t border-(--border) pt-4">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rf-btn rf-btn-secondary"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Change date &amp; time</span>
                </button>
              </div>
            </div>

            <aside className="xl:sticky xl:top-24 xl:self-start">
              <div className="rf-card overflow-hidden">
                <div className="border-b border-(--border) bg-(--surface-elevated) px-5 py-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-(--text-secondary)">
                    Booking summary
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-(--text-primary)">
                    {selectedRoom?.name || "Select a hall"}
                  </h2>
                </div>

                <div className="space-y-3.5 p-5 text-xs">
                  <div className="flex justify-between gap-4">
                    <span className="text-(--text-secondary)">Space</span>
                    <span className="font-semibold text-(--text-primary)">
                      {selectedRoom?.name || "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-(--text-secondary)">Date</span>
                    <span className="text-right font-medium text-(--text-primary)">
                      {requestedStart ? formatDateLongIST(requestedStart) : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-(--text-secondary)">Time</span>
                    <span className="tabular-nums font-medium text-(--text-primary)">
                      {requestedStart && requestedEnd
                        ? `${formatTimeIST(requestedStart)} – ${formatTimeIST(
                            requestedEnd,
                          )}`
                        : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-(--text-secondary)">Attendees</span>
                    <span className="tabular-nums font-medium text-(--text-primary)">
                      {attendees || 0} / {selectedRoom?.capacity ?? "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-(--text-secondary)">Organizer</span>
                    <span className="truncate font-medium text-(--text-primary)">
                      {user?.name || "You"}
                    </span>
                  </div>

                  <div className="border-t border-(--border) pt-3">
                    <span className="text-(--text-secondary)">Purpose</span>
                    <p className="mt-1 break-words font-medium text-(--text-primary)">
                      {purpose.trim() || "Not entered yet"}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-(--border) pt-3">
                    <span className="text-(--text-secondary)">
                      Initial status
                    </span>
                    <StatusBadge status="PENDING" />
                  </div>

                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="rf-btn rf-btn-primary mt-2 w-full"
                  >
                    {submitting ? "Submitting request..." : "Request booking"}
                  </button>

                  {missingRequirements.length > 0 && (
                    <p className="text-[11px] text-(--text-secondary)">
                      Required: {missingRequirements.join(", ")}.
                    </p>
                  )}
                </div>
              </div>
            </aside>
          </div>
        </form>
      )}
    </div>
  );
}

export default function BookRoomClient() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl pb-10">
          <LoadingSkeleton rows={4} />
        </div>
      }
    >
      <BookRoomContent />
    </Suspense>
  );
}
