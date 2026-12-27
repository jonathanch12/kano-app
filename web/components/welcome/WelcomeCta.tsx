import { WelcomeActions } from "@/components/welcome/WelcomeActions";
import { WELCOME_COPY } from "@/lib/welcomeContent";

/** Bottom call-to-action panel on the Welcome page. */
export function WelcomeCta() {
  return (
    <section
      aria-labelledby="welcome-cta-title"
      className="mx-auto w-full max-w-5xl px-4 pb-16 min-w-0"
    >
      <div className="river-glass-strong rounded-[32px] p-8 md:p-10 flex flex-col items-center text-center gap-4 min-w-0">
        <h2
          id="welcome-cta-title"
          className="font-display text-xl md:text-2xl font-normal text-ink"
        >
          {WELCOME_COPY.ctaHeading}
        </h2>
        <p className="text-sm text-ink-muted max-w-prose">
          {WELCOME_COPY.ctaSubheading}
        </p>
        <WelcomeActions placement="cta" />
      </div>
    </section>
  );
}
