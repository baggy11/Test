import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Empty states get real design attention because they are the *first* thing a
 * new user sees on every screen. The pattern: a soft glyph, one factual line of
 * what would live here, and exactly one action — never an apology.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-14",
        className,
      )}
    >
      {icon && (
        <div
          className={cn(
            "flex items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground",
            compact ? "size-9 [&_svg]:size-4" : "size-12 [&_svg]:size-5",
          )}
        >
          {icon}
        </div>
      )}
      <div className="space-y-1">
        <p className={cn("font-medium text-foreground", compact ? "text-[13px]" : "text-[15px]")}>
          {title}
        </p>
        {description && (
          <p
            className={cn(
              "mx-auto max-w-sm text-pretty leading-relaxed text-muted-foreground",
              compact ? "text-[12px]" : "text-[13px]",
            )}
          >
            {description}
          </p>
        )}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
