import { useEffect, useRef } from "react";
import { logger as defaultLogger } from "../../Logger";

const logger = defaultLogger.child({ label: "useMediaSessionMute" });

// The part of navigator.mediaSession the mute key uses
export type MediaSessionLike = {
  metadata: MediaMetadata | null;
  playbackState: MediaSessionPlaybackState;
  setActionHandler: (
    action: "play" | "pause",
    handler: (() => void) | null,
  ) => void;
};

const defaultMediaSession = (): MediaSessionLike | undefined =>
  "mediaSession" in navigator ? navigator.mediaSession : undefined;

const defaultCreateAudio = (): HTMLAudioElement => new Audio();

export const SILENCE_SAMPLE_RATE = 8000;
export const SILENCE_SECONDS = 10;

// A WAV of silence: mono, 16-bit samples, all zero. The operating system
// only routes the media keys to a page that is playing audible media, and
// Chrome wants that media unmuted, at a volume above zero, with an audio
// track and longer than about five seconds. Silence passes.
export const silentWav = (
  seconds: number = SILENCE_SECONDS,
  sampleRate: number = SILENCE_SAMPLE_RATE,
): Uint8Array => {
  const channels = 1;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataLength = Math.round(seconds * sampleRate) * blockAlign;
  const bytes = new Uint8Array(44 + dataLength);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      bytes[offset + i] = text.codePointAt(i)!;
    }
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bytesPerSample * 8, true);
  ascii(36, "data");
  view.setUint32(40, dataLength, true);
  return bytes;
};

export const silentWavDataUri = (
  seconds: number = SILENCE_SECONDS,
  sampleRate: number = SILENCE_SAMPLE_RATE,
): string => {
  const bytes = silentWav(seconds, sampleRate);
  let binary = "";
  // In chunks: a single fromCodePoint over the whole file is too many arguments
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCodePoint(...bytes.subarray(i, i + chunk));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
};

let silenceUri: string | undefined;
const silence = () => {
  silenceUri ??= silentWavDataUri();
  return silenceUri;
};

// The keyboard's play/pause key as a mute key while in a call. The operating
// system routes hardware media keys to the page's media session whatever
// frame or tab has focus, so this works with the sheet focused where a
// document-level hotkey wouldn't. Both actions toggle, since the system
// sends whichever it thinks applies. The session's metadata names the
// puzzle, which is what the system's media overlay then shows.
//
// The only audio a call plays is the other people on it, so alone on a call
// the page plays nothing and the system would route the key elsewhere. A
// silent loop plays for as long as the call lasts to keep the session alive.
// Playing it is allowed because the user clicked Join.
export default function useMediaSessionMute({
  inCall,
  title,
  onToggleMute,
  mediaSession = defaultMediaSession(),
  createAudio = defaultCreateAudio,
}: {
  inCall: boolean;
  title: string;
  onToggleMute: () => void;
  mediaSession?: MediaSessionLike | undefined;
  createAudio?: () => HTMLAudioElement;
}) {
  const onToggleMuteRef = useRef(onToggleMute);
  useEffect(() => {
    onToggleMuteRef.current = onToggleMute;
  }, [onToggleMute]);

  useEffect(() => {
    if (!inCall || !mediaSession) {
      return undefined;
    }
    const toggle = () => onToggleMuteRef.current();
    mediaSession.setActionHandler("play", toggle);
    mediaSession.setActionHandler("pause", toggle);

    const audio = createAudio();
    audio.loop = true;
    audio.src = silence();
    audio.play().catch((error: unknown) => {
      logger.debug("silent loop did not play", { error });
    });
    mediaSession.playbackState = "playing";

    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      mediaSession.playbackState = "none";
      mediaSession.setActionHandler("play", null);
      mediaSession.setActionHandler("pause", null);
    };
  }, [inCall, mediaSession, createAudio]);

  useEffect(() => {
    if (!inCall || !mediaSession || typeof MediaMetadata === "undefined") {
      return undefined;
    }
    mediaSession.metadata = new MediaMetadata({ title });
    return () => {
      mediaSession.metadata = null;
    };
  }, [inCall, title, mediaSession]);
}
