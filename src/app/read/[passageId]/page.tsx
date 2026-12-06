import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReaderStage } from "@/components/reader/ReaderStage";
import { StageFallback } from "@/components/reader/StageFallback";
import { getPassage, getTopic, library } from "@/content";

type Params = PageProps<"/read/[passageId]">["params"];

/** Prerender every curated passage at build time. */
export async function generateStaticParams() {
  return library.map((p) => ({ passageId: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/read/[passageId]">): Promise<Metadata> {
  const { passageId } = await params;
  const passage = getPassage(passageId);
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
