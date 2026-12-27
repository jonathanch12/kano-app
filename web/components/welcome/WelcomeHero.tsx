import { WelcomeActions } from "@/components/welcome/WelcomeActions";
import { WELCOME_COPY } from "@/lib/welcomeContent";

/** Hero section for the public Welcome page. */
export function WelcomeHero() {
  return (
    <section
      aria-labelledby="welcome-hero-title"
      className="mx-auto w-full max-w-3xl px-4 py-14 md:py-20 flex flex-col items-center text-center gap-5 min-w-0"
    >
      <span className="animate-drift river-glass inline-flex items-center h-7 px-3.5 rounded-full text-xs font-medium text-cedar">
        {WELCOME_COPY.heroEyebrow}
      </span>
      <h1
        id="welcome-hero-title"
        className="font-display text-2xl md:text-5xl font-light tracking-tight leading-[1.08] text-ink"
      >
        {WELCOME_COPY.heroHeadline}
      </h1>
      <p className="text-base text-ink-muted max-w-prose leading-relaxed">
        {WELCOME_COPY.heroSubheadline}
      </p>
      <WelcomeActions placement="hero" />
    </section>
  );
}
