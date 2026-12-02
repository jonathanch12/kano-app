"use client";

import { useCallback } from "react";
import type { Dispatch, SetStateAction } from "react";
import { removeAssigneeFromCard, removeAssigneeFromCards } from "@/lib/assignees";
import type { BoardCard, CardSearchResult, Column } from "@/lib/types";

/** Provide board-state callbacks when a member is removed or demoted to guest. */
export function useMemberEffects(
  setColumns: Dispatch<SetStateAction<Column[]>>,
  setSelectedCard: Dispatch<SetStateAction<BoardCard | null>>,
  setSearchResults: Dispatch<SetStateAction<CardSearchResult[] | null>>
): { onUserLeftCards: (userId: string) => void } {
  const onUserLeftCards = useCallback(
    (userId: string) => {
      setColumns((prev) => removeAssigneeFromCards(prev, userId));
      setSelectedCard((prev) => (prev ? removeAssigneeFromCard(prev, userId) : prev));
      setSearchResults((prev) =>
        prev ? prev.map((card) => removeAssigneeFromCard(card, userId)) : prev
      );
    },
    [setColumns, setSelectedCard, setSearchResults]
  );

  return { onUserLeftCards };
}
