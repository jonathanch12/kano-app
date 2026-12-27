import React from "react";
import { cn } from "@/lib/cn";

export type BaseBadgeVariant = "gray" | "blue" | "green" | "red" | "yellow";

export interface BaseBadgeProps {
  variant?: BaseBadgeVariant;
  className?: string;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<BaseBadgeVariant, string> = {
  gray: "bg-sunken text-ink-muted border-line",
  blue: "bg-primary-100 text-primary-700 border-primary-200",
  green: "bg-success-soft text-success border-success/20",
  red: "bg-danger-soft text-danger-ink border-danger/20",
  yellow: "bg-warning-soft text-warning-ink border-warning/25",
};

/** Shared status and role badge using Kano V17 theme-aware semantic color tokens. */
export function BaseBadge({ variant = "gray", className, children }: BaseBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center h-6 px-2.5 rounded-full border text-xs font-medium tabular-nums",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
