"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface ResponsiveModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Renders as a thumb-friendly Bottom Sheet on mobile (<768px)
 * and as a centered dialog on desktop (>=768px).
 */
export function ResponsiveModal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: ResponsiveModalProps) {
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="responsive-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-[560px] max-h-[90dvh] flex flex-col bg-surface rounded-t-2xl md:rounded-2xl border border-border shadow-xl overflow-hidden pb-safe md:pb-0"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Mobile grabber bar */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="w-10 h-1 rounded-full bg-border-strong" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2
              id="responsive-modal-title"
              className="text-base font-semibold text-ink-primary leading-snug"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface-subtle flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>

        {/* Optional sticky footer */}
        {footer && (
          <div className="px-5 py-3.5 border-t border-border bg-surface shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
