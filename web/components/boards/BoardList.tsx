"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid, Plus } from "lucide-react";
import { BaseBadge } from "@/components/shared/BaseBadge";
import { BaseButton } from "@/components/shared/BaseButton";
import { ErrorPanel } from "@/components/shared/ErrorPanel";
import { CreateBoardModal } from "@/components/boards/CreateBoardModal";
import { useBoardPatches } from "@/hooks/useBoardPatches";
import { applyBoardPatches } from "@/lib/boardPatches";
import { formatCount } from "@/lib/format";
import { ROLE_VARIANT } from "@/lib/roles";
import type { BoardSummary } from "@/lib/types";

export interface BoardListProps {
  initialBoards: BoardSummary[];
  initialError?: string | null;
}

/** Dashboard board list with role badges, empty state, error retry, and create modal. */
export function BoardList({ initialBoards, initialError = null }: BoardListProps) {
  const router = useRouter();
  const [boards, setBoards] = useState<BoardSummary[]>(initialBoards);
  const [createOpen, setCreateOpen] = useState(false);
  const patches = useBoardPatches();
  const shown = applyBoardPatches(boards, patches);

  if (initialError) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="font-display text-2xl font-normal text-ink mb-4">Your boards</h1>
        <ErrorPanel message={initialError} onRetry={() => router.refresh()} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-7">
        <h1 className="font-display text-2xl md:text-3xl font-normal text-ink">Your boards</h1>
        <BaseButton onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Create board</span>
        </BaseButton>
      </div>

      {shown.length === 0 ? (
        <div className="river-glass-strong rounded-[32px] p-12 text-center flex flex-col items-center gap-3">
          <LayoutGrid className="size-12 text-cedar" aria-hidden="true" />
          <h2 className="font-display text-xl font-normal text-ink">No boards yet</h2>
          <p className="text-sm text-ink-muted">
            Create your first board to start organizing tasks.
          </p>
          <BaseButton onClick={() => setCreateOpen(true)}>Create board</BaseButton>
        </div>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {shown.map((board) => (
            <li key={board.board_id} className="min-w-0">
              <Link
                href={`/boards/${board.board_id}`}
                className="river-glass block rounded-3xl p-5 hover:-translate-y-1 hover:shadow-buoy hover:border-cedar/40 transition-all duration-300 min-h-[44px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-lg font-normal text-ink break-words min-w-0">
                    {board.name}
                  </span>
                  <BaseBadge variant={ROLE_VARIANT[board.my_role]}>
                    {board.my_role}
                  </BaseBadge>
                </div>
                <p className="mt-2.5 text-xs text-ink-muted tabular-nums flex flex-wrap items-center gap-1.5">
                  <span>{formatCount(board.member_count, "member")}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatCount(board.card_count, "card")}</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateBoardModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(newBoard) => setBoards((prev) => [newBoard, ...prev])}
      />
    </div>
  );
}
