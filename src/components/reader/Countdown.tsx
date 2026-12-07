/**
 * The 3-2-1 before scrolling starts. Visual only: the play button already says
 * what is happening. Never shown with reduced motion (the reader starts idle).
 */
export function Countdown({ value }: { value: number }) {
  return (
    <div
      aria-hidden="true"
      data-testid="countdown"
      className="absolute inset-0 z-10 grid place-items-center font-heading text-[clamp(90px,22vw,200px)] leading-none font-bold text-gold [text-shadow:0_0_40px_color-mix(in_srgb,var(--gold)_40%,transparent)] motion-reduce:hidden"
    >
      {value}
    </div>
  );
}
