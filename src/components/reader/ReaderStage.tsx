"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { toast } from "sonner";
import { useReadingSpeed, useTextScale } from "@/hooks/useReadingSpeed";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useTeleprompter } from "@/hooks/useTeleprompter";
import { addWord, deleteWord, saveCompletion, saveProgress, saveQuizAnswer, useWordList } from "@/lib/history";
import { selectionFor } from "@/lib/picker";
import { choosePassage, clearResume, getSelection, openPassage, peekResume, previousFor } from "@/lib/reading-session";
import type { Passage, VocabEntry } from "@/lib/schemas/passage";
import { missedWords } from "@/lib/speech/missedWords";
import { groupByParagraph, speakableWord, speechText, tokenAtChar, tokenize } from "@/lib/teleprompter/tokenize";
import { hasWord } from "@/lib/words";
import { Countdown } from "./Countdown";
import { EndScreen } from "./EndScreen";
import { SPEECH_MESSAGES } from "./messages";
import { ProgressScrubber } from "./ProgressScrubber";
import { ReaderControls } from "./ReaderControls";
import { ReaderHeader } from "./ReaderHeader";
import { Teleprompter } from "./Teleprompter";

type Props = {
  passage: Passage;
  topicName: string;
  topicColor: string;
  subtopicName?: string;
};

const WORD_RATE = 0.8;
const PASSAGE_RATE = 0.95;
const noSubscribe = () => () => {};

/**
 * Composition root for reading (ARCHITECTURE.md §3.1). Render it with
 * `key={passage.id}` so each passage gets a fresh engine, countdown and speech state.
 */
