import type { Voiceprint } from "./speakerScore";
import type {
  TranscriberDevice,
  TranscriberRequest,
  TranscriberResponse,
} from "./transcriberProtocol";

// The transcriber worker, from the page's side: load the model once, then
// transcribe one batch of utterances at a time. Terminating it is the only
// way to give its memory back.
export default class Transcriber {
  private worker: Worker;

  private nextId = 0;

  private pending = new Map<
    number,
    {
      resolve: (result: { text: string; ms: number; dropped: number }) => void;
      reject: (error: Error) => void;
    }
  >();

  private enrolling = new Map<
    number,
    {
      resolve: (voiceprint: Voiceprint) => void;
      reject: (error: Error) => void;
    }
  >();

  private loading:
    | {
        resolve: (loadMs: number) => void;
        reject: (error: Error) => void;
      }
    | undefined;

  // Called if the worker itself dies (crashes, or runs out of memory)
  onCrash?: (error: Error) => void;

  constructor() {
    this.worker = new Worker(
      new URL("./transcriber.worker.ts", import.meta.url),
    );
    this.worker.addEventListener(
      "message",
      (event: MessageEvent<TranscriberResponse>) => this.handle(event.data),
    );
    this.worker.addEventListener("error", (event) => {
      const error = new Error(event.message || "Transcriber worker crashed");
      this.failAll(error);
      this.onCrash?.(error);
    });
  }

  private send(request: TranscriberRequest, transfer: Transferable[] = []) {
    this.worker.postMessage(request, transfer);
  }

  private handle(response: TranscriberResponse) {
    switch (response.type) {
      case "loaded":
        this.loading?.resolve(response.loadMs);
        this.loading = undefined;
        break;
      case "result":
        this.pending.get(response.id)?.resolve(response);
        this.pending.delete(response.id);
        break;
      case "enrolled":
        this.enrolling.get(response.id)?.resolve(response.voiceprint);
        this.enrolling.delete(response.id);
        break;
      case "error": {
        const error = new Error(response.message);
        if (response.id === undefined) {
          this.loading?.reject(error);
          this.loading = undefined;
        } else {
          this.pending.get(response.id)?.reject(error);
          this.pending.delete(response.id);
          this.enrolling.get(response.id)?.reject(error);
          this.enrolling.delete(response.id);
        }
        break;
      }
      default:
        response satisfies never;
    }
  }

  private failAll(error: Error) {
    this.loading?.reject(error);
    this.loading = undefined;
    this.pending.forEach(({ reject }) => reject(error));
    this.pending.clear();
    this.enrolling.forEach(({ reject }) => reject(error));
    this.enrolling.clear();
  }

  // Loads the model from baseUrl (see voiceModelLocation), and with speaker
  // the own-voice gate's model too; resolves with how long that took, in ms
  load(
    baseUrl: string,
    device: TranscriberDevice = "wasm",
    { speaker = false }: { speaker?: boolean } = {},
  ): Promise<number> {
    return new Promise((resolve, reject) => {
      this.loading = { resolve, reject };
      this.send({ type: "load", baseUrl, device, speaker });
    });
  }

  // Transcribes 16 kHz mono utterances as one input. The buffers move to
  // the worker, so the caller mustn't use them afterwards.
  // With a voiceprint, utterances that aren't that speaker are dropped
  // first (and counted in dropped)
  transcribe(
    utterances: Float32Array[],
    vocabulary: string[],
    voiceprint?: Voiceprint,
  ): Promise<{ text: string; ms: number; dropped: number }> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send(
        {
          type: "transcribe",
          id,
          utterances,
          vocabulary,
          ...(voiceprint ? { voiceprint } : {}),
        },
        utterances.map((u) => u.buffer),
      );
    });
  }

  // A voiceprint from recordings of the speaker (16 kHz), after load. The
  // buffers move to the worker.
  enrol(recordings: Float32Array[]): Promise<Voiceprint> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.enrolling.set(id, { resolve, reject });
      this.send(
        { type: "enrol", id, recordings },
        recordings.map((r) => r.buffer),
      );
    });
  }

  terminate() {
    this.worker.terminate();
    this.failAll(new Error("Transcriber stopped"));
  }
}
