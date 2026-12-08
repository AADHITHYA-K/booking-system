"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const OPEN_MIN = 9 * 60; // 9:00 AM IST
const CLOSE_MIN = 18 * 60; // 6:00 PM IST
const SLOT_COUNT = 9;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(onChange: () => void) {
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeToReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
}

function getISTClock() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const second = Number(get("second"));
  return {
    weekday: get("weekday"),
    hour,
    minute,
    second,
    minutes: hour * 60 + minute,
  };
}

function formatClock(hour: number, minute: number, second: number) {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour >= 12 ? "PM" : "AM";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h12}:${pad(minute)}:${pad(second)} ${suffix}`;
}

function slotLabel(index: number) {
  const start = 9 + index;
  const fmt = (h: number) =>
    `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? "PM" : "AM"}`;
  return `${fmt(start)} – ${fmt(start + 1)}`;
}

/* -------------------------------------------------------------------------- */
/*  Scroll progress (sits at the bottom edge of the sticky header)             */
/* -------------------------------------------------------------------------- */

export function ScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5"
    >
      <div
        className="h-full origin-left bg-(--primary)"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Primary navigation with scroll-spy                                         */
/* -------------------------------------------------------------------------- */

const NAV_ANCHORS = [
  { id: "halls", label: "Halls" },
  { id: "workflow", label: "Workflow" },
  { id: "faq", label: "Policies" },
];

export function ScrollSpyNav() {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const targets = NAV_ANCHORS.map((a) =>
      document.getElementById(a.id),
    ).filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0, 0.25, 0.5, 1] },
    );
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, []);

  const linkClass = (isActive: boolean) =>
    `relative py-1 transition-colors hover:text-(--text-primary) ${
      isActive ? "text-(--text-primary)" : ""
    }`;

  return (
    <nav
      aria-label="Primary navigation"
      className="hidden items-center gap-6 text-xs font-medium text-(--text-secondary) md:flex"
    >
      {NAV_ANCHORS.map((a) => (
        <a
          key={a.id}
          href={`#${a.id}`}
          aria-current={active === a.id ? "location" : undefined}
          className={linkClass(active === a.id)}
        >
          {a.label}
          <span
            aria-hidden="true"
            className={`absolute inset-x-0 -bottom-0.5 h-px origin-left bg-(--primary) transition-transform duration-300 ${
              active === a.id ? "scale-x-100" : "scale-x-0"
            }`}
          />
        </a>
      ))}
      <Link href="/dashboard" className={linkClass(false)}>
        Dashboard
      </Link>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/*  Hero: live IST status card with the day's operating timeline               */
/* -------------------------------------------------------------------------- */

