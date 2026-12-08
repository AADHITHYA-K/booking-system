import type { ReactNode } from "react";

export function FilterBar({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rf-card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between ${className}`}
    >
      {children}
    </section>
  );
}
