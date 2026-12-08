import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CalendarCheck, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getISTParts } from "@/lib/booking-policy";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { InstitutionLogos } from "@/components/InstitutionLogos";
import {
  PublicHomepageHalls,
  type PublicHallCardData,
} from "@/components/public-homepage-client";
import {
  LiveStatusCard,
  PolicyFaq,
  PolicyStats,
  ScrollProgress,
  ScrollSpyNav,
  WorkflowStepper,
} from "@/components/landing-dynamic";

const OPERATING_SLOTS_PER_DAY = 9;

function computeDayDateKeyIST(date: Date): string {
  const parts = getISTParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

async function LiveHallsSection() {
  await connection();

  const now = new Date();
  const startWindow = new Date(now);
  startWindow.setHours(0, 0, 0, 0);
  const endWindow = new Date(startWindow.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [rooms, upcomingBookings] = await Promise.all([
    prisma.room.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
        capacity: true,
        location: true,
        description: true,
      },
    }),
    prisma.booking.findMany({
      where: {
        status: { in: ["PENDING", "APPROVED"] },
        startAt: { lt: endWindow },
        endAt: { gt: startWindow },
      },
      select: {
        roomId: true,
        startAt: true,
        endAt: true,
      },
    }),
  ]);

  const todayKey = computeDayDateKeyIST(now);
  const todayIST = getISTParts(now);

  const weekDays: { key: string; label: string }[] = [];
  for (let i = 0; i < 8 && weekDays.length < 6; i++) {
    const d = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
    const p = getISTParts(d);
    if (p.weekday === "Sun") continue;
    weekDays.push({
      key: computeDayDateKeyIST(d),
      label: p.weekday,
    });
  }

  const hallCards: PublicHallCardData[] = rooms.map((room) => {
    const roomBookings = upcomingBookings.filter((b) => b.roomId === room.id);

    const hoursBookedOnDay = (dayKey: string) => {
      let bookedHours = 0;
      for (const b of roomBookings) {
        if (computeDayDateKeyIST(b.startAt) === dayKey) {
          bookedHours +=
            (b.endAt.getTime() - b.startAt.getTime()) / (1000 * 60 * 60);
        }
      }
      return bookedHours;
    };

    const todayBookedHours = hoursBookedOnDay(todayKey);
    const slotsAvailableToday =
      todayIST.weekday === "Sun"
        ? 0
        : Math.max(0, Math.round(OPERATING_SLOTS_PER_DAY - todayBookedHours));

    const todayStatusLabel =
      todayIST.weekday === "Sun"
        ? "Closed Sunday"
        : slotsAvailableToday === OPERATING_SLOTS_PER_DAY
          ? "Available all day"
          : slotsAvailableToday === 0
            ? "Fully booked today"
            : `${slotsAvailableToday} slot${
                slotsAvailableToday === 1 ? "" : "s"
              } today`;

    const weekDots = weekDays.map((day) => {
      const used = hoursBookedOnDay(day.key);
      const state: "open" | "partial" | "full" =
        used === 0
          ? "open"
          : used >= OPERATING_SLOTS_PER_DAY - 1
            ? "full"
            : "partial";
      return { day: day.label, state };
    });

    return {
      ...room,
      slotsAvailableToday,
      todayStatusLabel,
      weekDots,
    };
  });

  return <PublicHomepageHalls halls={hallCards} />;
}

