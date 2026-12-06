export type Token = {
  /** Global index across all paragraphs: one index space for highlighting and speech matching. */
  index: number;
  /** The word as displayed, punctuation included. */
  text: string;
  /** Lowercase letters, digits and apostrophes only: what speech recognition is compared against. */
  normalized: string;
  /** Which paragraph the token belongs to. */
  paragraph: number;
};

/** Same rule as the legacy app's `words` array. */
export function normalizeWord(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9']/g, "");
}

/** What to send to speech synthesis when a single word is tapped (legacy rule). */
export function speakableWord(text: string): string {
  return text.replace(/[^A-Za-z0-9'\-]/g, "");
}

export function tokenize(paragraphs: readonly string[]): Token[] {
  const tokens: Token[] = [];
  paragraphs.forEach((paragraph, p) => {
    for (const text of paragraph.split(/\s+/)) {
      if (!text) continue;
      tokens.push({ index: tokens.length, text, normalized: normalizeWord(text), paragraph: p });
    }
  });
  return tokens;
}

/** Tokens grouped by paragraph, for rendering one <p> per paragraph. */
export function groupByParagraph(tokens: readonly Token[]): Token[][] {
  const groups: Token[][] = [];
  for (const token of tokens) (groups[token.paragraph] ??= []).push(token);
  return groups.filter(Boolean);
}
