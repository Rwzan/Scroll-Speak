/**
 * Phase 5 manual check (ARCHITECTURE.md §5): asks a running server for 10
 * passages across topics and the three lengths, checks each with
 * Passage.parse, and writes them to samples/ to read next to the curated ones.
 *
 *   npm run build && npm run start      (with GOOGLE_GENERATIVE_AI_API_KEY in .env.local)
 *   npm run sample:passages [-- http://localhost:3000]
 *
 * Uses 10 generations from this IP's daily allowance.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { Passage } from "../src/lib/schemas/passage.ts";

const base = process.argv[2] ?? "http://localhost:3000";

const requests = [
  { topicId: "space", length: "short" },
  { topicId: "body", length: "standard" },
  { topicId: "history", subject: "The House of Wisdom in Baghdad", length: "standard" },
  { topicId: "mind", length: "long" },
  { topicId: "nature", subject: "Date palms", region: "Arabian Peninsula", length: "standard" },
  { topicId: "money", subject: "Market day", region: "West Africa", length: "short" },
  { topicId: "lang", subject: "Words English borrowed from Arabic", length: "long" },
  { topicId: "tech", length: "standard" },
  { topicId: "history", region: "Andes", length: "long" },
  { topicId: "space", subject: "Star names from Arabic astronomers", length: "standard" },
];

const out: string[] = [`# Generated samples, ${new Date().toISOString()}`, ""];
let failures = 0;

for (const [i, body] of requests.entries()) {
  const started = Date.now();
  const res = await fetch(`${base}/api/passages/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const json = await res.json();
  const label = `${i + 1}. ${JSON.stringify(body)}: ${res.status} in ${seconds}s`;
  console.log(label);
  out.push(`## ${label}`, "");

  const parsed = Passage.safeParse(json);
  if (!res.ok || !parsed.success) {
    failures += 1;
    out.push("```json", JSON.stringify(json, null, 2), "```", "");
    continue;
  }
  const p = parsed.data;
  const words = p.paragraphs.join(" ").split(/\s+/).length;
  out.push(`### ${p.title}`, `*${p.subject}* · ${words} words`, "", ...p.paragraphs.flatMap((x) => [x, ""]));
  out.push("| Term | Definition | Arabic | Part of speech |", "| --- | --- | --- | --- |");
  for (const v of p.vocabulary) out.push(`| ${v.term} | ${v.definition} | ${v.arabic} | ${v.partOfSpeech ?? ""} |`);
  const q = p.comprehensionQuestion!;
  out.push("", `**Q:** ${q.question}`, ...q.options.map((o, j) => `- ${j === q.answerIndex ? "**✓**" : "◦"} ${o}`));
  out.push("", `*${q.explanation}*`, "");
}

mkdirSync("samples", { recursive: true });
const file = `samples/passages-${new Date().toISOString().replace(/[:.]/g, "-")}.md`;
writeFileSync(file, out.join("\n"));
console.log(`\n${requests.length - failures} of ${requests.length} passed Passage.parse. Written to ${file}`);
process.exitCode = failures ? 1 : 0;
