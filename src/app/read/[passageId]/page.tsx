import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GeneratedReader } from "@/components/reader/GeneratedReader";
import { ReaderStage } from "@/components/reader/ReaderStage";
import { StageFallback } from "@/components/reader/StageFallback";
import { getPassage, getTopic, library } from "@/content";
import { isGeneratedId } from "@/lib/my-passages";

type Params = PageProps<"/read/[passageId]">["params"];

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
  // Generated passages live in this browser until Phase 7 (ARCHITECTURE.md §3.5).
  if (!passage && isGeneratedId(passageId)) return <GeneratedReader id={passageId} />;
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
