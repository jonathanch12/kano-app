/** Build the board deep-link URL for a card notification. */
export function notificationTarget(n: { board_id: string; card_id: string }): string {
  return `/boards/${encodeURIComponent(n.board_id)}?card=${encodeURIComponent(n.card_id)}`;
}
