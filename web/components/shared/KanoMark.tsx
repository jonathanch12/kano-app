/** Shared geometric canoe & paddle brand mark rendered in Header and Footer. */
export function KanoMark() {
  return (
    <svg
      data-testid="kano-mark"
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="size-7 shrink-0 transition-transform duration-500 group-hover:rotate-6"
    >
      <path
        d="M5 17C5 17 9.5 23 16 23C22.5 23 27 17 27 17C27 17 22.5 19.2 16 19.2C9.5 19.2 5 17 5 17Z"
        fill="var(--accent-cedar)"
      />
      <path
        d="M7.5 25.2C10.2 26.2 13 26.2 16 25.2C19 24.2 21.8 24.2 24.5 25.2"
        stroke="var(--ink-primary)"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M12.5 18.5L21.5 6.5"
        stroke="var(--ink-primary)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <ellipse
        cx="22.4"
        cy="5.5"
        rx="2.1"
        ry="3.2"
        transform="rotate(37 22.4 5.5)"
        fill="var(--ink-primary)"
      />
    </svg>
  );
}
