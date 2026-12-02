"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { findCardById, resolveCardParam, stripCardParam } from "@/lib/deepLink";
import type { BoardCard, Column } from "@/lib/types";

/**
 * Open a card modal whenever the `card` query parameter changes to a matching
 * card in `columns`, and strip the `card` parameter when that card closes.
 */
export function useCardDeepLink(
  initialCardId: string | null,
  columns: Column[],
  open: (card: BoardCard) => void
): { onModalClose: (closedId: string) => void } {
  const sp = useSearchParams();
  const current =
    sp === null ? initialCardId : resolveCardParam(sp.getAll("card"));
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  const handled = useRef<string | null>(null);
  const openedId = useRef<string | null>(null);

  useEffect(() => {
    if (current === handled.current) {
      return;
    }
    handled.current = current;
    if (current === null) {
      return;
    }
    const card = findCardById(columnsRef.current, current);
    if (card) {
      openedId.current = card.card_id;
      open(card);
    }
  }, [current, open]);

  const onModalClose = useCallback((closedId: string) => {
    if (openedId.current !== closedId) {
      return;
    }
    openedId.current = null;
    handled.current = null;
    window.history.replaceState(
      null,
      "",
      stripCardParam(window.location.href)
    );
  }, []);

  return { onModalClose };
}