/* Skeleton shown while live availability streams in */
function HallsSkeleton() {
  return (
    <section
      aria-label="Loading live hall availability"
      className="border-y border-(--border) bg-(--surface) px-6 py-14 sm:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="h-4 w-40 animate-pulse rounded bg-(--border) motion-reduce:animate-none" />
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-(--border) bg-(--surface-elevated) p-5"
            >
              <div className="h-4 w-1/2 animate-pulse rounded bg-(--border) motion-reduce:animate-none" />
              <div className="mt-3 h-3 w-3/4 animate-pulse rounded bg-(--border) motion-reduce:animate-none" />
              <div className="mt-6 flex gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((d) => (
                  <div
                    key={d}
                    className="h-6 flex-1 animate-pulse rounded-sm bg-(--border) motion-reduce:animate-none"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-xs text-(--text-secondary)">
          Loading live hall availability...
        </p>
      </div>
    </section>
  );
}

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Manage rooms",
    description:
      "Maintain hall capacities, descriptions, and active booking availability across Newton Hall, Meeting Hall, and Common Forum.",
  },
  {
    step: "02",
    title: "Pick date & slot",
    description:
      "Select an open time block on the live IST schedule with instant conflict checks.",
  },
  {
    step: "03",
    title: "Confirm immediately",
    description:
      "Reserve rooms directly with instant confirmation—no secondary review queues required.",
  },
  {
    step: "04",
    title: "Track & manage",
    description:
      "Filter bookings by period, update event times, mark sessions completed, or cancel anytime.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-(--text-primary)">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-(--border) bg-(--surface)/95 backdrop-blur-sm">
        <div className="relative">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-8">
            <Link href="/" className="flex min-w-0 items-center gap-2 sm:gap-3">
              <InstitutionLogos />
              <div className="hidden min-w-0 sm:block">
                <p className="font-editorial text-sm font-semibold tracking-tight text-(--text-primary)">
                  ROOMFLOW
                </p>
                <p className="hidden text-[11px] text-(--text-secondary) lg:block">
                  Sri Sairam Techno Incubator Foundation
                </p>
              </div>
            </Link>

            <ScrollSpyNav />

            <div className="flex items-center gap-2.5">
              <ThemeSwitcher compact />
              <Link
                href="/login"
                className="rf-btn rf-btn-secondary hidden sm:inline-flex"
              >
                Sign in
              </Link>
              <Link
                href="/dashboard/book"
                aria-label="Book a hall"
                className="rf-btn rf-btn-primary"
              >
                <span className="hidden sm:inline">Book hall</span>
                <span className="sm:hidden">Book</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <ScrollProgress />
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          {/* Quiet blueprint grid, drawn only with palette variables */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
              maskImage:
                "radial-gradient(ellipse 70% 80% at 30% 40%, #000 30%, transparent 75%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 70% 80% at 30% 40%, #000 30%, transparent 75%)",
            }}
          />

          <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-6 py-14 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14 lg:py-20">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-md border border-(--border) bg-(--surface) px-3 py-1 text-xs font-medium text-(--text-secondary)">
                <CalendarCheck className="h-3.5 w-3.5 text-(--primary)" />
                <span>Mon–Sat · 9:00 AM – 6:00 PM IST</span>
              </div>

              <h1 className="font-heading mt-5 text-3xl font-bold tracking-tight text-(--text-primary) sm:text-4xl lg:text-5xl lg:leading-[1.1]">
                Institutional Space &amp; Resource Management
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-(--text-secondary)">
                Reserve Newton Hall, Meeting Hall, or Common Forum immediately
                with live slot visibility and built-in conflict prevention.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
                  <span>Check availability</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link href="/login" className="rf-btn rf-btn-secondary">
                  Sign in to workspace
                </Link>
              </div>
            </div>

            <div className="flex justify-start lg:justify-end">
              <LiveStatusCard />
            </div>
          </div>
        </section>

        {/* Scheduling policy at a glance */}
        <div className="border-y border-(--border) bg-(--surface)">
          <PolicyStats />
        </div>

        {/* Live Availability + Hall Cards */}
        <Suspense fallback={<HallsSkeleton />}>
          <LiveHallsSection />
        </Suspense>

        {/* Workflow */}
        <section
          id="workflow"
          className="scroll-mt-16 border-t border-(--border) bg-(--surface) px-6 py-14 sm:px-8 lg:py-20"
        >
          <div className="mx-auto max-w-7xl">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-(--primary)">
                Scheduling Workflow
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-(--text-primary)">
                How booking works
              </h2>
            </div>

            <WorkflowStepper steps={WORKFLOW_STEPS} />
          </div>
        </section>

        {/* Policies FAQ */}
        <section
          id="faq"
          className="scroll-mt-16 mx-auto max-w-7xl px-6 pt-14 sm:px-8 lg:pt-20"
        >
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
            <div className="max-w-md">
              <h2 className="text-2xl font-semibold tracking-tight text-(--text-primary)">
                Booking rules, answered
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-(--text-secondary)">
                The same rules are enforced in the slot picker, so you only see
                times you can actually request.
              </p>
            </div>
            <PolicyFaq />
          </div>
        </section>

        {/* Policy CTA */}
        <section className="mx-auto max-w-7xl px-6 py-14 sm:px-8">
          <div className="rf-card flex flex-col justify-between gap-6 p-7 lg:flex-row lg:items-center">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-(--primary)" />
              <div>
                <h2 className="text-base font-semibold text-(--text-primary)">
                  Institutional scheduling policies
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-(--text-secondary)">
                  Bookings operate Mon–Sat (9 AM–6 PM IST), 30 minutes to 3
                  hours per session, with instant confirmation.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link href="/dashboard/book" className="rf-btn rf-btn-primary">
                Request space
              </Link>
              <Link href="/dashboard" className="rf-btn rf-btn-secondary">
                Open dashboard
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-(--border) bg-(--surface) px-6 py-8 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 text-xs text-(--text-secondary) sm:flex-row sm:items-center">
          <p>
            ROOMFLOW · Sri Sairam Institutions Incubation Centre, West Tambaram,
            Chennai
          </p>
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/book"
              className="hover:text-(--text-primary)"
            >
              Availability
            </Link>
            <Link
              href="/dashboard/schedule"
              className="hover:text-(--text-primary)"
            >
              Schedule
            </Link>
            <Link href="/login" className="hover:text-(--text-primary)">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
