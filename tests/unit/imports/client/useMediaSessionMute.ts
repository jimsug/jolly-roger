import { cleanup, renderHook } from "@testing-library/react";
import { assert } from "chai";
import sinon from "sinon";
import useMediaSessionMute, {
  SILENCE_SAMPLE_RATE,
  SILENCE_SECONDS,
  silentWav,
  silentWavDataUri,
} from "../../../../imports/client/hooks/useMediaSessionMute";

type Handler = (() => void) | null;

// A stand-in for navigator.mediaSession that records its handlers
const fakeMediaSession = () => {
  const handlers: Record<string, Handler | undefined> = {};
  return {
    metadata: null as MediaMetadata | null,
    playbackState: "none" as MediaSessionPlaybackState,
    handlers,
    setActionHandler: (action: "play" | "pause", handler: Handler) => {
      handlers[action] = handler;
    },
  };
};

// Real audio elements whose play and pause are stubbed, so the test hears
// nothing and sees what the hook asked of them
const audioFactory = (play: () => Promise<void> = () => Promise.resolve()) => {
  const created: {
    audio: HTMLAudioElement;
    play: sinon.SinonStub;
    pause: sinon.SinonStub;
  }[] = [];
  const createAudio = () => {
    const audio = document.createElement("audio");
    created.push({
      audio,
      play: sinon.stub(audio, "play").callsFake(play),
      pause: sinon.stub(audio, "pause"),
    });
    return audio;
  };
  return { created, createAudio };
};

// The tests run under StrictMode, which mounts twice: the first mount's loop
// has to be stopped, and the last one is the loop in use
const liveLoop = (created: ReturnType<typeof audioFactory>["created"]) => {
  assert.isNotEmpty(created);
  created.slice(0, -1).forEach(({ pause }) => sinon.assert.calledOnce(pause));
  return created.at(-1)!;
};

const ascii = (bytes: Uint8Array, offset: number, length: number) =>
  String.fromCodePoint(...bytes.subarray(offset, offset + length));

