"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useEffectEvent,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { MicIcon, MicOffIcon, PlayIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useReadingSpeed, useTextScale } from "@/hooks/useReadingSpeed";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useTeleprompter } from "@/hooks/useTeleprompter";
import {
  addWord,
  deleteWord,
  saveCompletion,
  saveProgress,
  saveQuizAnswer,
  useWordList,
} from "@/lib/history";
import { selectionFor } from "@/lib/picker";
import {
  choosePassage,
  clearResume,
  getSelection,
  openPassage,
  peekResume,
  previousFor,
} from "@/lib/reading-session";
import type { Passage, VocabEntry } from "@/lib/schemas/passage";
import { missedWords } from "@/lib/speech/missedWords";
import {
  groupByParagraph,
  speakableWord,
  speechText,
  tokenAtChar,
  tokenize,
} from "@/lib/teleprompter/tokenize";
import { markTapTipSeen, useTapTipSeen } from "@/lib/tips";
import { hasWord } from "@/lib/words";
import { Countdown } from "./Countdown";
import { EndScreen } from "./EndScreen";
import { SPEECH_MESSAGES } from "./messages";
import { ProgressScrubber } from "./ProgressScrubber";
import { ReaderControls } from "./ReaderControls";
import { ReaderHeader } from "./ReaderHeader";
import { ReportDialog } from "./ReportDialog";
import { Teleprompter } from "./Teleprompter";

type Props = {
  passage: Passage;
  topicName: string;
  topicColor: string;
  subtopicName?: string;
};

/** With "Check me" on, how long to wait at the end for the last word to be recognised. */
const LAST_WORD_GRACE_MS = 3000;
const WORD_RATE = 0.8;
const PASSAGE_RATE = 0.95;
const noSubscribe = () => () => {};

/**
 * Composition root for reading (ARCHITECTURE.md §3.1). Render it with
 * `key={passage.id}` so each passage gets a fresh engine, countdown and speech state.
 */
