/** The empty reading stage, shown for the instant moment before a passage renders. */
export function StageFallback() {
  return (
    <section
      aria-label="Reading stage"
      aria-busy="true"
      className="fixed inset-0 z-30 bg-[radial-gradient(120%_90%_at_50%_38%,var(--stage),var(--stage-deep)_72%)]"
    >
      <div aria-hidden="true" className="ornament-column absolute inset-y-0 left-0 opacity-85" />
      <div aria-hidden="true" className="ornament-column absolute inset-y-0 right-0 opacity-85" />
    </section>
  );
}
