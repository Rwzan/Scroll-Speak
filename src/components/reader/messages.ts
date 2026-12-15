import type { RecognitionProblem } from "@/hooks/useSpeechRecognition";

/** User-facing speech messages (wording from the legacy app, made browser-neutral). */
export const SPEECH_MESSAGES = {
  cannotSpeak: "Your browser can't play speech here.",
  listening: "Listening: read out loud. Words it hears are underlined; red only means it didn't catch them.",
  checkPausedForListen: "Check me is off while the voice reads, so it doesn't count the voice as yours.",
  recognition: {
    unsupported: "“Check me” needs Chrome or Edge. Other browsers don't support speech recognition yet.",
    blocked:
      "The microphone is blocked on this page. Allow microphone access in your browser's site settings, then try again.",
    "no-microphone": "No microphone was found. Connect one and try again.",
    network: "“Check me” needs an internet connection: the browser sends speech to its recognition service.",
    unavailable: "The microphone isn't available here.",
  } satisfies Record<RecognitionProblem, string>,
};
