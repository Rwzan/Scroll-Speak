// Phase 0 placeholder. Phase 4 replaces this with the book intro and topic grid.
// The original app is preserved in legacy/index.html.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="font-heading text-4xl tracking-wide">Scroll &amp; Speak</h1>
      <p className="font-serif text-xl italic text-muted-foreground">
        A new edition is being bound.
      </p>
      <p className="font-arabic text-lg" lang="ar" dir="rtl">
        اقرأ، استمع، وتحدّث
      </p>
    </main>
  );
}
