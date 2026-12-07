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

/**
 * The legacy app's `words` rule, plus curly apostrophes read as straight ones
 * (so "world’s" matches the recognised "world's").
 */
export function normalizeWord(text: string): string {
  return text.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']/g, "");
}

/** What to send to speech synthesis when a word is tapped (legacy rule; curly apostrophes become '). */
export function speakableWord(text: string): string {
  return text.replace(/[’‘]/g, "'").replace(/[^A-Za-z0-9'\-]/g, "");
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

export type SpeechText = {
  /** What Listen sends to speech synthesis: words joined by spaces, paragraphs by a blank line. */
  text: string;
  /** Character offset in `text` where each token starts (index = token index). */
  starts: number[];
};

/**
 * Builds the Listen text from the tokens so that a speech `boundary` event's
 * charIndex maps back to the exact word being spoken.
 */
export function speechText(tokens: readonly Token[]): SpeechText {
  let text = "";
  const starts: number[] = [];
  tokens.forEach((t, i) => {
    if (i > 0) text += t.paragraph !== tokens[i - 1].paragraph ? "\n\n" : " ";
    starts.push(text.length);
    text += t.text;
  });
  return { text, starts };
}

/** The token whose text contains character `charIndex` (or the last one before it). -1 if none. */
export function tokenAtChar(starts: readonly number[], charIndex: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= charIndex) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}
