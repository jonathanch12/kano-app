"use client";

import { useRef, useState } from "react";
import { Calendar } from "lucide-react";
import { useBoardRole } from "@/components/boards/BoardRoleContext";
import { AssigneeAvatarStack } from "@/components/cards/AssigneeAvatarStack";
import { CardMetaRow } from "@/components/cards/CardMetaRow";
import { cn } from "@/lib/cn";
import { clampDragTilt, shouldAnimateDrag } from "@/lib/dragPhysics";
import type { BoardCard } from "@/lib/types";

export interface CardItemProps {
  card: BoardCard;
  today?: string;
  isTouchDragging?: boolean;
  isPending?: boolean;
  onSelect?: (card: BoardCard) => void;
  onDragStart?: (e: React.DragEvent, cardId: string) => void;
  onTouchStart?: (e: React.TouchEvent, cardId: string) => void;
}

/** Draggable Kanban task card with River Glass styling, buoyant drag feedback, and assignees. */
export function CardItem({
  card,
  today,
  isTouchDragging = false,
  isPending = false,
  onSelect,
  onDragStart,
  onTouchStart,
}: CardItemProps) {
  const { can } = useBoardRole();
  const allowEditCards = can("edit_cards");
  const [isMouseDragging, setIsMouseDragging] = useState(false);
  const [justSettled, setJustSettled] = useState(false);
  const [tiltDeg, setTiltDeg] = useState(0);
  const lastXRef = useRef<number | null>(null);

  const isDragging = isTouchDragging || isMouseDragging;

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const handleDragStart = (e: React.DragEvent) => {
    setIsMouseDragging(true);
    setJustSettled(false);
    lastXRef.current = e.clientX;
    onDragStart?.(e, card.card_id);
  };

  const handleDrag = (e: React.DragEvent) => {
    if (!shouldAnimateDrag(prefersReducedMotion()) || e.clientX === 0) {
      return;
    }
    if (lastXRef.current !== null) {
      const vx = e.clientX - lastXRef.current;
      if (Math.abs(vx) > 0.5) {
        setTiltDeg(clampDragTilt(vx));
      }
    }
    lastXRef.current = e.clientX;
  };

  const handleDragEnd = () => {
    setIsMouseDragging(false);
    setTiltDeg(0);
    lastXRef.current = null;
    if (shouldAnimateDrag(prefersReducedMotion())) {
      setJustSettled(true);
    }
  };

  return (
    <li
      data-card-id={card.card_id}
      data-column-id={card.column_id}
      draggable={allowEditCards ? !isPending : undefined}
      onDragStart={allowEditCards && onDragStart ? handleDragStart : undefined}
      onDrag={allowEditCards ? handleDrag : undefined}
      onDragEnd={allowEditCards ? handleDragEnd : undefined}
      onTouchStart={allowEditCards && onTouchStart ? (e) => onTouchStart(e, card.card_id) : undefined}
      onContextMenu={(e) => {
        if (isTouchDragging) {
          e.preventDefault();
        }
      }}
      onClick={() => onSelect?.(card)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.(card);
        }
      }}
      onAnimationEnd={() => setJustSettled(false)}
      role="button"
      tabIndex={0}
      style={
        isDragging && tiltDeg !== 0
          ? { transform: `translateY(-4px) scale(1.035) rotate(${tiltDeg.toFixed(1)}deg)` }
          : undefined
      }
      className={cn(
        "river-glass-strong rounded-3xl p-3.5 hover:-translate-y-0.5 hover:border-cedar/40 focus-visible:outline-2 focus-visible:outline-cedar cursor-pointer select-none [-webkit-touch-callout:none] flex flex-col gap-2",
        isDragging && "scale-[1.035] -translate-y-1 shadow-buoy border-cedar opacity-95 z-20",
        justSettled && "animate-buoy-settle",
        isPending && "opacity-60"
      )}
    >
      <p className="text-sm font-medium text-ink line-clamp-3 break-words">
        {card.title}
      </p>

      <CardMetaRow card={card} today={today} />

      {card.due_date ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Calendar className="size-3.5" aria-hidden="true" />
            <span>{card.due_date}</span>
          </span>
        </div>
      ) : null}

      <AssigneeAvatarStack assignees={card.assignees} />
    </li>
  );
}