export function ReaderStage({
  passage,
  topicName,
  topicColor,
  subtopicName,
}: Props) {
  const router = useRouter();
  const [wpm, setWpm] = useReadingSpeed();
  const [textScale, setTextScale] = useTextScale();
  const wordList = useWordList();

  const tokens = useMemo(
    () => tokenize(passage.paragraphs),
    [passage.paragraphs],
  );
  const paragraphs = useMemo(() => groupByParagraph(tokens), [tokens]);
  const words = useMemo(() => tokens.map((t) => t.normalized), [tokens]);
  const listenText = useMemo(() => speechText(tokens), [tokens]);

  const { speak, cancel: cancelSpeech } = useSpeechSynthesis();
  const {
    supported: speechSupported,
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
  const [end, setEnd] = useState<{
    saidCount: number;
    checked: boolean;
  } | null>(null);
  const usedCheckMe = useRef(false);
  /** "Check me" was used in this reading: words passed without being heard show in red. */
  const [marking, setMarking] = useState(false);
  /** The first word "Check me" judges: where it was switched on (0 when reading aloud from the top). */
  const [markFrom, setMarkFrom] = useState(0);
  /** A speech problem shown beside the controls until dismissed (it needs reading, not a 4 s toast). */
  const [speechNote, setSpeechNote] = useState<string | null>(null);
  /** The last line was held, but "Check me" hasn't heard the last word yet: give it a moment. */
  const [awaitingLast, setAwaitingLast] = useState(false);
  const tipSeen = useTapTipSeen();
  const [reporting, setReporting] = useState(false);
  /** H key: hear the line on the reading line (set below, once the engine helpers exist). */
  const hearLineRef = useRef<() => void>(() => {});

  // "Continue reading" start point; read once on the client (sessionStorage).
  const [startAt] = useState(() =>
    typeof window === "undefined" ? 0 : peekResume(passage.id),
  );
  const previousId = useSyncExternalStore(
    noSubscribe,
    () => previousFor(passage.id),
    () => null,
  );

  useEffect(() => {
    openPassage(passage.id);
    clearResume();
  }, [passage.id]);

  // A recognition problem (mic blocked, no mic, offline): say so beside the controls, and stop
  // judging. Without a working mic, words would otherwise keep turning red. (Adjusted while
  // rendering, once per problem, rather than in an effect.)
  const [handledErrorId, setHandledErrorId] = useState(0);
  if (checkError && checkError.id !== handledErrorId) {
    setHandledErrorId(checkError.id);
    setSpeechNote(SPEECH_MESSAGES.recognition[checkError.problem]);
    setMarking(false);
  }

  const stopListening = useCallback(() => {
    cancelSpeech();
    setListening(false);
    setSpokenIndex(-1);
  }, [cancelSpeech]);

  /**
   * Restart (button, R or "Read it again"): stop the voice, forget what was said, hide the end
   * screen. If "Check me" is still listening, it keeps judging the new reading from the top.
   */
  const handleRestart = useCallback(() => {
    setEnd(null);
    stopListening();
    resetChecking();
    setMarkFrom(0);
    usedCheckMe.current = checking;
    setMarking(checking);
    setAwaitingLast(false);
  }, [stopListening, resetChecking, checking]);

  const lastIndex = tokens.length - 1;
  /** The words "Check me" judged: from where it was switched on to the end. */
  const judged = tokens.length - markFrom;
  const saidJudged = () => [...saidIndices].filter((i) => i >= markFrom).length;

  const finishReading = () => {
    const said = saidJudged();
    // Check me counts only if it really listened: a blocked mic that heard nothing is no score.
    const checked = usedCheckMe.current && (marking || said > 0);
    saveCompletion({
      passageId: passage.id,
      topicId: passage.topicId,
      completedAt: new Date().toISOString(),
      saidCount: said,
      wordCount: tokens.length,
    });
    markTapTipSeen(); // one passage in, the tip has done its job
    setEnd({ saidCount: said, checked });
  };
  const finishReadingEvent = useEffectEvent(finishReading);

  /**
   * After the last line has been held long enough to read it. With "Check me"
   * listening, wait a little longer for the recogniser to catch the last word
   * (results arrive a moment after the words are said).
   */
  const handleEnded = () => {
    if (checking && !saidIndices.has(lastIndex)) setAwaitingLast(true);
    else finishReading();
  };

  useEffect(() => {
    if (!awaitingLast) return;
    const heard = saidIndices.has(lastIndex);
    const id = window.setTimeout(
      () => {
        setAwaitingLast(false);
        finishReadingEvent();
      },
      heard ? 0 : LAST_WORD_GRACE_MS,
    );
    return () => window.clearTimeout(id);
  }, [awaitingLast, saidIndices, lastIndex]);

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
    begin,
    pause,
    restart,
    seek,
    seekToWord,
    getProgress,
    currentWordIndex,
    currentLineWords,
  } = useTeleprompter({
    wpm,
    startAt,
    onExit: () => router.push("/"),
    onRestart: handleRestart,
    onEnded: handleEnded,
    keyboard: end === null,
    onHearLine: () => hearLineRef.current(),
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
      setMarking(false);
      setMarkFrom(0);
      setSpeechNote(null);
      setAwaitingLast(false);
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
      markTapTipSeen(); // they found it: no need for the tip again
      pause();
      setListening(false); // a single word replaces "Listen"
      setSpokenIndex(-1);
      if (!speak(word, { rate: WORD_RATE }))
        toast.error(SPEECH_MESSAGES.cannotSpeak);
    },
    [tokens, pause, speak],
  );

  // Keyboard equivalent of tapping words: H speaks the whole line on the reading line.
  useEffect(() => {
    hearLineRef.current = () => {
      const line = currentLineWords()
        .map((i) => tokens[i]?.text ?? "")
        .join(" ");
      if (!line) return;
      markTapTipSeen();
      pause();
      setListening(false);
      setSpokenIndex(-1);
      if (!speak(line, { rate: WORD_RATE }))
        toast.error(SPEECH_MESSAGES.cannotSpeak);
    };
  });

  const handleListen = () => {
    if (listening) {
      stopListening();
      return;
    }
    // The voice would be heard by "Check me" and counted as the reader's words.
    if (checking) {
      stopChecking();
      toast(SPEECH_MESSAGES.checkPausedForListen);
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

  /** Switches "Check me" on; it judges only from the line on the reading line onwards. */
  const startCheckMe = (from: number): boolean => {
    if (listening) stopListening();
    setSpeechNote(null);
    if (!startChecking()) return false;
    setMarkFrom(from);
    usedCheckMe.current = true;
    setMarking(true);
    toast(SPEECH_MESSAGES.listening);
    return true;
  };

  const handleCheckMe = () => {
    if (checking) stopChecking();
    else
      startCheckMe(
        status === "idle" && getProgress() === 0 ? 0 : currentWordIndex(),
      );
  };

  /** "Read aloud": Check me on, then the countdown, from where the reader is. */
  const readAloud = () => {
    if (checking || startCheckMe(getProgress() === 0 ? 0 : currentWordIndex()))
      begin();
  };

  const goNext = () => {
    const selection = selectionFor(passage, getSelection());
    // A subtopic can run dry (e.g. its last shared passage was just reported): then the whole topic.
    const id =
      choosePassage(selection, passage.id) ??
      (selection.subtopicId
        ? choosePassage(
            { topicId: selection.topicId, subtopicId: null },
            passage.id,
          )
        : null);
    if (!id) return;
    if (id === passage.id)
      restart(); // only one passage in this choice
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
    isSaved(term)
      ? deleteWord(term)
      : addWord({ term, passageId: passage.id, source: "missed" });

  const missed = useMemo(
    () =>
      end?.checked ? missedWords(tokens.slice(markFrom), saidIndices) : [],
    [end, tokens, saidIndices, markFrom],
  );

  // One polite line for screen readers: what the stage is doing now.
  const announcement = end
    ? ""
    : checking && status === "playing"
      ? "Reading. Check me is listening."
      : (
          {
            idle: "Ready to read.",
            countdown: "Starting.",
            playing: "Reading.",
            paused: "Paused.",
            ended: "",
          } as const
        )[status];

  return (
    <section
      aria-label="Reading stage"
      data-status={status}
      style={
        { "--c": topicColor, "--reader-scale": textScale } as CSSProperties
      }
      className="group/stage fixed inset-0 z-30 flex flex-col bg-[radial-gradient(120%_90%_at_50%_38%,var(--stage),var(--stage-deep)_72%)] text-stage-ink"
    >
      <div
        aria-hidden="true"
        className="ornament-column absolute inset-y-0 left-0 opacity-85"
      />
      <div
        aria-hidden="true"
        className="ornament-column absolute inset-y-0 right-0 opacity-85"
      />
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {/* Behind the end screen, the stage is out of reach (focus, clicks, screen readers). */}
      <div
        inert={end !== null}
        className="relative z-10 mx-(--side) flex min-h-0 flex-1 flex-col"
      >
        <div className="[@media(max-height:520px)]:group-data-[status=playing]/stage:hidden">
          <ReaderHeader
            topicName={topicName}
            subtopicName={subtopicName}
            aiGenerated={passage.source === "ai"}
            textScale={textScale}
            onTextScale={setTextScale}
            onReport={() => {
              pause();
              setReporting(true);
            }}
          />
        </div>
        <ProgressScrubber
          ref={progressRef}
          elapsedRef={elapsedRef}
          totalRef={totalRef}
          getProgress={getProgress}
          onSeek={seek}
          className="px-4 sm:px-6"
        />

        {/* The text area; the start panel sits over it but outside the fade mask. */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={viewportRef}
            className="reader-fade relative min-h-0 flex-1 overflow-hidden"
          >
            {/* The reading band: one line tall, behind the line being read (the engine sets top and --line-h). */}
            <div
              ref={lineRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 h-(--line-h,2.5rem) -translate-y-1/2 border-y border-gold/30 bg-gold/[0.07] before:absolute before:top-1/2 before:left-1 before:size-[9px] before:-translate-y-1/2 before:rotate-45 before:bg-gold before:content-[''] after:absolute after:top-1/2 after:right-1 after:size-[9px] after:-translate-y-1/2 after:rotate-45 after:bg-gold after:content-['']"
            />
            <Teleprompter
              ref={textRef}
              title={passage.title}
              paragraphs={paragraphs}
              saidIndices={saidIndices}
              spokenIndex={spokenIndex}
              markMissed={marking}
              markFrom={markFrom}
              onWordTap={handleWordTap}
            />
            {status === "countdown" && <Countdown value={count} />}
          </div>
          {status === "idle" && !end && (
            <StartPanel
              resume={startAt > 0}
              speechSupported={speechSupported}
              showTip={!tipSeen}
              onPlay={begin}
              onReadAloud={readAloud}
            />
          )}
        </div>

        {speechNote && (
          <p
            role="status"
            className="mx-auto mt-2 flex max-w-[640px] items-start gap-2 rounded-lg border border-burgundy/40 bg-stage-control px-4 py-2.5 text-[15px] leading-snug dark:border-gold/40"
          >
            <MicOffIcon
              className="mt-0.5 size-4 shrink-0 text-burgundy dark:text-gold-soft"
              aria-hidden="true"
            />
            <span className="flex-1">{speechNote}</span>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setSpeechNote(null)}
              className="-my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-stage-mute hover:text-stage-ink"
            >
              <XIcon className="size-4" />
            </button>
          </p>
        )}

        <ReaderControls
          status={status}
          wpm={wpm}
          hasPrevious={previousId !== null}
          listening={listening}
          checking={checking}
          heardCount={saidJudged()}
          speechSupported={speechSupported}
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
          writeAnotherHref={
            passage.source === "ai"
              ? `/generate?topic=${passage.topicId}`
              : undefined
          }
          checked={end.checked}
          saidCount={end.saidCount}
          wordCount={judged}
          missed={missed}
          isSaved={isSaved}
          onSpeak={(term) =>
            speak(term, { rate: WORD_RATE }) ||
            toast.error(SPEECH_MESSAGES.cannotSpeak)
          }
          onToggleVocab={toggleVocab}
          onToggleMissed={toggleMissed}
          onNext={goNext}
          onAgain={restart}
          onBack={() => router.push("/")}
        />
      )}
      {passage.source === "ai" && (
        <ReportDialog
          passageId={passage.id}
          open={reporting}
          onOpenChange={setReporting}
          onReported={goNext}
        />
      )}
    </section>
  );
}

/**
 * Before reading: the reader chooses how to start. "Read aloud" switches
 * "Check me" on first, and says what its marks mean, before anything is judged.
 */
function StartPanel({
  resume,
  speechSupported,
  showTip,
  onPlay,
  onReadAloud,
}: {
  resume: boolean;
  speechSupported: boolean;
  showTip: boolean;
  onPlay: () => void;
  onReadAloud: () => void;
}) {
  return (
    <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center px-3">
      <div className="flex w-full max-w-[560px] flex-col items-center gap-3 rounded-2xl border border-gold/50 bg-stage-control/95 px-4 py-4 text-center shadow-[0_18px_40px_-24px_rgb(0_0_0/0.6)] backdrop-blur-sm sm:px-6">
        <div className="flex w-full flex-wrap justify-center gap-2.5">
          <Button
            onClick={onPlay}
            className="seal h-12 flex-1 gap-2 rounded-full bg-primary px-6 font-heading text-[15px] tracking-wide text-primary-foreground hover:bg-primary hover:brightness-110 sm:flex-none"
          >
            <PlayIcon className="size-4 fill-current" aria-hidden="true" />{" "}
            {resume ? "Continue" : "Start reading"}
          </Button>
          {speechSupported && (
            <Button
              variant="outline"
              onClick={onReadAloud}
              className="h-12 flex-1 gap-2 rounded-full border-burgundy/60 bg-transparent px-5 font-heading text-[15px] tracking-wide text-burgundy hover:bg-burgundy/8 hover:text-burgundy sm:flex-none dark:border-gold/60 dark:text-gold-soft dark:hover:bg-gold/10 dark:hover:text-gold-soft"
            >
              <MicIcon className="size-4" aria-hidden="true" /> Read aloud
            </Button>
          )}
        </div>
        <p className="text-[15px] leading-snug text-pretty text-stage-mute">
          {speechSupported
            ? "Read aloud turns on Check me: words it hears are underlined, and words it misses turn red. It’s a hint, not a grade: browsers miss words."
            : "Check me (reading aloud) needs Chrome or Edge. You can still read along and listen."}
          {showTip && " Tap any word to hear it."}
        </p>
      </div>
    </div>
  );
}
