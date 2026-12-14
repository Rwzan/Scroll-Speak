import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GeneratedReader } from "@/components/reader/GeneratedReader";
import { ReaderStage } from "@/components/reader/ReaderStage";
import { StageFallback } from "@/components/reader/StageFallback";
import { getPassage, getTopic, library } from "@/content";
import { defaultDb } from "@/db";
import { getSharedPassage } from "@/lib/community";
import { isGeneratedId } from "@/lib/my-passages";
import type { Passage } from "@/lib/schemas/passage";

type Params = PageProps<"/read/[passageId]">["params"];

/** A shared passage, or null (no database, not found, hidden, or the database is down). */
async function loadShared(id: string): Promise<Passage | null> {
  const db = defaultDb();
  if (!db) return null;
  try {
    return await getSharedPassage(db, id);
  } catch (e) {
    console.error("[library] could not load a passage:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Prerender every curated passage at build time. */
export async function generateStaticParams() {
  return library.map((p) => ({ passageId: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/read/[passageId]">): Promise<Metadata> {
  const { passageId } = await params;
  const passage = getPassage(passageId);
  if (!passage && isGeneratedId(passageId)) return { title: "Your passage · Scroll & Speak", robots: { index: false } };
  return { title: passage ? `${passage.title} · Scroll & Speak` : "Passage not found · Scroll & Speak" };
}

/**
 * `params` is read inside <Suspense> (Next.js instant navigation): the empty
 * dark stage is the shared App Shell, so a click on any passage link shows the
 * stage at once and the passage fills in. Curated passages are prerendered
 * by generateStaticParams, so a page load gets the full passage in the HTML.
 */
export default function ReadPage({ params }: PageProps<"/read/[passageId]">) {
  return (
    <Suspense fallback={<StageFallback />}>
      <Reader params={params} />
    </Suspense>
  );
}

async function Reader({ params }: { params: Params }) {
  const { passageId } = await params;
  const passage = getPassage(passageId);
  // Generated passages: from the shared library (any device, ADR-28), else from this browser.
  if (!passage && isGeneratedId(passageId)) {
    const shared = await loadShared(passageId);
    const sharedTopic = shared && getTopic(shared.topicId);
    if (shared && sharedTopic) {
      return <ReaderStage key={shared.id} passage={shared} topicName={sharedTopic.name} topicColor={sharedTopic.color} />;
    }
    return <GeneratedReader id={passageId} />;
  }
  const topic = passage && getTopic(passage.topicId);
  // Unknown ids render the 404 page. With Cache Components the HTTP status
  // stays 200 (streamed) and Next.js adds <meta name="robots" content="noindex">.
  if (!passage || !topic) notFound();

  const subtopic = topic.subtopics.find((s) => s.id === passage.subtopicId);

  return (
    <ReaderStage
      key={passage.id}
      passage={passage}
      topicName={topic.name}
      topicColor={topic.color}
      subtopicName={subtopic?.name}
    />
  );
}
