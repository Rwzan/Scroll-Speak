import Link from "next/link";
import { getPassages, topics } from "@/content";

// Temporary home page (Phases 0–3): a plain list so every passage is reachable.
// Phase 4 replaces it with the book intro, topic grid and subtopic sheet.
// The original app is preserved in legacy/index.html.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 p-8">
      <header className="text-center">
        <h1 className="font-heading text-4xl tracking-wide">Scroll &amp; Speak</h1>
        <p className="font-serif text-xl italic text-muted-foreground">A new edition is being bound.</p>
        <p className="font-arabic text-lg" lang="ar" dir="rtl">
          اقرأ، استمع، وتحدّث
        </p>
      </header>

      <nav aria-label="Passages" className="grid gap-6 sm:grid-cols-2">
        {topics.map((topic) => (
          <section key={topic.id}>
            <h2 className="font-heading text-lg" style={{ color: topic.color }}>
              {topic.name}
            </h2>
            <ul className="mt-1 space-y-0.5">
              {getPassages(topic.id).map((p) => (
                <li key={p.id}>
                  <Link href={`/read/${p.id}`} className="underline-offset-4 hover:underline">
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </main>
  );
}
