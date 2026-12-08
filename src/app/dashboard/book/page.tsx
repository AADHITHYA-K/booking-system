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
import {
  notifyNotificationsUpdated,
  useDashboardUser,
} from "@/components/dashboard-shell";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { RoomCard } from "@/components/ui/RoomCard";
import { ClockTimePicker } from "@/components/ui/ClockTimePicker";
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
import {
  getClientCache,
  invalidateClientCache,
  setClientCache,
} from "@/lib/client-cache";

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
    "0"
  )}`;
  const hour12 = hour > 12 ? hour - 12 : hour;
  const period = hour >= 12 ? "PM" : "AM";
  const label = `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
  return { index, totalMinutes, value, label };
});

const START_TIME_OPTIONS = TIMELINE_SLOTS;

function timeStrToMinutes(timeStr: string): number {
  const [hStr, mStr] = timeStr.split(":");
  return Number(hStr) * 60 + Number(mStr);
}

function getTodayDateIST(): string {
  const parts = getISTParts(new Date());
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day
  ).padStart(2, "0")}`;
}

function getMaxDateIST(): string {
  const d = new Date();
  d.setDate(d.getDate() + BOOKING_POLICY.maxAdvanceDays);
  const parts = getISTParts(d);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day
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

function getISTMinutesFromDate(input: Date | string): number {
  const p = getISTParts(typeof input === "string" ? new Date(input) : input);
  return p.hour * 60 + p.minute;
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
    (s) => s.value === initialStartParam
  );
  const defaultStart = matchedStartSlot ? matchedStartSlot.value : "10:00";
  const defaultEnd = matchedStartSlot
    ? minutesToTimeStr(Math.min(18 * 60, matchedStartSlot.totalMinutes + 60))
    : "11:00";

  const [step, setStep] = useState<1 | 2 | 3>(initialRoomId ? 2 : 1);
  const [rooms, setRooms] = useState<Room[]>(
    () => getClientCache<Room[]>("book:rooms") ?? []
  );
  const [roomsLoading, setRoomsLoading] = useState(
    () => !getClientCache("book:rooms")
  );
  const [roomsError, setRoomsError] = useState("");

  const [roomId, setRoomId] = useState(() => {
    if (initialRoomId) return initialRoomId;
    const cached = getClientCache<Room[]>("book:rooms");
    return cached && cached.length > 0 ? cached[0].id : "";
  });
  const [selectedDate, setSelectedDate] = useState(validInitialDate);
  const [startTime, setStartTime] = useState(defaultStart);
  const [endTime, setEndTime] = useState(defaultEnd);

  const [availabilityByRoom, setAvailabilityByRoom] = useState<
    Record<string, ExistingBooking[]>
  >(
    () =>
      getClientCache<Record<string, ExistingBooking[]>>(
        `book:cal:${validInitialDate}`
      ) ?? {}
  );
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
    null
  );
  const [nowMs] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    async function loadRooms() {
      try {
        const res = await fetch("/api/rooms", { credentials: "include" });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || "Unable to load rooms.");
        }
        if (active) {
          const loaded: Room[] = data.rooms || [];
          setRooms(loaded);
          setClientCache("book:rooms", loaded);
          if (initialRoomId && loaded.some((r) => r.id === initialRoomId)) {
            setRoomId(initialRoomId);
          } else if (loaded.length > 0 && !initialRoomId) {
            setRoomId((prev) => prev || loaded[0].id);
          }
        }
      } catch (err) {
        if (active) {
          setRoomsError(
            err instanceof Error ? err.message : "Unable to load rooms."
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

  const loadAllRoomsAvailability = useCallback(async (dateStr: string) => {
    if (!dateStr) return;
    try {
      const cached = getClientCache<Record<string, ExistingBooking[]>>(
        `book:cal:${dateStr}`
      );
      if (cached) {
        setAvailabilityByRoom(cached);
      } else {
        setAvailabilityLoading(true);
      }
      setAvailabilityError("");

      const res = await fetch(
        `/api/bookings/calendar?start=${dateStr}&end=${dateStr}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Unable to load availability.");
      }

      const map: Record<string, ExistingBooking[]> = {};
      const list: Array<
        ExistingBooking & { roomId?: string; room?: { id: string } }
      > = Array.isArray(data.bookings) ? data.bookings : [];

      for (const b of list) {
        if (b.status !== "APPROVED" && b.status !== "PENDING") continue;
        const rId = b.room?.id || b.roomId;
        if (!rId) continue;
        if (!map[rId]) map[rId] = [];
        map[rId].push(b);
      }

      setAvailabilityByRoom(map);
      setClientCache(`book:cal:${dateStr}`, map);
    } catch (err) {
      setAvailabilityError(
        err instanceof Error ? err.message : "Unable to check availability."
      );
    } finally {
      setAvailabilityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedDate) return;
    let active = true;
    void (async () => {
      if (active) await loadAllRoomsAvailability(selectedDate);
    })();
    return () => {
      active = false;
    };
  }, [selectedDate, loadAllRoomsAvailability]);

  const selectedRoom = rooms.find((r) => r.id === roomId) || null;

  const requestedStart = useMemo(
    () => (selectedDate && startTime ? toISTDate(selectedDate, startTime) : null),
    [selectedDate, startTime]
  );
  const requestedEnd = useMemo(
    () => (selectedDate && endTime ? toISTDate(selectedDate, endTime) : null),
    [selectedDate, endTime]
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
    [availabilityByRoom]
  );

  const windowValidation = useMemo(() => {
    if (!requestedStart || !requestedEnd) {
      return { valid: false as const, message: "Select a valid date and time." };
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
    return "This slot overlaps an existing booking.";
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
              (1000 * 60)
            )
          )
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
            label: `${room.id === roomId ? "Same hall" : room.name
              } · ${formatSlotLabel(m)} – ${formatSlotLabel(
                m + requestedDurationMin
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
    endIdx: number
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
        dragState.currentIndex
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
        throw new Error(data.message || "Unable to create booking.");
      }

      setCreatedBooking(data.booking);
      invalidateClientCache();
      notifyNotificationsUpdated();
      showToast({
        type: "success",
        title: "Booking confirmed",
        description: `${selectedRoom.name} booked immediately`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Booking creation failed.";
      setSubmitError(msg);
      showToast({
        type: "error",
        title: "Booking failed",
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
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-text)]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
            Booking confirmed
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Your reservation is confirmed immediately and added to All Bookings
            and the schedule.
          </p>

          <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-5 text-left text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Purpose
                </p>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {createdBooking.purpose}
                </p>
              </div>
              <StatusBadge status={createdBooking.status} />
            </div>

            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Hall</dt>
                <dd className="font-semibold text-[var(--text-primary)]">
                  {selectedRoom.name}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">
                  Attendees
                </dt>
                <dd className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {createdBooking.attendees} / {selectedRoom.capacity}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Date</dt>
                <dd className="font-semibold text-[var(--text-primary)]">
                  {formatDateLongIST(createdBooking.startAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Time</dt>
                <dd className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {formatTimeIST(createdBooking.startAt)} –{" "}
                  {formatTimeIST(createdBooking.endAt)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/dashboard/bookings" className="rf-btn rf-btn-primary">
              View in All Bookings
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedBooking(null);
                setPurpose("");
                setDescription("");
                setStep(1);
                loadAllRoomsAvailability(selectedDate);
              }}
              className="rf-btn rf-btn-secondary"
            >
              Book another hall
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
            ? "Choose a hall"
            : step === 2
              ? "Select date and time"
              : "Confirm booking"
        }
        description={`Step ${step} of 3 · ${step === 1
            ? "Filter active halls by capacity or equipment."
            : step === 2
              ? "Click or drag across 30-minute slots on the live timeline."
              : "Review details and confirm immediately with zero approval delay."
          }`}
        actions={
          <nav aria-label="Booking steps" className="flex flex-wrap gap-1.5">
            {(
              [
                { num: 1, label: "1. Choose hall" },
                { num: 2, label: "2. Date & time" },
                { num: 3, label: "3. Confirm" },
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
                  className={`h-8 rounded-lg border px-3 text-xs font-medium transition ${active
                      ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                      : reachable
                        ? "border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] opacity-60"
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
          className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger-text)]"
        >
          {roomsError}
        </div>
      )}

      {/* STEP 1 — CHOOSE A HALL */}
      {step === 1 && (
        <div className="space-y-6">
          {roomsLoading ? (
            <LoadingSkeleton rows={3} />
          ) : rooms.length === 0 ? (
            <div className="rf-card p-10 text-center">
              <p className="font-semibold text-[var(--text-primary)]">
                No active halls available
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {rooms.map((room) => {
                const selected = room.id === roomId;
                const todayBookings = availabilityByRoom[room.id] || [];
                const isBusy = todayBookings.length >= 6;
                const statusLabel =
                  todayBookings.length === 0
                    ? "Open all day"
                    : `${todayBookings.length} booking${todayBookings.length === 1 ? "" : "s"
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
                        className={`rf-btn w-full ${selected ? "rf-btn-primary" : "rf-btn-secondary"
                          }`}
                      >
                        <span>
                          {selected
                            ? "Selected · Continue"
                            : "Select hall & continue"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
              <ClockTimePicker
                id="startTimeSelect"
                title="Select start time"
                ariaLabel="Select event start time"
                value={startTime}
                minTime="09:00"
                maxTime="17:30"
                onChange={(nextStart) => {
                  setStartTime(nextStart);
                  if (endTime <= nextStart) {
                    const nextMin = Math.min(
                      18 * 60,
                      timeStrToMinutes(nextStart) + 60
                    );
                    setEndTime(minutesToTimeStr(nextMin));
                  }
                }}
              />
            </div>

            <div>
              <label htmlFor="endTimeSelect" className="rf-label">
                End time (IST)
              </label>
              <ClockTimePicker
                id="endTimeSelect"
                title="Select end time"
                ariaLabel="Select event end time"
                value={endTime}
                minTime={minutesToTimeStr(
                  Math.min(18 * 60, timeStrToMinutes(startTime) + 30)
                )}
                maxTime="18:00"
                onChange={(nextEnd) => setEndTime(nextEnd)}
              />
            </div>
          </div>

          <section className="rf-card overflow-hidden p-5">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Live hall availability timeline
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Click or drag along any hall track to select your window.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-[var(--border)] bg-[var(--surface-elevated)]" />
                  Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[var(--primary)]" />
                  Selected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-[var(--success-border)] bg-[var(--success-bg)]" />
                  Booked
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-400/25 dark:bg-slate-700/60" />
                  Past
                </span>
              </div>
            </div>

            {availabilityLoading ? (
              <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
                Checking availability across halls...
              </div>
            ) : availabilityError ? (
              <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-xs text-[var(--danger-text)]">
                {availabilityError}
              </div>
            ) : (
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[740px]">
                  <div className="grid grid-cols-[190px_1fr] items-center border-b border-[var(--border)] pb-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Hall
                    </span>
                    <div className="tabular-nums grid grid-cols-9 text-[11px] font-medium text-[var(--text-secondary)]">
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
                        <div key={hourLabel} className="pl-1.5">
                          {hourLabel}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {rooms.map((room) => {
                      const roomBookings = availabilityByRoom[room.id] || [];
                      const isRowSelected = room.id === roomId;
                      const profile = getHallProfile(room.name, room.code);

                      const dayStartMin = 9 * 60;
                      const dayEndMin = 18 * 60;
                      const dayTotalMin = dayEndMin - dayStartMin;

                      const nowMin = getISTMinutesFromDate(new Date(nowMs));
                      const pastPct =
                        selectedDate < minDate
                          ? 100
                          : selectedDate === minDate
                            ? Math.max(
                              0,
                              Math.min(
                                100,
                                ((nowMin - dayStartMin) / dayTotalMin) * 100
                              )
                            )
                            : 0;

                      let selStartMin: number | null = null;
                      let selEndMin: number | null = null;
                      if (dragState && dragState.roomId === room.id) {
                        const low = Math.min(
                          dragState.anchorIndex,
                          dragState.currentIndex
                        );
                        const high = Math.max(
                          dragState.anchorIndex,
                          dragState.currentIndex
                        );
                        selStartMin = TIMELINE_SLOTS[low].totalMinutes;
                        selEndMin = TIMELINE_SLOTS[high].totalMinutes + 30;
                      } else if (isRowSelected && startTime && endTime) {
                        selStartMin = timeStrToMinutes(startTime);
                        selEndMin = timeStrToMinutes(endTime);
                      }

                      const hasValidSelection =
                        selStartMin !== null &&
                        selEndMin !== null &&
                        selEndMin > selStartMin;
                      const clampedSelStart = hasValidSelection
                        ? Math.max(dayStartMin, selStartMin!)
                        : 0;
                      const clampedSelEnd = hasValidSelection
                        ? Math.min(dayEndMin, selEndMin!)
                        : 0;
                      const showSelectedBar =
                        hasValidSelection && clampedSelEnd > clampedSelStart;
                      const selLeftPct =
                        ((clampedSelStart - dayStartMin) / dayTotalMin) * 100;
                      const selWidthPct =
                        ((clampedSelEnd - clampedSelStart) / dayTotalMin) * 100;
                      const selHasConflict =
                        isRowSelected && !dragState && activeConflicts.length > 0;

                      return (
                        <div
                          key={room.id}
                          className={`grid grid-cols-[190px_1fr] items-center py-3 transition-colors ${isRowSelected
                              ? "bg-[var(--surface-elevated)]/45"
                              : ""
                            }`}
                        >
                          <button
                            type="button"
                            onClick={() => setRoomId(room.id)}
                            className="group pr-4 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: profile.accentHex }}
                              />
                              <span className="truncate text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--primary)]">
                                {room.name}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 pl-4.5">
                              <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                                {room.capacity} seats
                              </span>
                              {isRowSelected && (
                                <span className="rounded bg-[var(--primary-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                                  Active
                                </span>
                              )}
                            </div>
                          </button>

                          <div className="relative h-14 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/55">
                            {/* Interactive 30-min grid overlay */}
                            <div
                              className="absolute inset-0 grid"
                              style={{
                                gridTemplateColumns:
                                  "repeat(18, minmax(0, 1fr))",
                              }}
                            >
                              {TIMELINE_SLOTS.map((slot) => {
                                const slotStart = toISTDate(
                                  selectedDate,
                                  slot.value
                                );
                                const isPastSlot = slotStart.getTime() <= nowMs;
                                const label = `${room.name} · ${slot.label}`;

                                return (
                                  <button
                                    key={slot.value}
                                    type="button"
                                    title={
                                      isPastSlot
                                        ? `${label} (Past)`
                                        : `${label} — click or drag to select`
                                    }
                                    aria-label={label}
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
                                          slot.index + 1
                                        );
                                        applySlotFromTimeline(
                                          room.id,
                                          slot.index,
                                          endIdx
                                        );
                                      }
                                    }}
                                    className={`h-full transition-colors ${slot.index === 0
                                        ? ""
                                        : slot.index % 2 === 0
                                          ? "border-l border-[var(--border)]"
                                          : "border-l border-dashed border-[var(--border)]/45"
                                      } ${isPastSlot
                                        ? "cursor-default"
                                        : "hover:bg-[var(--primary-soft)]"
                                      }`}
                                  />
                                );
                              })}
                            </div>

                            {/* Single continuous past-time shade + current time marker */}
                            {pastPct > 0 && (
                              <div
                                className="pointer-events-none absolute inset-y-0 left-0 bg-slate-400/15 dark:bg-slate-950/40"
                                style={{ width: `${pastPct}%` }}
                              >
                                {selectedDate === minDate && pastPct < 100 && (
                                  <span
                                    className="absolute inset-y-0 right-0 w-0.5 bg-[var(--accent)]"
                                    title="Current time (IST)"
                                  />
                                )}
                              </div>
                            )}

                            {/* Continuous booked event blocks */}
                            {roomBookings.map((b) => {
                              const bStart = Math.max(
                                dayStartMin,
                                getISTMinutesFromDate(b.startAt)
                              );
                              const bEnd = Math.min(
                                dayEndMin,
                                getISTMinutesFromDate(b.endAt)
                              );
                              if (bEnd <= bStart) return null;

                              const leftPct =
                                ((bStart - dayStartMin) / dayTotalMin) * 100;
                              const widthPct =
                                ((bEnd - bStart) / dayTotalMin) * 100;

                              return (
                                <div
                                  key={b.id}
                                  title={`Booked: ${b.purpose} (${formatTimeIST(
                                    b.startAt
                                  )} – ${formatTimeIST(b.endAt)})`}
                                  style={{
                                    left: `${leftPct}%`,
                                    width: `${Math.max(widthPct, 3)}%`,
                                  }}
                                  className="pointer-events-none absolute inset-y-1.5 z-10 flex flex-col justify-center overflow-hidden rounded-lg border border-[var(--success-border)] bg-[var(--success-bg)] px-2 text-[var(--success-text)] shadow-xs"
                                >
                                  <span className="truncate text-[11px] font-semibold leading-tight">
                                    {b.purpose}
                                  </span>
                                  <span className="tabular-nums truncate text-[10px] leading-tight opacity-85">
                                    {formatTimeIST(b.startAt)} –{" "}
                                    {formatTimeIST(b.endAt)}
                                  </span>
                                </div>
                              );
                            })}

                            {/* Continuous selected slot preview */}
                            {showSelectedBar && (
                              <div
                                style={{
                                  left: `${selLeftPct}%`,
                                  width: `${Math.max(selWidthPct, 3)}%`,
                                }}
                                className={`pointer-events-none absolute inset-y-1.5 z-20 flex flex-col justify-center overflow-hidden rounded-lg border px-2.5 shadow-sm transition-all duration-100 ${selHasConflict
                                    ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]"
                                    : "border-[var(--primary)] bg-[var(--primary)] text-[var(--background)]"
                                  }`}
                              >
                                <span className="truncate text-[11px] font-semibold leading-tight">
                                  {selHasConflict ? "Conflict" : "Selected"}
                                </span>
                                <span className="tabular-nums truncate text-[10px] leading-tight opacity-90">
                                  {formatSlotLabel(clampedSelStart)} –{" "}
                                  {formatSlotLabel(clampedSelEnd)}
                                </span>
                              </div>
                            )}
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
              className={`rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 ${conflictShake ? "rf-conflict-shake" : ""
                }`}
            >
              <p className="text-sm font-semibold text-[var(--danger-text)]">
                {conflictMessage ||
                  (!windowValidation.valid ? windowValidation.message : "")}
              </p>

              {nearestAlternatives.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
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
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--primary)] transition hover:border-[var(--primary)]"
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
            <div className="flex items-center gap-2 rounded-lg border border-[var(--success-border)] bg-[var(--success-bg)] px-4 py-3 text-xs font-medium text-[var(--success-text)]">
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

          <div className="rf-card grid gap-3 bg-[var(--surface-elevated)] p-4 text-xs text-[var(--text-secondary)] sm:grid-cols-3">
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[var(--text-primary)]">Duration:</strong>{" "}
                30 mins – 3 hours
              </span>
            </p>
            <p>
              <strong className="text-[var(--text-primary)]">
                Advance window:
              </strong>{" "}
              Up to {BOOKING_POLICY.maxAdvanceDays} days
            </p>
            <p>
              <strong className="text-[var(--text-primary)]">
                Confirmation:
              </strong>{" "}
              Immediate upon submission
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rf-btn rf-btn-secondary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to rooms</span>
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
              <span>Continue to confirm</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 — CONFIRM BOOKING */}
      {step === 3 && (
        <form onSubmit={handleSubmit}>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="rf-card space-y-5 p-6">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Event details
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Enter booking purpose and expected headcount to confirm
                  immediately.
                </p>
              </div>

              <div>
                <label htmlFor="purpose" className="rf-label">
                  Purpose <span className="text-[var(--danger-text)]">*</span>
                </label>
                <input
                  id="purpose"
                  required
                  maxLength={200}
                  value={purpose}
                  onBlur={() => setTouched((t) => ({ ...t, purpose: true }))}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Startup pitch review, AI Workshop"
                  className={`rf-input ${purposeError ? "border-red-500" : ""
                    }`}
                />
                {purposeError && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger-text)]">
                    {purposeError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="attendees" className="rf-label">
                  Expected attendees{" "}
                  <span className="text-[var(--danger-text)]">*</span>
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
                  className={`rf-input tabular-nums ${attendeesError ? "border-red-500" : ""
                    }`}
                />
                <p
                  className={`mt-1.5 text-xs ${attendeesError
                      ? "font-medium text-[var(--danger-text)]"
                      : "text-[var(--text-secondary)]"
                    }`}
                >
                  {attendeesError ||
                    `Capacity limit: ${selectedRoom?.capacity ?? "—"} seats`}
                </p>
              </div>

              <div>
                <label htmlFor="description" className="rf-label">
                  Notes (optional)
                </label>
                <textarea
                  id="description"
                  rows={4}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Include AV/projector notes or agenda summary..."
                  className="rf-textarea"
                />
                <p className="tabular-nums mt-1 text-right text-xs text-[var(--text-secondary)]">
                  {description.length}/2000
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] p-3.5 text-xs text-[var(--danger-text)]"
                >
                  {submitError}
                </div>
              )}

              <div className="border-t border-[var(--border)] pt-4">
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
                <div className="border-b border-[var(--border)] bg-[var(--surface-elevated)] px-5 py-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Booking summary
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
                    {selectedRoom?.name || "Select a hall"}
                  </h2>
                </div>

                <div className="space-y-3.5 p-5 text-xs">
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Hall</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {selectedRoom?.name || "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Date</span>
                    <span className="text-right font-medium text-[var(--text-primary)]">
                      {requestedStart
                        ? formatDateLongIST(requestedStart)
                        : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Time</span>
                    <span className="tabular-nums font-medium text-[var(--text-primary)]">
                      {requestedStart && requestedEnd
                        ? `${formatTimeIST(requestedStart)} – ${formatTimeIST(
                          requestedEnd
                        )}`
                        : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">
                      Attendees
                    </span>
                    <span className="tabular-nums font-medium text-[var(--text-primary)]">
                      {attendees || 0} / {selectedRoom?.capacity ?? "—"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">
                      Operator
                    </span>
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {user?.name || "You"}
                    </span>
                  </div>

                  <div className="border-t border-[var(--border)] pt-3">
                    <span className="text-[var(--text-secondary)]">Purpose</span>
                    <p className="mt-1 break-words font-medium text-[var(--text-primary)]">
                      {purpose.trim() || "Not entered yet"}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                    <span className="text-[var(--text-secondary)]">Status</span>
                    <StatusBadge status="APPROVED" />
                  </div>

                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="rf-btn rf-btn-primary mt-2 w-full"
                  >
                    {submitting ? "Confirming booking..." : "Confirm booking"}
                  </button>

                  {missingRequirements.length > 0 && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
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

export default function BookRoomPage() {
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
