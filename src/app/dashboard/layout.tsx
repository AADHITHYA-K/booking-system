
import { Suspense } from "react";
import DashboardShell from "@/components/dashboard-shell";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl">
            <LoadingSkeleton rows={4} />
          </div>
        }
      >
        {children}
      </Suspense>
    </DashboardShell>
  );
}
