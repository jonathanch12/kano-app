import { PreviewCard } from "@/components/welcome/PreviewCard";
import type { PreviewColumnSample } from "@/lib/welcomeContent";

interface PreviewColumnProps {
  column: PreviewColumnSample;
}

/** Decorative sample column rendered inside the welcome board preview. */
export function PreviewColumn({ column }: PreviewColumnProps) {
  return (
    <div className="w-72 shrink-0 md:w-auto bg-sunken border border-line rounded-3xl p-3 flex flex-col gap-2.5">
      <div className="px-2 py-1 flex items-center justify-between gap-2">
        <p className="font-display text-base font-normal text-ink">{column.title}</p>
        <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-surface border border-line text-xs font-medium text-ink-muted tabular-nums">
          {column.cards.length}
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
        {column.cards.map((card) => (
          <PreviewCard key={card.id} card={card} />
        ))}
      </div>
    </div>
  );
}
