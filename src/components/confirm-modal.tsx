"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "primary",
  loading = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      return;
    }
    previousFocusRef.current?.focus?.();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-(--border) bg-(--surface) p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              variant === "danger"
                ? "border-(--danger-border) bg-(--danger-bg) text-(--danger-text)"
                : "border-(--border) bg-(--primary-soft) text-(--primary)"
            }`}
          >
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="confirm-modal-title"
              className="text-base font-semibold text-(--text-primary)"
            >
              {title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-(--text-secondary)">
              {description}
            </p>
          </div>
        </div>

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-(--border) pt-4">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rf-btn rf-btn-secondary"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`rf-btn ${
              variant === "danger"
                ? "bg-red-600 text-white hover:bg-red-700"
                : "rf-btn-primary"
            }`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export const ConfirmModal = ConfirmDialog;

export function AccessRestricted({
  requiredRole,
}: {
  requiredRole: string;
}) {
  return (
    <div className="mx-auto max-w-lg py-12">
      <div className="rf-card p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-(--danger-border) bg-(--danger-bg) text-(--danger-text)">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-heading mt-4 text-lg font-bold text-(--text-primary)">
          Access restricted
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-(--text-secondary)">
          This area requires {requiredRole} privileges. Contact an administrator
          if you believe you need access.
        </p>
        <Link href="/dashboard" className="rf-btn rf-btn-primary mt-6">
          Return to overview
        </Link>
      </div>
    </div>
  );
}
