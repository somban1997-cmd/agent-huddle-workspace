import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/** The parts of the browser's speech recognition used here; TypeScript's DOM types lack it. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const ERRORS: Record<string, string> = {
  "not-allowed": "សូមអនុញ្ញាតឲ្យប្រើមីក្រូហ្វូនក្នុង browser រួចសាកម្តងទៀត។",
  "service-not-allowed": "browser នេះមិនអនុញ្ញាតការបញ្ចូលសំឡេងទេ។",
  "audio-capture": "រកមីក្រូហ្វូនមិនឃើញទេ។",
  network: "បញ្ចូលសំឡេងមិនបាន។ សូមពិនិត្យអ៊ីនធឺណិត។",
  "no-speech": "មិនឮសំឡេងទេ។ សូមសាកម្តងទៀត។",
  "language-not-supported": "browser នេះមិនទាន់ស្គាល់សំឡេងភាសាខ្មែរទេ។",
};
const UNSUPPORTED = "browser នេះមិនគាំទ្រការបញ្ចូលសំឡេងទេ។ សូមប្រើ Chrome ឬ Edge។";

/** Adds a spoken phrase after what is already in the message box. */
export function appendSpoken(text: string, spoken: string) {
  const s = spoken.trim();
  if (!s) return text;
  return text && !/\s$/.test(text) ? `${text} ${s}` : text + s;
}

/**
 * Speech to text in the browser. Only finished phrases reach `onPhrase`, so typing while talking
 * is never overwritten; the phrase still being heard is returned as `interim`.
 */
export function useDictation(onPhrase: (phrase: string) => void, lang = "km-KH") {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const current = useRef<Recognition | null>(null);
  const phrase = useRef(onPhrase);
  useEffect(() => {
    phrase.current = onPhrase;
  });

  /** Ends at once and drops anything not finished, e.g. when the message is sent. */
  const cancel = useCallback(() => {
    const rec = current.current;
    current.current = null;
    setListening(false);
    setInterim("");
    rec?.abort();
  }, []);

  useEffect(() => cancel, [cancel]);

  const toggle = useCallback(() => {
    // Stopping lets the browser deliver the last phrase before it ends.
    if (current.current) return current.current.stop();
    const w = window as RecognitionWindow;
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return void toast.error(UNSUPPORTED);

    const rec = new Ctor();
    rec.lang = lang;
    // Chrome on Android repeats earlier words in continuous mode.
    rec.continuous = !/android/i.test(navigator.userAgent);
    rec.interimResults = true;
    rec.onresult = (e) => {
      if (current.current !== rec) return;
      let pending = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) phrase.current(r[0].transcript);
        else pending += r[0].transcript;
      }
      setInterim(pending);
    };
    rec.onerror = (e) => {
      if (current.current !== rec || e.error === "aborted") return;
      toast.error(ERRORS[e.error] ?? "បញ្ចូលសំឡេងមិនបាន។ សូមសាកម្តងទៀត។");
    };
    rec.onend = () => {
      if (current.current !== rec) return;
      current.current = null;
      setListening(false);
      setInterim("");
    };
    current.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      current.current = null;
      toast.error("បញ្ចូលសំឡេងមិនបាន។ សូមសាកម្តងទៀត។");
    }
  }, [lang]);

  return { listening, interim, toggle, cancel };
}