export function ReaderStage({ passage, topicName, topicColor, subtopicName }: Props) {
  const router = useRouter();
  const [wpm, setWpm] = useReadingSpeed();
  const [textScale, setTextScale] = useTextScale();
  const wordList = useWordList();

  const tokens = useMemo(() => tokenize(passage.paragraphs), [passage.paragraphs]);
  const paragraphs = useMemo(() => groupByParagraph(tokens), [tokens]);
  const words = useMemo(() => tokens.map((t) => t.normalized), [tokens]);
  const listenText = useMemo(() => speechText(tokens), [tokens]);

  const { speak, cancel: cancelSpeech } = useSpeechSynthesis();
  const {
    listening: checking,
    saidIndices,
    error: checkError,
    start: startChecking,
    stop: stopChecking,
    reset: resetChecking,
  } = useSpeechRecognition({ words });

  /** "Listen" (the whole passage) is playing; tapping one word does not count. */
  const [listening, setListening] = useState(false);
  /** The word the voice is on during Listen (from boundary events), or -1. */
  const [spokenIndex, setSpokenIndex] = useState(-1);
  /** Shown after the last line. */
  const [end, setEnd] = useState<{ saidCount: number; checked: boolean } | null>(null);
  const usedCheckMe = useRef(false);

  // "Continue reading" start point; read once on the client (sessionStorage).
  const [startAt] = useState(() => (typeof window === "undefined" ? 0 : peekResume(passage.id)));
  const previousId = useSyncExternalStore(noSubscribe, () => previousFor(passage.id), () => null);

  useEffect(() => {
    openPassage(passage.id);
    clearResume();
  }, [passage.id]);

  useEffect(() => {
    if (checkError) toast.error(SPEECH_MESSAGES.recognition[checkError.problem]);
  }, [checkError]);

  const stopListening = useCallback(() => {
    cancelSpeech();
    setListening(false);
    setSpokenIndex(-1);
  }, [cancelSpeech]);

  /** Restart (button, R or "Read it again"): stop speech, forget what was said, hide the end screen. */
  const handleRestart = useCallback(() => {
    setEnd(null);
    stopListening();
    resetChecking();
    usedCheckMe.current = false;
  }, [stopListening, resetChecking]);

  const handleEnded = () => {
    const checked = usedCheckMe.current;
    saveCompletion({
      passageId: passage.id,
      topicId: passage.topicId,
      completedAt: new Date().toISOString(),
      saidCount: saidIndices.size,
      wordCount: tokens.length,
    });
    setEnd({ saidCount: saidIndices.size, checked });
  };

  const {
    viewportRef,
    textRef,
    lineRef,
    progressRef,
    elapsedRef,
    totalRef,
    status,
    count,
    toggle,
    pause,
    restart,
    seek,
    seekToWord,
    getProgress,
  } = useTeleprompter({
    wpm,
    startAt,
    onExit: () => router.push("/"),
    onRestart: handleRestart,
    onEnded: handleEnded,
    keyboard: end === null,
  });

  // Remember the place when the tab closes…
  useEffect(() => {
    const save = () => saveProgress(passage.id, getProgress());
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [passage.id, getProgress]);

  // …and when leaving: a layout cleanup, so it runs before the engine's own cleanup
  // (which would make the progress read 0). Next.js keeps visited pages alive in a
  // hidden <Activity> (ADR-6): this also runs on hide, and resets the page for a return.
  useLayoutEffect(
    () => () => {
      saveProgress(passage.id, getProgress());
      setEnd(null);
      setListening(false);
      setSpokenIndex(-1);
      resetChecking();
      usedCheckMe.current = false;
    },
    [passage.id, getProgress, resetChecking],
  );

  const handleToggle = () => {
    toggle();
    if (status === "playing") saveProgress(passage.id, getProgress());
  };

  const handleWordTap = useCallback(
    (index: number) => {
      const word = speakableWord(tokens[index]?.text ?? "");
      if (!word) return;
      pause();
      setListening(false); // a single word replaces "Listen"
      setSpokenIndex(-1);
      if (!speak(word, { rate: WORD_RATE })) toast.error(SPEECH_MESSAGES.cannotSpeak);
    },
    [tokens, pause, speak],
  );

  const handleListen = () => {
    if (listening) {
      stopListening();
      return;
    }
    pause();
    const ok = speak(listenText.text, {
      rate: PASSAGE_RATE,
      onEnd: () => {
        setListening(false);
        setSpokenIndex(-1);
      },
      // Word by word: highlight the spoken word and keep it on the reading line.
      onWord: (charIndex) => {
        const i = tokenAtChar(listenText.starts, charIndex);
        setSpokenIndex(i);
        if (i >= 0) seekToWord(i);
      },
    });
    if (ok) setListening(true);
    else toast.error(SPEECH_MESSAGES.cannotSpeak);
  };

  const handleCheckMe = () => {
    if (checking) {
      stopChecking();
    } else if (startChecking()) {
      usedCheckMe.current = true;
      toast(SPEECH_MESSAGES.listening);
    }
  };

  const goNext = () => {
    const id = choosePassage(selectionFor(passage, getSelection()), passage.id);
    if (!id) return;
    if (id === passage.id) restart(); // only one passage in this choice
    else router.push(`/read/${id}`);
  };

  const goPrevious = () => {
    if (previousId) router.push(`/read/${previousId}`);
  };

  const isSaved = (term: string) => hasWord(wordList, term);
  const toggleVocab = (entry: VocabEntry) =>
    isSaved(entry.term)
      ? deleteWord(entry.term)
      : addWord({
          term: entry.term,
          definition: entry.definition,
          arabic: entry.arabic,
          passageId: passage.id,
          source: "vocabulary",
        });
  const toggleMissed = (term: string) =>
    isSaved(term) ? deleteWord(term) : addWord({ term, passageId: passage.id, source: "missed" });

  const missed = useMemo(() => (end?.checked ? missedWords(tokens, saidIndices) : []), [end, tokens, saidIndices]);

  return (
    <section
      aria-label="Reading stage"
      data-status={status}
      style={{ "--c": topicColor, "--reader-scale": textScale } as CSSProperties}
      className="fixed inset-0 z-30 flex flex-col bg-[radial-gradient(120%_90%_at_50%_38%,var(--stage),var(--stage-deep)_72%)] text-stage-ink"
    >
      <div aria-hidden="true" className="ornament-column absolute inset-y-0 left-0 opacity-85" />
      <div aria-hidden="true" className="ornament-column absolute inset-y-0 right-0 opacity-85" />

      <div className="relative z-10 mx-(--side) flex min-h-0 flex-1 flex-col">
        <ReaderHeader
          topicName={topicName}
          subtopicName={subtopicName}
          aiGenerated={passage.source === "ai"}
          textScale={textScale}
          onTextScale={setTextScale}
        />
        <ProgressScrubber
          ref={progressRef}
          elapsedRef={elapsedRef}
          totalRef={totalRef}
          getProgress={getProgress}
          onSeek={seek}
          className="px-4 sm:px-6"
        />

        <div ref={viewportRef} className="reader-fade relative min-h-0 flex-1 overflow-hidden">
          <Teleprompter
            ref={textRef}
            title={passage.title}
            paragraphs={paragraphs}
            saidIndices={saidIndices}
            spokenIndex={spokenIndex}
            onWordTap={handleWordTap}
          />
          <div
            ref={lineRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 h-0 border-t border-gold/35 before:absolute before:-top-1.5 before:left-2 before:size-[11px] before:rotate-45 before:bg-gold before:content-[''] after:absolute after:-top-1.5 after:right-2 after:size-[11px] after:rotate-45 after:bg-gold after:content-['']"
          />
          {status === "countdown" && <Countdown value={count} />}
        </div>

        {checking && (
          <p className="absolute top-28 right-4 flex items-center gap-2.5 rounded-full border border-stage-line bg-stage-control/90 px-4 py-2 text-base sm:right-6">
            <span className="size-2.5 animate-pulse rounded-full bg-gold-soft" aria-hidden="true" />
            Check me ·{" "}
            <b className="font-semibold text-burgundy tabular-nums dark:text-gold-soft">{saidIndices.size}</b> words said
          </p>
        )}

        <ReaderControls
          status={status}
          wpm={wpm}
          hasPrevious={previousId !== null}
          listening={listening}
          checking={checking}
          onToggle={handleToggle}
          onRestart={restart}
          onPrevious={goPrevious}
          onNext={goNext}
          onSpeed={setWpm}
          onListen={handleListen}
          onCheckMe={handleCheckMe}
        />
      </div>

      {end && (
        <EndScreen
          vocabulary={passage.vocabulary}
          question={passage.comprehensionQuestion}
          onAnswer={(correct) => saveQuizAnswer(passage.id, correct)}
          writeAnotherHref={passage.source === "ai" ? `/generate?topic=${passage.topicId}` : undefined}
          checked={end.checked}
          saidCount={end.saidCount}
          wordCount={tokens.length}
          missed={missed}
          isSaved={isSaved}
          onSpeak={(term) => speak(term, { rate: WORD_RATE }) || toast.error(SPEECH_MESSAGES.cannotSpeak)}
          onToggleVocab={toggleVocab}
          onToggleMissed={toggleMissed}
          onNext={goNext}
          onAgain={restart}
          onBack={() => router.push("/")}
        />
      )}
    </section>
  );
}
