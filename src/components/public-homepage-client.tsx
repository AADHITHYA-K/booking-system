"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, CheckCircle2, MapPin, Users, X } from "lucide-react";
import { getHallProfile } from "@/lib/ui-config";
import { RoomCard } from "@/components/ui/RoomCard";

export type PublicHallCardData = {
  id: string;
  name: string;
  code: string;
  capacity: number;
  location: string | null;
  description: string | null;
  slotsAvailableToday: number;
  todayStatusLabel: string;
  weekDots: {
    day: string;
    state: "open" | "partial" | "full";
  }[];
};

export function PublicHomepageHalls({
  halls,
}: {
  halls: PublicHallCardData[];
}) {
  const [detailHall, setDetailHall] = useState<PublicHallCardData | null>(null);

  return (
    <>
      {/* Live Availability Strip */}
      <div className="border-y border-(--border) bg-(--surface)">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5 sm:px-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-(--text-primary)">
            <span
              className="h-2 w-2 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
            <span>Live hall status today</span>
          </div>

          <div className="tabular-nums flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-(--text-secondary)">
            {halls.map((hall) => (
              <Link
                key={hall.id}
                href={`/dashboard/book?roomId=${hall.id}`}
                className="flex items-center gap-2 transition hover:text-(--primary)"
              >
                <span className="font-semibold text-(--text-primary)">
                  {hall.name}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    hall.slotsAvailableToday === 0
                      ? "font-medium text-red-600 dark:text-red-400"
                      : hall.slotsAvailableToday <= 3
                      ? "font-medium text-amber-600 dark:text-amber-400"
                      : "font-medium text-emerald-600 dark:text-emerald-400"
                  }
                >
                  {hall.todayStatusLabel}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Spaces Grid */}
      <section id="halls" className="mx-auto max-w-7xl px-6 py-14 sm:px-8 lg:py-20">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-(--primary)">
              Incubation Spaces
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-(--text-primary) sm:text-3xl">
              Available campus halls
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-(--text-secondary)">
              Dedicated institutional venues for seminars, mentor reviews,
              hackathons, and team sprints.
            </p>
          </div>

          <Link
            href="/dashboard/schedule"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--primary) hover:underline"
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open schedule timeline</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {halls.map((hall) => {
            const tone =
              hall.slotsAvailableToday === 0
                ? "danger"
                : hall.slotsAvailableToday <= 3
                ? "warning"
                : "success";

            return (
              <RoomCard
                key={hall.id}
                room={hall}
                availabilityLabel={hall.todayStatusLabel}
                availabilityTone={tone}
                onViewDetails={() => setDetailHall(hall)}
                bookHref={`/dashboard/book?roomId=${hall.id}`}
              />
            );
          })}
        </div>
      </section>

      {/* Hall Details Modal */}
      {detailHall && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailHall(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-(--border) bg-(--surface) p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const profile = getHallProfile(detailHall.name, detailHall.code);
              return (
                <>
                  <div className="flex items-start justify-between gap-4 border-b border-(--border) pb-4">
                    <div>
                      <span className="font-mono text-xs text-(--primary)">
                        {detailHall.code}
                      </span>
                      <h3 className="mt-0.5 text-lg font-semibold text-(--text-primary)">
                        {detailHall.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailHall(null)}
                      aria-label="Close hall details"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-(--border) text-(--text-secondary) hover:bg-(--surface-elevated)"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-4 text-sm">
                    <p className="text-(--text-primary)">
                      {detailHall.description || profile.tagline}
                    </p>

                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-(--border) bg-(--surface-elevated) p-3.5 text-xs">
                      <div className="flex items-center gap-2 text-(--text-primary)">
                        <Users className="h-4 w-4 text-(--text-secondary)" />
                        <span className="tabular-nums font-medium">
                          {detailHall.capacity} seats
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-(--text-primary)">
                        <MapPin className="h-4 w-4 text-(--text-secondary)" />
                        <span>{detailHall.location || profile.floor}</span>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-(--text-secondary)">
                        Included facilities
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.amenities.map((a) => (
                          <span
                            key={a}
                            className="inline-flex items-center gap-1 rounded-md border border-(--border) bg-(--surface-elevated) px-2.5 py-1 text-xs text-(--text-primary)"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                            {a}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex justify-end gap-2 border-t border-(--border) pt-4">
                    <button
                      type="button"
                      onClick={() => setDetailHall(null)}
                      className="rf-btn rf-btn-secondary"
                    >
                      Close
                    </button>
                    <Link
                      href={`/dashboard/book?roomId=${detailHall.id}`}
                      className="rf-btn rf-btn-primary"
                    >
                      Check availability
                    </Link>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </>
  );
}
