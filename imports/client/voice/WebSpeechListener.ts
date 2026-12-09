// Transcription by the browser's own on-device speech recognition
// (SpeechRecognition with processLocally), where the device check found it
// works: Chrome, with its English language pack installed. Never the cloud
// version, which sends audio to Google or Apple.

type SpeechResultList = ArrayLike<
  ArrayLike<{ transcript: string }> & { isFinal: boolean }
>;
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  phrases?: unknown[];
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
  addEventListener(
    type: "result",
    fn: (e: { resultIndex: number; results: SpeechResultList }) => void,
  ): void;
  addEventListener(type: "error", fn: (e: { error: string }) => void): void;
  addEventListener(type: "end", fn: () => void): void;
};
export type RecognitionConstructor = new () => Recognition;
type PhraseConstructor = new (phrase: string, boost: number) => unknown;

const LANGS = ["en-US"];
// How much to favour a vocabulary word, and how many to pass at most
const PHRASE_BOOST = 5;
const MAX_PHRASES = 100;

export function recognitionConstructor(): RecognitionConstructor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor & { available?: unknown };
    webkitSpeechRecognition?: RecognitionConstructor & { available?: unknown };
  };
  const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  // Only browsers that can say whether it runs on the device
  return SR && typeof SR.available === "function" ? SR : undefined;
}

type RecognitionStatics = {
  available(options: {
    langs: string[];
    processLocally: boolean;
  }): Promise<string>;
  install?(options: {
    langs: string[];
    processLocally: boolean;
  }): Promise<boolean>;
};

// Whether English recognition runs on this device, installing the
// language pack if it can be (that needs the user's click, so call it
// straight from one)
export async function installOnDeviceRecognition(): Promise<boolean> {
  const SR = recognitionConstructor() as unknown as
    | RecognitionStatics
    | undefined;
  if (!SR) return false;
  // Headless Chrome crashes the tab on available() (see capability.ts)
  if (navigator.webdriver) return false;
  try {
    const options = { langs: LANGS, processLocally: true };
    if ((await SR.available(options)) === "available") return true;
    return SR.install ? await SR.install(options) : false;
  } catch {
    return false;
  }
}

// Listens to a track, handing over each final transcript. Recognition
// stops on its own now and then; this starts it again until stopped.
export default class WebSpeechListener {
  private recognition: Recognition | undefined;

  private stopped = false;

  private vocabulary: string[] = [];

  constructor(
    private track: MediaStreamTrack,
    private onTranscript: (text: string) => void,
    private onFail: (error: string) => void,
    private SR: RecognitionConstructor | undefined = recognitionConstructor(),
  ) {}

  start(vocabulary: string[]) {
    this.vocabulary = vocabulary;
    this.stopped = false;
    this.begin();
  }

  // New words mean a new recognition, since phrases are set at the start
  setVocabulary(vocabulary: string[]) {
    if (vocabulary.join("\n") === this.vocabulary.join("\n")) return;
    this.vocabulary = vocabulary;
    if (this.recognition) this.recognition.abort();
  }

  stop() {
    this.stopped = true;
    this.recognition?.abort();
    this.recognition = undefined;
  }

  private begin() {
    if (!this.SR || this.stopped) return;
    const recognition = new this.SR();
    recognition.lang = LANGS[0]!;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.processLocally = true;
    const Phrase = (
      window as unknown as { SpeechRecognitionPhrase?: PhraseConstructor }
    ).SpeechRecognitionPhrase;
    if (Phrase && "phrases" in recognition) {
      recognition.phrases = this.vocabulary
        .slice(0, MAX_PHRASES)
        .map((word) => new Phrase(word, PHRASE_BOOST));
    }
    recognition.addEventListener("result", (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i]!;
        if (result.isFinal && result[0]?.transcript.trim()) {
          this.onTranscript(result[0].transcript.trim());
        }
      }
    });
    recognition.addEventListener("error", (e) => {
      // Silence and aborts are routine; anything else means it can't run
      if (!["no-speech", "aborted"].includes(e.error)) {
        this.stopped = true;
        this.onFail(e.error);
      }
    });
    recognition.addEventListener("end", () => {
      // One stopped and replaced already (a pause and resume) stays ended
      if (this.recognition !== recognition) return;
      this.recognition = undefined;
      if (!this.stopped) this.begin();
    });
    this.recognition = recognition;
    recognition.start(this.track);
  }
}
