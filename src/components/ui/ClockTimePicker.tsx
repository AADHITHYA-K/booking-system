"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Clock } from "lucide-react";

type DialMode = "HOUR" | "MINUTE";
type Meridiem = "AM" | "PM";

const CLOCK_HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const CLOCK_MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const DIAL_SIZE = 224;
const DIAL_CENTER = DIAL_SIZE / 2;
const LABEL_RADIUS = 82;

function parse24Hour(value: string): {
  hour12: number;
  minute: number;
  meridiem: Meridiem;
} {
  const [hStr, mStr] = value.split(":");
  const h24 = Number(hStr);
  const m = Number(mStr);

  if (
    !Number.isInteger(h24) ||
    !Number.isInteger(m) ||
    h24 < 0 ||
    h24 > 23 ||
    m < 0 ||
    m > 59
  ) {
    return { hour12: 9, minute: 0, meridiem: "AM" };
  }

  const meridiem: Meridiem = h24 >= 12 ? "PM" : "AM";
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: m, meridiem };
}

function to24HourString(
  hour12: number,
  minute: number,
  meridiem: Meridiem
): string {
  let h24 = hour12 % 12;
  if (meridiem === "PM") {
    h24 += 12;
  }
  return `${String(h24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function toTotalMinutes(value: string): number {
  const [hStr, mStr] = value.split(":");
  return Number(hStr) * 60 + Number(mStr);
}

export function formatTime12Hour(value: string): string {
  const { hour12, minute, meridiem } = parse24Hour(value);
  return `${hour12}:${String(minute).padStart(2, "0")} ${meridiem}`;
}

export function ClockTimePicker({
  id,
  value,
  onChange,
  title = "SELECT TIME",
  minTime,
  maxTime,
  disabled = false,
  ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  title?: string;
  minTime?: string;
  maxTime?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<DialMode>("HOUR");
  const [draftHour12, setDraftHour12] = useState(10);
  const [draftMinute, setDraftMinute] = useState(0);
  const [draftMeridiem, setDraftMeridiem] = useState<Meridiem>("AM");
  const [rangeError, setRangeError] = useState("");

  const dialRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const openPicker = useCallback(() => {
    if (disabled) return;
    const parsed = parse24Hour(value);
    setDraftHour12(parsed.hour12);
    setDraftMinute(parsed.minute);
    setDraftMeridiem(parsed.meridiem);
    setMode("HOUR");
    setRangeError("");
    setOpen(true);
  }, [disabled, value]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = dialRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;

      // Angle clockwise starting from 12 o'clock (0 deg = top)
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (deg < 0) deg += 360;

      setRangeError("");

      if (mode === "HOUR") {
        const step = Math.round(deg / 30) % 12;
        setDraftHour12(step === 0 ? 12 : step);
      } else {
        const min = Math.round(deg / 6) % 60;
        setDraftMinute(min);
      }
    },
    [mode]
  );

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    updateFromPointer(e.clientX, e.clientY);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    updateFromPointer(e.clientX, e.clientY);
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    updateFromPointer(e.clientX, e.clientY);
    if (mode === "HOUR") {
      setMode("MINUTE");
    }
  }

  function handleConfirm() {
    const nextVal = to24HourString(draftHour12, draftMinute, draftMeridiem);
    const nextMin = toTotalMinutes(nextVal);

    if (minTime && nextMin < toTotalMinutes(minTime)) {
      setRangeError(`Time cannot be earlier than ${formatTime12Hour(minTime)}.`);
      return;
    }
    if (maxTime && nextMin > toTotalMinutes(maxTime)) {
      setRangeError(`Time cannot be later than ${formatTime12Hour(maxTime)}.`);
      return;
    }

    onChange(nextVal);
    setOpen(false);
  }

  const activeAngleDeg = useMemo(() => {
    if (mode === "HOUR") {
      return (draftHour12 % 12) * 30;
    }
    return draftMinute * 6;
  }, [draftHour12, draftMinute, mode]);

  const handRad = ((activeAngleDeg - 90) * Math.PI) / 180;
  const knobX = DIAL_CENTER + LABEL_RADIUS * Math.cos(handRad);
  const knobY = DIAL_CENTER + LABEL_RADIUS * Math.sin(handRad);

  const dialItems = mode === "HOUR" ? CLOCK_HOURS : CLOCK_MINUTES;

  return (
    <>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={openPicker}
        aria-label={ariaLabel || `Choose time (${formatTime12Hour(value)})`}
        className="rf-input tabular-nums flex items-center justify-between gap-2 text-left transition hover:border-[var(--border-strong)] disabled:opacity-50"
      >
        <span className="font-medium text-[var(--text-primary)]">
          {formatTime12Hour(value)}
        </span>
        <Clock
          className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setOpen(false)}
        >
          <div
            className="w-[312px] rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {title}
            </p>

            {/* Digital display boxes + AM/PM toggle */}
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMode("HOUR")}
                aria-label="Select hour"
                className={`tabular-nums flex h-[68px] flex-1 items-center justify-center rounded-xl border text-[38px] font-medium leading-none tracking-tight transition ${
                  mode === "HOUR"
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--primary)] dark:text-[var(--accent)]"
                    : "border-transparent bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[var(--border)]"
                }`}
              >
                {String(draftHour12).padStart(2, "0")}
              </button>

              <span
                className="text-3xl font-semibold leading-none text-[var(--text-primary)]"
                aria-hidden="true"
              >
                :
              </span>

              <button
                type="button"
                onClick={() => setMode("MINUTE")}
                aria-label="Select minute"
                className={`tabular-nums flex h-[68px] flex-1 items-center justify-center rounded-xl border text-[38px] font-medium leading-none tracking-tight transition ${
                  mode === "MINUTE"
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--primary)] dark:text-[var(--accent)]"
                    : "border-transparent bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[var(--border)]"
                }`}
              >
                {String(draftMinute).padStart(2, "0")}
              </button>

              <div
                className="grid h-[68px] w-[52px] shrink-0 grid-rows-2 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]"
                role="group"
                aria-label="AM or PM"
              >
                {(["AM", "PM"] as const).map((period, idx) => {
                  const selected = draftMeridiem === period;
                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={() => {
                        setDraftMeridiem(period);
                        setRangeError("");
                      }}
                      className={`text-xs font-semibold transition ${
                        idx === 0 ? "border-b border-[var(--border)]" : ""
                      } ${
                        selected
                          ? "bg-[var(--primary)] text-[var(--background)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {period}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Analog circular clock dial */}
            <div className="mt-5 flex justify-center">
              <div
                ref={dialRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{ width: DIAL_SIZE, height: DIAL_SIZE }}
                className="relative select-none touch-none rounded-full bg-[var(--surface-elevated)]"
              >
                {/* Clock hand line */}
                <svg
                  width={DIAL_SIZE}
                  height={DIAL_SIZE}
                  viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}
                  className="pointer-events-none absolute inset-0"
                  aria-hidden="true"
                >
                  <line
                    x1={DIAL_CENTER}
                    y1={DIAL_CENTER}
                    x2={knobX}
                    y2={knobY}
                    stroke="var(--primary)"
                    strokeWidth="2"
                  />
                  <circle cx={DIAL_CENTER} cy={DIAL_CENTER} r="3.5" fill="var(--primary)" />
                </svg>

                {/* Active indicator circle (handles 1-min intermediate positions cleanly too) */}
                <div
                  className="pointer-events-none absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--primary)] shadow-sm"
                  style={{ left: knobX, top: knobY }}
                  aria-hidden="true"
                >
                  {mode === "MINUTE" && draftMinute % 5 !== 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--background)]" />
                  )}
                </div>

                {/* Dial numbers */}
                {dialItems.map((num, idx) => {
                  const angleDeg = idx * 30;
                  const rad = ((angleDeg - 90) * Math.PI) / 180;
                  const x = DIAL_CENTER + LABEL_RADIUS * Math.cos(rad);
                  const y = DIAL_CENTER + LABEL_RADIUS * Math.sin(rad);

                  const isSelected =
                    mode === "HOUR" ? draftHour12 === num : draftMinute === num;

                  const label =
                    mode === "HOUR" ? String(num) : String(num).padStart(2, "0");

                  return (
                    <span
                      key={num}
                      style={{ left: x, top: y }}
                      className={`tabular-nums pointer-events-none absolute z-10 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-sm font-medium ${
                        isSelected
                          ? "font-semibold text-[var(--background)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>
            </div>

            {rangeError && (
              <p
                role="alert"
                className="mt-3 text-center text-xs font-medium text-[var(--danger-text)]"
              >
                {rangeError}
              </p>
            )}

            {/* Footer actions */}
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] transition hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="rounded-lg bg-[var(--primary)] px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--background)] transition hover:bg-[var(--primary-hover)]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
