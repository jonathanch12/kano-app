import { Move, Search, Tag, Users } from "lucide-react";
import type { FeatureIconName, WelcomeFeature } from "@/lib/welcomeContent";

const FEATURE_ICONS: Record<FeatureIconName, typeof Move> = {
  Move,
  Tag,
  Users,
  Search,
};

interface FeatureCardProps {
  feature: WelcomeFeature;
}

/** Single feature card displayed in the Welcome page features grid. */
export function FeatureCard({ feature }: FeatureCardProps) {
  const Icon = FEATURE_ICONS[feature.icon];

  return (
    <div className="river-glass rounded-3xl p-6 flex flex-col gap-3 min-w-0 hover:-translate-y-1">
      <div
        aria-hidden="true"
        className="size-11 rounded-2xl bg-cedar-soft text-cedar inline-flex items-center justify-center shrink-0"
      >
        <Icon className="size-5" strokeWidth={1.75} />
      </div>
      <h3 className="font-display text-lg font-normal text-ink">{feature.title}</h3>
      <p className="text-sm text-ink-muted max-w-prose leading-relaxed">{feature.description}</p>
    </div>
  );
}