export function LiveStatusCard() {
  const [clock, setClock] = useState<ReturnType<typeof getISTClock> | null>(
    null,
  );

  useEffect(() => {
    const initialUpdate = window.setTimeout(() => setClock(getISTClock()), 0);
    const id = setInterval(() => setClock(getISTClock()), 1000);
    return () => {
      window.clearTimeout(initialUpdate);
      clearInterval(id);
    };
  }, []);

  const isSunday = clock?.weekday === "Sun";
  const minutes = clock?.minutes ?? 0;
  const isOpen =
    !!clock && !isSunday && minutes >= OPEN_MIN && minutes < CLOSE_MIN;
  const currentSlot = isOpen ? Math.floor((minutes - OPEN_MIN) / 60) : -1;
  const dayProgress = clock
    ? Math.max(0, Math.min(1, (minutes - OPEN_MIN) / (CLOSE_MIN - OPEN_MIN)))
    : 0;

  let statusText = "Checking schedule";
  let detailText = "Syncing with the IST schedule";
  if (clock) {
    if (isSunday) {
      statusText = "Closed today";
      detailText = "Bookings reopen Monday at 9:00 AM IST";
    } else if (minutes < OPEN_MIN) {
      const diff = OPEN_MIN - minutes;
      statusText = "Opens soon";
      detailText = `Opens in ${Math.floor(diff / 60)}h ${diff % 60}m`;
    } else if (minutes >= CLOSE_MIN) {
      statusText = "Closed for the day";
      detailText = "Reopens tomorrow at 9:00 AM IST";
    } else {
      const left = CLOSE_MIN - minutes;
      statusText = "Open now";
      detailText = `${Math.floor(left / 60)}h ${left % 60}m of booking hours left today`;
    }
  }

  return (
    <div
      className="rf-card w-full max-w-md p-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-(--text-secondary)">
            Current time, IST
          </p>
          <p className="mt-1 min-h-8 font-mono text-2xl font-semibold tabular-nums tracking-tight text-(--text-primary)">
            {clock
              ? formatClock(clock.hour, clock.minute, clock.second)
              : "--:--:--"}
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-md border border-(--border) bg-(--surface) px-2.5 py-1 text-xs font-medium text-(--text-primary)">
          <span className="relative flex h-2 w-2">
            {isOpen && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-(--primary) opacity-60 motion-reduce:animate-none" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                isOpen ? "bg-(--primary)" : "bg-(--text-secondary)"
              }`}
            />
          </span>
          {statusText}
        </span>
      </div>

      <p className="mt-2 text-xs text-(--text-secondary)">{detailText}</p>

      {/* Timeline */}
      <div className="mt-6">
        <div className="relative">
          <div className="grid grid-cols-9 gap-1">
            {Array.from({ length: SLOT_COUNT }).map((_, i) => {
              const isCurrent = i === currentSlot;
              const isPast =
                clock && !isSunday && minutes >= OPEN_MIN + (i + 1) * 60;
              return (
                <div
                  key={i}
                  title={slotLabel(i)}
                  className={`h-8 rounded-sm border transition-colors duration-500 ${
                    isCurrent
                      ? "border-(--primary) bg-(--primary)"
                      : isPast
                        ? "border-(--border) bg-(--border)"
                        : "border-(--border) bg-(--surface)"
                  }`}
                />
              );
            })}
          </div>
          {isOpen && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 bottom-[-6px] w-px bg-(--text-primary) transition-[left] duration-1000 ease-linear"
              style={{ left: `${dayProgress * 100}%` }}
            />
          )}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-(--text-secondary)">
          <span>9 AM</span>
          <span>12 PM</span>
          <span>3 PM</span>
          <span>6 PM</span>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-(--border) pt-4 text-xs text-(--text-secondary)">
        <span>
          {isOpen
            ? `Current slot: ${slotLabel(currentSlot)}`
            : "Mon–Sat, 9 hourly slots"}
        </span>
        <Link
          href="/dashboard/book"
          className="font-medium text-(--primary) hover:underline"
        >
          Pick a slot
        </Link>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Policy facts with count-up                                                 */
/* -------------------------------------------------------------------------- */

function CountUp({ to, duration = 1100 }: { to: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    let frame = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          setValue(Math.round(to * eased));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [to, duration, reduced]);

  return (
    <span ref={ref} className="tabular-nums">
      {reduced ? to : value}
    </span>
  );
}

const POLICY_FACTS = [
  { value: 6, unit: "days", label: "Open every week, Monday to Saturday" },
  { value: 9, unit: "slots", label: "Hourly booking slots each day" },
  { value: 3, unit: "hours", label: "Longest single session" },
  { value: 2, unit: "days", label: "Advance booking window" },
];

export function PolicyStats() {
  return (
    <dl className="mx-auto grid max-w-7xl grid-cols-2 divide-(--border) px-6 sm:px-8 lg:grid-cols-4 lg:divide-x">
      {POLICY_FACTS.map((fact, i) => (
        <div
          key={fact.label}
          className={`py-6 lg:px-6 ${i === 0 ? "lg:pl-0" : ""} ${
            i % 2 === 1 ? "pl-4 sm:pl-6 lg:pl-6" : ""
          }`}
        >
          <dt className="sr-only">{fact.label}</dt>
          <dd>
            <p className="flex items-baseline gap-1.5 text-3xl font-semibold tracking-tight text-(--text-primary)">
              <CountUp to={fact.value} />
              <span className="text-sm font-medium text-(--text-secondary)">
                {fact.unit}
              </span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-(--text-secondary)">
              {fact.label}
            </p>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* -------------------------------------------------------------------------- */
/*  Interactive workflow                                                       */
/* -------------------------------------------------------------------------- */

type WorkflowStep = { step: string; title: string; description: string };

export function WorkflowStepper({ steps }: { steps: WorkflowStep[] }) {
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return;
    const id = setInterval(
      () => setActive((a) => (a + 1) % steps.length),
      4500,
    );
    return () => clearInterval(id);
  }, [reduced, paused, steps.length]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* Progress rail (desktop) */}
      <div
        aria-hidden="true"
        className="relative mt-8 hidden h-px bg-(--border) lg:block"
      >
        <div
          className="absolute inset-y-0 left-0 h-px bg-(--primary) transition-[width] duration-500 ease-out"
          style={{ width: `${((active + 1) / steps.length) * 100}%` }}
        />
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((item, i) => {
          const isActive = i === active;
          const isDone = i < active;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setActive(i)}
              aria-pressed={isActive}
              className={`rounded-xl border p-5 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary) ${
                isActive
                  ? "border-(--primary) bg-(--surface-elevated) shadow-sm"
                  : "border-(--border) bg-(--surface-elevated) hover:border-(--text-secondary)"
              }`}
            >
              <span
                className={`tabular-nums font-mono text-xs font-semibold transition-colors ${
                  isActive || isDone
                    ? "text-(--primary)"
                    : "text-(--text-secondary)"
                }`}
              >
                {item.step}
              </span>
              <h3 className="mt-2 text-sm font-semibold text-(--text-primary)">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-(--text-secondary)">
                {item.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  FAQ accordion                                                              */
/* -------------------------------------------------------------------------- */

const FAQ_ITEMS = [
  {
    q: "When can I book a hall?",
    a: "Bookings run Monday to Saturday between 9:00 AM and 6:00 PM IST. Sundays are closed.",
  },
  {
    q: "How long can a session be?",
    a: "Each booking lasts from 30 minutes up to 3 hours.",
  },
  {
    q: "Can I schedule back-to-back sessions?",
    a: "Yes. Once a session ends, the next booking can start immediately with no turnaround buffer required.",
  },
  {
    q: "How do I know my booking is confirmed?",
    a: "Bookings are confirmed immediately upon submission and appear right away in All Bookings, Schedule, and the notification bell.",
  },
];

export function PolicyFaq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="divide-y divide-(--border) rounded-xl border border-(--border) bg-(--surface-elevated)">
      {FAQ_ITEMS.map((item, i) => {
        const isOpen = open === i;
        return (
          <div key={item.q}>
            <h3>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${i}`}
                id={`faq-trigger-${i}`}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-(--text-primary) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary)"
              >
                {item.q}
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-(--text-secondary) transition-transform duration-300 ${
                    isOpen ? "rotate-180 text-(--primary)" : ""
                  }`}
                />
              </button>
            </h3>
            <div
              id={`faq-panel-${i}`}
              role="region"
              aria-labelledby={`faq-trigger-${i}`}
              className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
            >
              <div className="overflow-hidden">
                <p className="px-5 pb-4 text-xs leading-relaxed text-(--text-secondary)">
                  {item.a}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