describe("useMediaSessionMute", function () {
  const original = Object.getOwnPropertyDescriptor(navigator, "mediaSession");
  let session: ReturnType<typeof fakeMediaSession>;
  // Read afresh each time, as a null check narrows the field for good
  const metadataTitle = () => session.metadata?.title;

  beforeEach(function () {
    session = fakeMediaSession();
    Object.defineProperty(navigator, "mediaSession", {
      value: session,
      configurable: true,
    });
  });

  afterEach(function () {
    cleanup();
    sinon.restore();
    if (original) {
      Object.defineProperty(navigator, "mediaSession", original);
    } else {
      delete (navigator as { mediaSession?: unknown }).mediaSession;
    }
  });

  it("registers play and pause as a mute toggle on join and clears them on leave", function () {
    let toggles = 0;
    const { createAudio } = audioFactory();
    const { rerender } = renderHook(
      ({ inCall }: { inCall: boolean }) =>
        useMediaSessionMute({
          inCall,
          title: "Thermodynamic Pastries",
          onToggleMute: () => {
            toggles += 1;
          },
          createAudio,
        }),
      { initialProps: { inCall: false } },
    );
    assert.isUndefined(session.handlers.play);
    assert.isUndefined(session.handlers.pause);
    assert.isNull(session.metadata);
    assert.equal(session.playbackState, "none");

    rerender({ inCall: true });
    assert.equal(metadataTitle(), "Thermodynamic Pastries");
    assert.equal(session.playbackState, "playing");
    session.handlers.play!();
    assert.equal(toggles, 1);
    session.handlers.pause!();
    assert.equal(toggles, 2);

    rerender({ inCall: false });
    assert.isNull(session.handlers.play);
    assert.isNull(session.handlers.pause);
    assert.isNull(session.metadata);
    assert.equal(session.playbackState, "none");
  });

  it("keeps a silent loop playing for the call so the key reaches the page when alone", function () {
    const { created, createAudio } = audioFactory();
    const { rerender } = renderHook(
      ({ inCall, title }: { inCall: boolean; title: string }) =>
        useMediaSessionMute({
          inCall,
          title,
          onToggleMute: () => undefined,
          createAudio,
        }),
      { initialProps: { inCall: false, title: "One" } },
    );
    assert.lengthOf(created, 0);

    rerender({ inCall: true, title: "One" });
    assert.lengthOf(created, 1);
    const { audio, play, pause } = created[0]!;
    assert.isTrue(audio.loop);
    assert.match(audio.src, /^data:audio\/wav;base64,/);
    assert.equal(audio.volume, 1);
    sinon.assert.calledOnce(play);
    sinon.assert.notCalled(pause);

    // A new title names the puzzle without restarting the loop
    rerender({ inCall: true, title: "Two" });
    assert.equal(metadataTitle(), "Two");
    assert.lengthOf(created, 1);
    sinon.assert.calledOnce(play);

    rerender({ inCall: false, title: "Two" });
    sinon.assert.calledOnce(pause);
    assert.isNull(audio.getAttribute("src"));
    assert.lengthOf(created, 1);
  });

  it("stops the loop when it goes away mid-call", function () {
    const { created, createAudio } = audioFactory();
    const { unmount } = renderHook(() =>
      useMediaSessionMute({
        inCall: true,
        title: "Thermodynamic Pastries",
        onToggleMute: () => undefined,
        createAudio,
      }),
    );
    assert.isFunction(session.handlers.play);
    const loop = liveLoop(created);
    sinon.assert.notCalled(loop.pause);
    unmount();
    assert.isNull(session.handlers.play);
    assert.isNull(session.handlers.pause);
    assert.equal(session.playbackState, "none");
    sinon.assert.calledOnce(loop.pause);
    assert.isNull(loop.audio.getAttribute("src"));
  });

  it("still takes the key when the browser refuses to play the loop", async function () {
    const { created, createAudio } = audioFactory(() =>
      Promise.reject(new DOMException("no gesture", "NotAllowedError")),
    );
    renderHook(() =>
      useMediaSessionMute({
        inCall: true,
        title: "Thermodynamic Pastries",
        onToggleMute: () => undefined,
        createAudio,
      }),
    );
    // Let the rejection settle; the hook catches it
    await Promise.resolve();
    liveLoop(created);
    assert.isFunction(session.handlers.play);
    assert.equal(session.playbackState, "playing");
  });

  it("does nothing where the browser has no media session", function () {
    Object.defineProperty(navigator, "mediaSession", {
      value: undefined,
      configurable: true,
    });
    const { created, createAudio } = audioFactory();
    renderHook(() =>
      useMediaSessionMute({
        inCall: true,
        title: "Thermodynamic Pastries",
        onToggleMute: () => undefined,
        createAudio,
      }),
    );
    assert.isUndefined(session.handlers.play);
    assert.lengthOf(created, 0);
  });

  describe("silentWav", function () {
    it("is a mono 16-bit PCM file of zero samples with a sound RIFF header", function () {
      const bytes = silentWav();
      const view = new DataView(bytes.buffer);
      const dataLength = SILENCE_SECONDS * SILENCE_SAMPLE_RATE * 2;
      assert.lengthOf(bytes, 44 + dataLength);
      assert.equal(ascii(bytes, 0, 4), "RIFF");
      assert.equal(view.getUint32(4, true), 36 + dataLength);
      assert.equal(ascii(bytes, 8, 4), "WAVE");
      assert.equal(ascii(bytes, 12, 4), "fmt ");
      assert.equal(view.getUint32(16, true), 16);
      assert.equal(view.getUint16(20, true), 1);
      assert.equal(view.getUint16(22, true), 1);
      assert.equal(view.getUint32(24, true), SILENCE_SAMPLE_RATE);
      assert.equal(view.getUint32(28, true), SILENCE_SAMPLE_RATE * 2);
      assert.equal(view.getUint16(32, true), 2);
      assert.equal(view.getUint16(34, true), 16);
      assert.equal(ascii(bytes, 36, 4), "data");
      assert.equal(view.getUint32(40, true), dataLength);
      assert.isTrue(bytes.subarray(44).every((byte) => byte === 0));
    });

    it("takes a length and rate", function () {
      const bytes = silentWav(2, 1000);
      const view = new DataView(bytes.buffer);
      assert.lengthOf(bytes, 44 + 4000);
      assert.equal(view.getUint32(24, true), 1000);
      assert.equal(view.getUint32(40, true), 4000);
    });

    it("round-trips through the data URI", function () {
      const uri = silentWavDataUri(1, 500);
      const prefix = "data:audio/wav;base64,";
      assert.isTrue(uri.startsWith(prefix));
      const decoded = atob(uri.slice(prefix.length));
      assert.lengthOf(decoded, 44 + 1000);
      assert.equal(decoded.slice(0, 4), "RIFF");
      assert.equal(decoded.slice(36, 40), "data");
    });
  });
});
