---
status: follow-ups done
files:
  - imports/client/audio/micTap.ts
  - imports/client/hooks/useCallState.ts
  - imports/client/hooks/fork/useBrowserCallOwner.ts
  - imports/client/hooks/useSpeakingPeers.ts
  - imports/lib/fork/dingwordMatch.ts
  - imports/lib/models/ChatNotifications.ts
  - imports/lib/fork/chatNotificationFields.ts
  - imports/lib/models/mediasoup/Peers.ts
  - imports/server/findDingwordRecipients.ts
  - imports/server/hooks/ChatNotificationHooks.ts
  - imports/server/hooks/TagNotificationHooks.ts
  - imports/lib/models/PuzzleNotifications.ts
  - imports/server/methods/reportCallSpeech.ts
  - imports/server/publications/voiceDingwordVocabulary.ts
  - imports/server/voiceDingwordsAllowed.ts
  - imports/lib/voiceModel.ts
  - imports/client/voice/useVoiceTranscription.ts
  - imports/client/voice/VoiceScheduler.ts
  - imports/client/components/VoiceTranscriptionSettings.tsx
  - imports/client/components/VoiceDingsReceiveSettings.tsx
  - imports/client/components/VoiceDingwordsNudge.tsx
  - imports/client/components/ReadingCheck.tsx
  - imports/client/voice/readingScript.ts
  - imports/client/voice/speakerScore.ts
  - imports/client/voice/transcriber.worker.ts
  - imports/client/voice/WebSpeechListener.ts
  - imports/client/voice/webSpeechSession.ts
  - imports/client/voice/capability.ts
  - imports/client/voice/speechWindows.ts
  - imports/client/voice/transcriberProtocol.ts
  - imports/client/voice/UtteranceChunker.ts
  - imports/lib/voiceSamplePassage.ts
  - imports/server/methods/configureVoiceSamplePassage.ts
  - imports/client/components/TranscriptionTest.tsx
  - imports/client/voice/transcriptionTest.ts
  - imports/server/voiceModelBaseUrl.ts
  - imports/client/voice/useDeviceCheck.ts
  - imports/client/components/VoiceDeviceStatus.tsx
  - imports/client/components/VoiceTranscriptionBadge.tsx
  - imports/client/components/fork/call/SelfVoiceExtras.tsx
  - imports/client/components/SetUpDeviceDialog.tsx
  - imports/client/components/VoiceSamplePanel.tsx
  - imports/client/voice/persistStorage.ts
updated: 2026-12-22T10:30:00Z
---

# Voice dingwords (plan)

Dingwords fire on chat messages and tags. This extends them to calls: if
someone says one of your dingwords in a puzzle's call, you get a
notification naming the speaker and the puzzle, with a short snippet around
the word.

Transcription is opportunistic. It runs in the speaker's browser, on devices
that can afford it, and backs off quietly when they can't. It's best effort,
never a guarantee, and never at the expense of call audio. It's opt-in on
both sides, and the full transcript never leaves the speaker's machine.

## Shape

```
speaker's browser (opted in, capable device)        server
  mic MediaStream (muting already disables the track)
   -> mic tap on the call's AudioContext
   -> chunker (AudioWorklet, 16 kHz, cut on silence)
   -> transcriber worker (whisper, or on-device Web Speech)
   -> optional own-voice gate (enrolled voiceprint, local only)
   -> local prefilter against the vocabulary
   -> ~20-word window around each hit --------->  reportCallSpeech
                                                    check: live, unmuted,
                                                    transcribing peer; opt-ins;
                                                    hunt switch; flag; rate limit
                                                    real matching on the window
                                                    (suppression, skip in-call)
                                                    dedupe, ChatNotification
                                                    with reason "voice"
recipient: toast (or digest row), plus an OS notification if the tab is hidden
```

The speaker transcribes their own mic, so each utterance is transcribed
once, from clean audio, and the load spreads out by itself. It also settles
consent: only people who turned on "transcribe my voice" are ever
transcribed. Their device matches against the vocabulary first and sends
only short windows around candidate hits. The server re-runs the real
matching on each window, so a client can't invent a ding that the words
don't support.

Rejected alternatives:

- **The listener transcribes.** Every listener transcribes every speaker,
  and it only works while you're in the call, when you'd mostly hear the
  word anyway.
- **Server-side whisper.** mediasoup has every producer, so a PlainTransport
  into faster-whisper works, but it puts all the load in one place and wants
  a GPU. It stays a possible fallback.

## What's already there

- Each peer's audio is a separate stream (`useCallState.ts`), so we already
  know who's speaking.
- Muting sets `track.enabled = false` on the shared mic track, so anything
  tapping it gets silence while muted.
- `useSpeakingPeers.ts` measures stream levels on the call's AudioContext;
  the chunker uses the same threshold.
- `dingwordsMatchingMessage` in `imports/lib/fork/dingwordMatch.ts` takes normalised text, so
  a window goes through it unchanged, and so do per-puzzle mutes
  (`suppressedDingwords`).
- `ChatNotifications` has a `reason` enum (`boardComment` today). A voice
  ding is one of these with `reason: "voice"`.
- `Peers` (`call` is the puzzle id) tells the server who is live and
  unmuted. `boardCommentAudience.ts` already queries a puzzle's callers.
- `raiseFindMeNotification` in `browserCall.ts` is the pattern for OS
  notifications.

## Upstream branches to keep in step with

The fork's dingword code has diverged a long way from upstream, so this is
fork-only, but it's shaped to match these open branches:

- **`evan/zod-methods`.** Merged upstream and into the fork. The voice
  methods and the vocabulary publication now define their arguments on the
  zod `TypedMethod` and `TypedPublication`.
- **`evan/tailwind-gradual`.** It rewrites `OwnProfilePage` and deletes
  `AudioConfig`. Voice settings live in their own component, mounted with
  one line. We do its `PREFERRED_AUDIO_DEVICE_STORAGE_KEY` move into
  `getAudioStream.ts` ourselves.
- **`evan/dingwords-digest`.** Voice rows are ordinary dingword rows with a
  `reason`, so they group into the digest. Their body is a small component
  the digest row can reuse.
- **`evan/attention-tracking`.** Later, "skip recipients in the call" could
  become "skip recipients looking at the puzzle".

## Phase 0: spike

Accuracy on puzzle vocabulary is the thing most likely to sink this, so
measure it first.

Use the existing demos before writing anything:

- Xenova's realtime-whisper-webgpu.
- The whisper.cpp WASM demos.
- A devtools check of Web Speech with `processLocally`.

If they look promising, write a harness that replays recorded hunt chatter
(recorded with everyone's OK), with and without the vocabulary prompt.

Go/no-go:

- At least 70% of spoken dingwords caught with the prompt, without a flood
  of false matches.
- Keeps up on weak hardware: on a 4x CPU-throttled run, most utterances
  are transcribed within 10 s of being spoken. A late ding is fine,
  because the recipient isn't in the call.
- No call stutter on the weakest laptop we can find.

Also check:

- Whether Web Speech takes our `MediaStreamTrack`.
- Whether transformers.js passes the ES2022 syntax check. If it doesn't,
  load it as a prebuilt asset.
- Whether rspack emits worker chunks.
- For the voiceprint gate, the equal error rate with two people talking in
  one room and call audio leaking from speakers, and the CPU it costs on top
  of whisper.

There's no COOP/COEP, so WASM runs single-threaded.

### Results so far (2026-12-08)

One take of the reading script, on a phone mic, read by one speaker.

- **Accuracy.** whisper `tiny.en` with the vocabulary prompt caught 76% of
  the spoken dingwords, against 45% without the prompt and 60% for Google
  Recorder. It invented no vocabulary words, and the only extra hits were
  misheard compounds ("chess bullet" for "chessboard").
- **Browser speed.** In Chromium on single-threaded WASM, tiny took a
  median 1.4 s per utterance (2.2 s worst case) and a 42 MB download.
  `base.en` was no more accurate and took twice as long.
- **Weak hardware.** Replaying the recording in real time with Chromium's
  CPU throttling:
  - At 2x, tiny kept up: 3 s median from the end of speech to text.
  - At 4x, one utterance at a time fell behind: 14.5 s median, and 44 of
    58 utterances took more than 10 s.
  - Batching whatever had queued into one input (up to 30 s) brought that
    back to 7 s median, with 4 over 10 s and no change in accuracy.
  - Whisper pads every input to 30 s, so batching is nearly free.
- **Looser matching doesn't pay.** Edit distance, m/n-style confusion
  classes and Double Metaphone each gained at most one hit, for 3 to 19
  false ones. They also make ordinary words ding: "pray" for Priya,
  "monogram" for nonogram, "Janes" for James. Misheard words get
  per-dingword aliases instead. Aliases are for matching only; they never
  go in the prompt, which would only pull whisper towards the wrong
  spelling.

So tiny is the default everywhere, with batching under load. We skip a
GPU test, because WebGPU can only help and the plan is built on the CPU
floor. What's left for the spike:

- The weakest real laptop available, in a live call, with heavy sheets open
  in other tabs. That's the realistic worst case. Look for:
  - Sheets lag
  - heat and fan noise
  - call crackle
  - discarded tabs
  - whether the degradation steps kick in before anyone notices
- A second person talking near the mic, which is the case the own-voice
  gate is for.

## Phase 1: prep refactors

Done 2026-12-08, one commit each. Only the tag-ding change alters
behaviour.

- **`findDingwordRecipients`** (`imports/server/findDingwordRecipients.ts`).
  The per-user loop from `ChatNotificationHooks` moves here, ready for
  voice. Tag dings use it too, so they now respect per-puzzle mutes. That's
  the one behaviour change in this phase, and it was decided on purpose.
- **Mic tap** (`imports/client/audio/micTap.ts`). The local stream and
  the call's AudioContext, only while in a call. `ChatPeople` uses it.
  `useSpeakingPeers` stays on the call's own state, in
  `hooks/fork/useBrowserCallOwner.ts`, which `useCallState` calls. The
  AudioContext is now closed on leave; one leaked per join before.
- **Device-preference key.** `PREFERRED_AUDIO_DEVICE_STORAGE_KEY` now
  lives in `getAudioStream.ts`. The file is identical to upstream's
  tailwind branch. `AudioConfig` keeps upstream's own copy of the same key
  until that branch deletes the file.
- **Voice reason.** `"voice"` is on `ChatNotifications.reason`. The
  fork's chat toast (`fork/notifications/ChatDingToast.tsx`) switches on
  the reason with an exhaustiveness check, and voice rows render as chat
  dings until Phase 4. Muting a word
  clears voice rows the same way it clears chat rows; there's a test for
  that.

## Phase 2: server

Done 2026-12-08, in one commit. Nothing writes or reads any of it until
Phase 3, apart from the hunt switch on the hunt edit page.

- **User settings.** All unset means off.
  - `voiceTranscription`: transcribe my voice.
  - `voiceDingwords`: send me dings from calls.
  - `voiceTranscriptionNudgeDismissed`
  - Only the user's own client gets them in its publish fields, and
    `mergeUsers` sets each only when the target doesn't have it.
  - They're set by their own method, `setVoiceDingwordSettings`, rather
    than `updateProfile`, so each switch (and the nudge's answers) can save
    by itself without sending the whole profile. That also keeps them off
    the enrolment path.
  - Turning `voiceTranscription` off also clears `transcribing` on the
    user's peers.
- **Hunt switch.** `allowVoiceDingwords`, unset meaning off. The checkbox
  is on the hunt edit page now rather than in Phase 4, because
  `updateHunt` unsets every hunt field the form doesn't send.
- **Kill switch.** `disable.voice_dingwords`, with a circuit breaker on
  the setup page. `disable.dingwords` turns voice dings off too.
  `voiceDingwordsAllowed` checks both switches and the hunt.
- **`Peers.transcribing`.** Set by the owner-only
  `mediasoupSetPeerTranscribing`. Turning it on needs the opt-in and the
  hunt switch; turning it off is always allowed.
- **`voiceDingwordVocabulary(hunt)`.**
  - The deduplicated dingwords of members with `voiceDingwords` on,
    leaving out the subscriber's own words (they'd never ding anyone),
    with no names or ids attached.
  - It's one document per hunt in the client-only
    `voice_dingword_vocabulary` collection. Phase 3 adds the client
    collection.
  - The gate is checked at subscribe time. The client's own gate will tear
    the subscription down when any of it changes.
- **`reportCallSpeech({ huntId, puzzleId, windows })`.**
  - At most 4 windows, each at most 40 words and 300 characters.
  - Rate limited to 3 calls in 6 s per user, with `DDPRateLimiter` (added
    to `.meteor/packages`).
  - Requires a live `Peers` row in that call that's unmuted, undeafened
    and transcribing.
  - Excludes the speaker and anyone in the call.
  - Matches with `foldDingwordText`, which ignores accents and splits at
    apostrophes. Spaces inside a dingword ("pig pen" for pigpen) aren't
    folded yet.
  - A repeat from the same speaker on the same puzzle within 2 minutes
    updates the recipient's last voice ding: newer window, and the union
    of the words. There's no repeat count yet.
  - Arguments are never logged. `TypedMethod` takes `sensitiveArgs` (in
    the options after the return schema), which replaces them with
    `<redacted>` in breadcrumbs, `defineMethod`'s error reports and the
    failure log. Bugsnag's `redactedKeys` wouldn't help, because
    the arguments reach it as one JSON string.
- **Zod methods.** The methods' argument schemas live in their
  `TypedMethod` definitions, and `defineMethod` parses them. Bad arguments
  get the client a plain 400 ("Invalid arguments to method ..."), with
  zod's issues kept for the server's report. Those name the field and the
  limit it broke, never the value.

## Phase 3: client

Done 2026-12-08, in three commits: model hosting, the worker, and the rest.
Nothing runs yet. Opting in, running the benchmark and the badge are
Phase 4, so the hook is mounted but stays idle.

What was built, and where it differs from the plan below:

- **Model hosting.**
  - `imports/lib/voiceModel.ts` pins eleven files by source, size and
    sha256:
    - transformers.js's self-contained browser build
    - the ONNX Runtime asyncify wasm and its loader
    - whisper tiny.en's configs and q8 weights
    - a public domain benchmark clip (JFK's "ask not")
  - An admin installs them into the image bucket from the setup page. The
    install is a job that fetches, checks hashes, gzips the runtime files
    and uploads with immutable cache headers under a versioned prefix. A
    browser downloads about 50 MB.
  - **Deployment needs a CORS rule on the bucket** allowing `GET` from the
    site. The setup page checks it.
  - transformers.js is deliberately not an npm dependency: its package
    pulls in `onnxruntime-node`, over 500 MB, on every server.
- **Worker** (`transcriber.worker.ts`, `Transcriber.ts`).
  - A bundled classic worker that `import()`s transformers.js from the
    bucket at run time.
  - It needs a one-line `module` shim, because Meteor's rspack preset
    builds every client entry as a CommonJS library.
  - WASM only for now. WebGPU can only help and hasn't been tried. The
    Web Speech backend isn't built.
  - The ONNX Runtime arena is off, which saves about 100 MB.
- **Capture and chunking.**
  - The AudioWorklet only copies samples out, about ten times a second.
    It's loaded from a Blob so the bundler can't wrap it.
  - The level-based chunker and the resampling to 16 kHz (by averaging)
    run on the page. That's a sum of squares per 20 ms frame, and one
    resample per utterance.
- **`speechWindows`.** The device-side match, deliberately generous: it
  folds accents and apostrophes, matches phrases, and treats a match on
  the start of a word as a hit. It returns ±10-word windows in the
  transcript's own words.
- **`VoiceScheduler`.** Batching and the back-off steps, as written under
  "Graceful degradation". Stopping at the end of a call is kept apart
  from giving up, so only real give-ups count towards marking the device
  failed.
- **`capability.ts`.** The pre-screen rule, the benchmark (real-time
  factor under 0.3, and the clip has to come out right), and the stored
  result. Nothing calls the pre-screen or the benchmark until Phase 4.
- **`useVoiceTranscription`.** Mounted in `ChatPeople`, it:
  - checks every gate: the kill switches, the hunt, the opt-in, the
    device, saveData, and a pause for this call
  - subscribes to the vocabulary and sets `Peers.transcribing`
  - watches Compute Pressure, battery and a mobile tab being hidden
  - returns the status for the Phase 4 badge
- **Calibration and the own-voice gate** aren't built. Both need the
  Phase 4 UI, so they follow it.
- **Tests.** There are unit tests for each piece, and opt-in tests that
  run the real model (`voiceModelTestUrl` in the public settings,
  pointing at a copy of the bucket's files). The worklet is checked
  outside the test runner, because the test browser won't start audio.

The plan as written before building:

Everything is lazy: nothing loads unless the user has opted in.

- **Capability.**
  - A silent pre-screen (see below).
  - A benchmark on click: a bundled 10 s clip, passing on a real-time factor
    under 0.3 with the known words coming out.
  - The result is cached per device, browser version and backend.
- **Chunker.** An AudioWorklet resamples to 16 kHz. It ends an utterance
  after 600 ms of silence, caps it at 15 s, and stops while muted.
  - It runs on the same audio thread as the call, so it stays trivial: it
    copies samples and sums levels, and nothing else. It posts finished
    utterances to the worker.
  - Whisper never runs on the page's main thread. The spike's bench did,
    and on a real page that would freeze chat input for a second or more
    per utterance.
- **Transcriber worker.**
  - Whisper: `tiny.en` (q8) on every backend, using WebGPU where available.
    Model files come from our own asset bucket.
  - Adaptive batching. When the worker is free, it takes the next
    utterance. When it's behind, it takes everything queued, up to 30 s,
    joined with short gaps, as one input.
  - Web Speech: only with `processLocally`.
  - The vocabulary goes in as the initial prompt, about 224 tokens at most.
    If it's longer, prefer the rare and long words.
- **Prefilter.** Open-match the vocabulary and aliases against each
  transcript, cut ±10-word windows around the hits, send them, and drop the
  transcript.
  - Matching folds accents, apostrophes and spaces inside a dingword, on
    both client and server: "pig pen" matches pigpen, "Vigenere" matches
    Vigenère.
  - The folding lives in `fork/dingwordMatch.ts`, so voice and chat can't
    disagree.
- **Aliases.** There are two kinds, both found by reading dingwords aloud
  (see "Calibration" below). Neither goes in the vocabulary prompt.
  - **Speaker rewrites** handle how my voice gets misheard.
    - Stored on my device only, next to the voiceprint, as a map like
      "shavon" to siobhan.
    - Applied to my transcripts before the prefilter, so the window sent
      already says "siobhan".
    - The server's check stays strict, and it doesn't learn anything about
      how anyone sounds.
    - This is the main fix. Whisper copes with accents on ordinary words.
      What breaks is rare words and names, where it falls back to the
      nearest common phrase. Those mistakes depend on the speaker as well
      as the word.
    - Open: they depend on the speaker more than the mic, so they could
      sync as an own-only user field. They hold spellings, not anything
      biometric. They stay local until we decide that's fine.
  - **Owner aliases** handle how my word gets misheard in general.
    - "Also match" spellings on a dingword (Siobhan: shavon, shivawn), set
      on the profile next to it.
    - The server checks them like the dingword itself.
    - They cover speakers who haven't calibrated.
- **Graceful degradation.** Puzzle work matters more than dings, so the
  transcriber is always the first thing to give way.
  - **Symptoms to avoid,** in the order people notice them:
    - sluggish Sheets and puzzle tabs
    - heat, fan noise (which the mic also picks up) and battery drain
    - call crackle on the weakest machines
    - other tabs being discarded for memory
  - **Signals.** We can't see other tabs directly, so watch the device:
    - The Compute Pressure API (`PressureObserver`, Chromium). It reports
      whole-system CPU and thermal pressure, so it reacts to a heavy sheet
      in another tab. `serious` or `critical` counts as busy.
    - Our own speed. If whisper's median time per utterance over the last
      few runs rises above twice the device's benchmark, something else is
      competing. That counts as busy even before a queue builds, and it
      works where Compute Pressure doesn't exist.
    - The queue: more than 3 utterances waiting after batching.
  - **Steps, one at a time while busy:**
    1. Batch whatever has queued, up to 30 s, as one input.
    2. Drop utterances older than 30 s. A late ding is fine, because the
       recipient isn't in the call.
    3. Pause, then try again. The pauses grow each time within a call:
       1 minute, then 2, then 4.
    4. Off for the rest of the call after a third pause. Terminate the
       worker, since WASM memory only comes back that way.
  - **Recovery.** Pause quickly and resume cautiously. Resume only after
    the pause has run out and the signals have been calm for 30 s. Start
    back at step 1. A new call starts fresh.
  - **Always pause** while hidden on mobile and when the battery is low.
    Never download the model when `navigator.connection.saveData` is on.
  - **Quiet.**
    - The badge changes ("Paused, device busy"; "Off for this call,
      device busy").
    - No toasts, modals or nagging, and the speaker's work is never
      interrupted.
  - **Failure is for real trouble only.** The device is marked failed
    (until the benchmark is rerun) only for:
    - worker crashes or out-of-memory errors
    - reaching step 4 in two calls in a row

    One heavy Sheets session is an ordinary busy period, not a failure.
  - **Copy says best effort.** The profile text and the nudge describe it
    as running when the device has room, so some things said in calls won't
    produce a ding. A missed ding is then expected, not a broken promise.
- **Memory.** There's no web API for free system memory, and the
  footprint is real.
  - **Floor.** `deviceMemory` of 8 on every backend, which is the most
    Chrome reports. 8 GB can't be told apart from 64 GB, so there's no
    higher floor to ask for. WebGPU doesn't exempt a device: integrated
    GPUs share system RAM.
  - **Footprint.** Load tiny with q8 weights and ONNX Runtime's CPU memory
    arena off (`enableCpuMemArena: false`, `enableMemPattern: false`).
    - In the spike that peaked at 651 MB for the renderer, against 759 MB
      with defaults and 144 MB for an empty page. That's about 450 MB for
      the transcriber, at the same speed.
    - A q4 decoder was worse (1.35 GB peak) and slower.
  - **Release.** Terminate the worker when transcription stops: the end of
    the call, step 4, or the setting turned off.
  - **What the browser does with the rest.** Chrome protects tabs playing
    audio or in a WebRTC call from being discarded, so the call tab
    survives. Memory pressure lands on inactive tabs instead, which means
    Sheets tabs reloading when someone switches back.
    - We can't detect that from our page, so we rely on the floor and the
      footprint.
    - The real-call test checks for it, with heavy sheets open alongside,
      by watching `chrome://discards`.

### Calibration (optional)

Done 2026-12-09, in two commits (server, then client). It differs from
the plan below in a few ways:

- **Owner aliases.**
  - `dingwordAliases` on the user is a list of `{dingword, aliases}`,
    since a dingword can hold a dot. It's set per dingword by
    `setDingwordAliases`: at most 5 aliases of up to 40 characters, lower
    cased, never the word itself.
  - Aliases count only when matching speech (`folded`), never chat.
  - The vocabulary publication sends them as `aliases`, apart from
    `words`, so they're matched but never prompted.
  - Merging users unions them.
- **Speaker rewrites** are kept in localStorage
  (`voiceDingwords.calibration`) and applied to each transcript before
  the prefilter, so the window sent already holds the dingword. They
  aren't synced.
- **The reading** is a dialog launched from the profile, in two kinds.
  - "Read my dingwords" keeps mishearings as owner aliases.
  - "Teach this device teammates' words" picks a hunt that allows voice
    dingwords, and keeps mishearings as rewrites on this device.
  - It's up to 6 words, each read twice in different sentences, with the
    reader pressing Next between sentences rather than the chunker
    cutting them. It's recorded from the call microphone and transcribed
    with the same prompt as in a call.
  - A word is kept only when it came out as the same other thing both
    times, and then only when the reader chooses, with a caution that it
    shouldn't be something people say anyway. There's no dictionary
    check, and no neutral passage yet; that arrives with the voiceprint.
  - A word counts as read only when the reading taught something, so an
    unclear one is offered again.
- **Not built:** the badge offering a top-up when the hunt gains words.
  Re-reading from the profile covers it for now.

One reading session, offered after the device benchmark passes, and again
from the profile. The gate itself stays a separate switch.

- **The script.**
  - **A neutral passage.** It gives the voiceprint varied, natural speech
    and acts as a control (see below).
  - **Carrier sentences.** Built from up to 15 words of the hunt's
    vocabulary, using simple templates: "has anyone finished the ___
    puzzle", "I think it's a ___ with the title as the key".
  - **Each word is read at least twice,** in different sentences.
  - **Which words.** Names and rare or long words go first, since those get
    misheard most. Words already calibrated are skipped.
  - **Sentences, not a list.** The voiceprint needs natural speech, and
    whisper's mistakes in a sentence are the ones it makes live. People
    read bare lists in a flat, careful voice nobody uses on a call.
- **What it does with the reading.**
  - Each sentence is transcribed with the normal pipeline, prompt
    included. The point is to learn what it still gets wrong with the
    prompt, which is what's left over in a real call.
  - A rewrite is only offered when the same mistake happens on both
    readings.
  - It's rejected if the misheard form turned up in the neutral passage,
    or is an ordinary dictionary word ("monogram" for nonogram). Those
    would ding on real speech. Instead the user is told the word can't be
    matched reliably for them.
  - Every vocabulary word that doesn't come out is shown with what whisper
    heard instead.
  - One tap turns that into a speaker rewrite. A dingword the user owns
    can become an owner alias instead.
  - Words that came out right need nothing.
- **Storage.** The audio is discarded. The voiceprint centroid and the
  rewrite map stay in IndexedDB on the device, and both can be deleted.
  - The voiceprint depends on the mic, so it's per device no matter what.
  - The rewrites mostly depend on the speaker (see the open question
    under Aliases).
- **Keeping it current.** When the hunt's vocabulary gains words this
  device hasn't been calibrated on, the speaker's badge offers "3 new
  dingwords, read them?". It's a short top-up, never blocking.
- **For dingword owners.** The same check, without the voiceprint, sits
  next to the dingwords field on the profile. You read your own dingwords
  and add owner aliases for whatever doesn't come out. Anyone can use it,
  including people who never transcribe.

### Own-voice gate (optional)

Done 2026-12-09, in one commit. The spike's measurements are in
voice-dingwords-spike/notes.md. What was built, and where it differs from
the plan below:

- **The model.** WeSpeaker's CAM++ (29 MB, from sherpa-onnx), chosen over
  ResNet34 on cost.
  - In browser WASM it takes about 195 ms per 3 s of speech, against
    451 ms for ResNet34, with similar accuracy once scores are
    normalised.
  - It runs on ONNX Runtime's own bundle in the transcriber worker,
    beside transformers.js, on the wasm binary transformers.js has
    already read from its cache.
  - It loads with whisper when the gate is on, before anything says it's
    listening. Loaded on the first utterance instead, it made that one
    slow enough for utterances to pile up behind it, which the scheduler
    reads as a busy device.
  - The model and cohort are kept in Cache Storage (`voice-speaker`), as
    transformers.js keeps whisper's. In the HTTP cache alone the 29 MB
    model goes whenever the cache needs room, and is fetched from the
    bucket again. That's the likely cause of a first gated line taking
    33 s in the Try it panel, then 1.5 to 2 s: at 1 MB/s with the HTTP
    cache cleared, the first took 38 s, then 1.5 s.
  - The filterbank is ported to TypeScript (`fbank.ts`) and matches
    kaldi-native-fbank to float rounding.
- **One threshold for everyone.** Scores are AS-normalised against a
  cohort of 185 embeddings from 20 LibriSpeech speakers
  (`private/voice/cohort-campp-v1.f32`, CC BY 4.0). In the spike that
  gave a pooled 0.3% equal error rate at 3.3. The app uses 3.0, a little
  lenient.
  - The voiceprint stores its own cohort statistics.
  - Utterances under 1.5 s pass ungated.
- **Enrolment** is its own short reading of a neutral passage (“Record
  a voice sample” on the profile), apart from the dingword readings. It
  needs at least four 1.5 s windows of speech. There's no room-tone
  recording: the cohort normalisation does that job.
- **Storage.** The voiceprint is kept in localStorage
  (`voiceDingwords.voiceprint`), tied to the model version, with a
  per-device “Skip speech that isn't my voice” switch, “Record it
  again” and “Delete voice sample”.
- **Keeping it.** Checking the device (from “Set up this device”, the
  switch or the nudge), starting “Try it” and recording a voice sample
  ask the browser for persistent storage as they're clicked
  (`persistStorage.ts`), so running short of space doesn't drop the
  voiceprint or the cached models.
  - So does the start of each call, for someone with transcription on,
    while the permission's state is still “prompt”: in Firefox, until
    they've answered.
  - Browsers grant it per site, so it covers all of Jolly Roger's storage.
  - Chrome decides by how much the site is used; Firefox asks.
- **At runtime** the worker drops an utterance that scores below the
  threshold before whisper sees it, which also saves its transcription.
- **The model files** are three more pinned files under prefix v2: the
  ORT bundle, the model, and the cohort, which the install job reads
  from `private/`. Admins install again after upgrading.
- **Checked in the app:**
  - enrolment from the profile, with the switch appearing
  - a gated speaker's own voice still dinging a teammate (in 9 s)
  - in the worker test, JFK enrolled, his 1962 speech kept and FDR
    dropped

This only transcribes the enrolled speaker, so it drops housemates, the TV,
and teammates in the same room. A teammate in the same room would otherwise
be reported twice and pinned on the wrong person.

- **What it does.** It's speaker verification, not separation.
- **Enrolment.** This is part of calibration (below): about 20 s of
  reading, plus 5 s of room tone.
- **The model.** A small speaker-embedding model (ECAPA-TDNN or a WeSpeaker
  ResNet on onnxruntime-web) turns the enrolment into a centroid. The
  enrolment audio is thrown away afterwards.
- **At runtime.** Each ~1.5 s span of an utterance is embedded and compared
  with the centroid. Spans that aren't the speaker are dropped before
  transcription, or their words are dropped using whisper word timestamps.
- **Storage.** The centroid is biometric data. It stays in IndexedDB on that
  device, is never sent anywhere, and can be deleted or re-enrolled from the
  profile.
- **Not doing.** True target-speaker extraction (pulling one voice out of
  overlapping speech, VoiceFilter style). There's no browser-ready model
  worth trusting, and it would stack heavy inference on top of whisper.
  Revisit if the spike shows overlap is the main source of false dings.

## Phase 4: UX

Done 2026-12-08, in one commit. What was built, and where it differs from
the plan below:

- **Profile** (`VoiceDingwordSettings.tsx`). A section of its own, below
  the profile form, whose switches save as they change. It has:
  - "Tell me when someone says one of my dingwords in a call"
  - "Listen for teammates' dingwords in what I say in calls", which can
    only be turned on once this device has passed
  - "Check this device", which runs the benchmark and says what it found
  - a way to be offered it again after "Don't ask again"
- **Nudge** (`VoiceDingwordsNudge.tsx`, in `NotificationCenter` on any
  page under `/hunts/:huntId`, at the bottom of the stack).
  - **The transcription offer** needs all of these:
    - the hunt allows voice dingwords
    - the silent pre-screen passed (it runs only in such hunts)
    - someone else in the hunt wants voice dings (the new
      `voiceDingwordReceivers` method)
    - the user hasn't decided

    "Turn on" runs the benchmark and only switches on if it passes.
  - **The receiving offer** goes to people with dingwords who haven't
    decided.
  - "Not now" lasts a week on the device, closing lasts the session, and
    "Don't ask again" is stored on the user.
- **In the call.**
  - A captions badge in the bottom-left corner of your own face shows the
    state and pauses or resumes for this call. The same badge, and a
    tooltip line, go on anyone else who is transcribing.
  - Before joining, a line under the join buttons says someone in the call
    is being transcribed.
- **Voice ding toast.** The chat ding toast with a microphone icon and
  `VoiceDingBody`: "{speaker} said “{words}” in the call:", the snippet,
  and a note that it's transcribed automatically. It keeps the chat
  ding's mute menu. There's no "×N" yet.
- **OS notification** (`useVoiceDingOsNotifications`).
  - Raised only when the tab is hidden, permission is already granted
    (never asked for) and the user has voice dings on.
  - Tagged by puzzle and words, so several open tabs, or a ding updated
    with a newer snippet, replace one notification. There's no leader
    election between tabs.
  - A click opens the puzzle.

Running the app for screenshots turned up three bugs the tests had
missed, fixed in a follow-up commit:

- The hook restarted transcription on every render. It depended on the
  tap object, which is new each time.
- In development, hot reloading made the worker's chunk run its trailing
  `module.exports` before the worker's own shim. A dev-only
  `BannerPlugin` in `rspack.config.js` now defines `module` first.
- The speaking spectrum hid the captions badge and took its clicks.

The plan as written before building:

### Speaker

- **Profile settings.** Two toggles:
  - Transcribe my voice. Only offered if the pre-screen passes, with a
    "Check this device" button.
  - Send me dings from calls. Offered to everyone.

  Also there: voiceprint enrol and delete, and a line on what is kept.
- **In the call.** A captions badge on your own avatar shows the state:
  listening, paused because the device is busy, paused by you, or loading.
  Clicking it pauses transcription for this call. The first time, a popover
  explains it.

### Enable nudge

- **The pre-screen.** Opt-in stays opt-in, but capable devices get asked.
  A silent pre-screen runs once per device:
  - a WebGPU adapter, or enough cores and memory, or Web Speech reporting
    on-device en-US
  - Memory matters as much as cores: see "Memory" under Phase 3.
    `deviceMemory` must be 8, the most Chrome reports, whatever the
    backend.

  It asks for no permissions, touches no mic, and downloads nothing.
  - It runs in idle time on the first hunt page where the hunt has voice
    dingwords on.
  - The result is cached in localStorage, keyed by browser version. It
    reruns only when the browser updates, or if storage was cleared.
- **When the nudge shows.** On any page in that hunt, never mid-load and
  not necessarily in a call, once all of these hold:
  - the cached result passes
  - someone in the hunt receives voice dings
  - the user hasn't decided yet

  Most people will see it before their first call, which is a calmer time
  to decide than mid-puzzle.
- **What the benchmark misses.** Outside a call it doesn't measure call
  load, so the in-call back-off is what catches a device that passes at
  rest but struggles for real.

- **What it says.** Audio is transcribed on this device and never uploaded.
  Only a snippet around a matched word is sent, to the person it's for.
  Others see a badge.
- **Choices.**
  - **Turn on.** Runs the benchmark, stating the download size (about 40 MB). It sets the
    setting only if the benchmark passes, then offers voice enrolment.
  - **Not now.** Snoozes for 7 days on this device.
  - **Don't ask again.** Stored on the user.
- **For receivers.** A lighter one-off "get dingwords from calls too?"
  nudge, with no device check.

### Others in the call

- The same badge on a peer's avatar, plus a tooltip line.
- Before joining, a line in the join area saying someone in the call is
  being transcribed.

### Recipient

- **The toast.** "{speaker} said "{word}" in the {puzzle} call", with the
  snippet marked as auto-transcribed and possibly wrong. Actions: open the
  puzzle, join the call, mute the word for this puzzle, dismiss. Repeats
  update one row, shown as ×N.
- **OS notification.** Raised only when the tab is hidden and permission is
  already granted. It's tagged per puzzle and word, and raised by one tab
  only.

### Hunt admins

A checkbox on the hunt edit page.

## Phase 5: hardening

Done 2026-12-08, in one commit.

- **Purge and merge.**
  - Purging a hunt removes its voice dings.
  - Merging users moves the source's sent dings to the target, drops the
    dings addressed to the source (as chat dings), and fills in any voice
    settings the target lacks.
  - Both already worked; `voiceDingwordLifecycle.ts` now tests them.
- **Load.** `voiceDingwordLoad.ts`, opt-in with `{"voiceLoadTest": true}`
  in the settings, has 8 speakers each send 3 four-window reports at once
  in a hunt of 300 members (100 receiving).
  - Each report there matches about 60 people, far more than a real one.
  - Before: a median of 432 ms per report, a worst case of 661 ms, 1.4 s
    for all 24.
  - A report now scans the hunt's members once rather than once per
    window (`findDingwordRecipientsForEach`), and writes one ding per
    recipient, in parallel.
  - After: a median of 382 ms, a worst case of 513 ms, 1.2 s for all 24.
  - The recipient cache wasn't needed.
- **Tag ding tests.** They log three users in and out, close to mocha's
  2 s default, and timed out once under full-suite load; they now allow
  20 s.
- **The server-side whisper fallback** stays a maybe, with the same
  consent rules.

## Follow-ups

Done after the phases above, 2026-12-09:

- **WebGPU.** The device check benchmarks whisper on the GPU as well as
  the CPU where the browser offers one, and keeps whichever passes
  faster. Calls, readings and the voice sample load on that device, and a
  call falls back to the CPU if the GPU won't load. The same q8 weights
  run on both, so nothing more is hosted.
  - Checked on SwiftShader (a software GPU) that WebGPU transcribes the
    benchmark clip correctly.
  - Not measured on a real GPU, so whether it's faster on a given device
    is for that device's benchmark to say.
- **Web Speech, on-device only.** For devices where whisper is too slow,
  the browser's own recognition (`SpeechRecognition` with
  `processLocally`, so Chrome with its English language pack) is the
  fallback. Never the cloud version.
  - The pre-screen also passes a device where `available()` says local
    English recognition is there or downloadable, since it loads no model
    into the tab.
  - "Check this device" starts `install()` inside the click (it needs
    one), then, if whisper didn't pass, plays the benchmark clip into a
    track and requires the right words back. Only a pass turns it on.
  - Whisper is preferred when both pass. Web Speech is never used with a
    voice sample, which needs whisper's worker; the reading check and
    voice sample stay whisper-only.
  - In calls, recognition runs continuously on the mic track with the
    dingwords as boosted phrases, restarting when it stops, and is
    restarted when the words change. Final results go through the
    speaker's rewrites and the same prefilter, batched into reports at
    least 2.5 s apart. It pauses outright on low battery or a hidden
    phone tab; a real recognition error marks the device failed.
  - Not tested end to end: the language pack never finished installing
    in the test browser, so only the API surface (Chromium 156) and the
    logic, with a fake recognition, are covered.
- **Spaces inside dingwords.** Folded (speech) matching ignores spaces in
  dingwords of five or more letters and allows one between any two
  letters, so "pig pen" dings pigpen and the other way round. The
  client prefilter does the same. Typed text is matched as typed.
- **×N on repeat voice dings.** A ding that folds into the last one from
  the same speaker within two minutes counts up (`count` on the row), and
  the toast shows ×N.
- **Muting from tag dings.** Tag dings now record which of the user's
  words matched, and their toast has the same mute menu as a chat ding
  (all dingwords, or one word, for that puzzle). Muting dismisses it.
- **Reading top-up.** Once someone has done a reading, the tooltip on
  their own call badge says how many teammate dingwords are new since,
  and to read them from the profile after the call (reading during one
  would go out over it). Only on whisper, which readings calibrate.

- **A call's vocabulary, and nothing to do without one.** The speaker's
  device subscribes to the vocabulary for its puzzle, which leaves out
  anyone in that call (they hear it, and the server never dings them for
  it). With an empty list nothing loads, and what was loaded goes, freeing
  the transcriber's memory, until someone outside the call wants voice
  dings again; the badge says so meanwhile. Spellings that differ only by
  accents count once, and words are listed one from each receiver in turn,
  each's longest first, so a long list can't crowd out the others in the
  prompt.

- **Prompting the rarest words, and decoding no more than the audio
  needs.** The prompt fills in bands: words whisper spells in three tokens
  or more, then two, then one, each band in the publication's order. In the
  spike, unprompted tiny.en got 10 of 14 one-token dingwords but 2 of 14 of
  three or more, which the prompt lifted to 10. Decoding stops at about six
  tokens a second of audio plus ten, so a transcriber stuck repeating
  itself on noise doesn't run on to 224.

- **No pass for a blip.** An utterance needs half a second of speech to be
  transcribed (up from 0.3 s): a cough or a "yeah" is less, a dingword
  said on its own about that.

- **Automation guard.** `SpeechRecognition.available()` crashes the tab in
  headless Chrome, so the pre-screen and the install skip it when
  `navigator.webdriver` is set.

- **Voice sample passage.** The built-in passage is now "The North Wind
  and the Sun" (the IPA handbooks' standard text, Australian spelling)
  instead of one with lorikeets and a jacaranda that not everyone can say.
  The speaker model only cares about the voice, so an admin can set any
  passage on the Setup page (`voice.samplePassage`); blank goes back to the
  built-in one.

- **Try transcription.** A profile dialog, beside "Check this device",
  that runs the call pipeline as a dry run: talk, and each utterance shows
  what was heard (after rewrites), which words might ding (open matching,
  as the prefilter; the server goes by each person's own setting), what
  would have been sent or that it would stay on the device, and how long
  it took. A level meter shows the mic is working. The own-voice gate and
  back-off apply as in a call. Nothing is sent or kept, and it stops itself
  after three minutes. It listens for the user's own dingwords and aliases,
  which they can change and try again (and which are always there, opted
  in or not); with none it just transcribes, unprompted, which comes out a
  little rougher than in a call.

Not done, waiting on upstream: converting the voice methods to
`evan/zod-methods` (their arg schemas are already `z.strictObject`), and
putting voice rows into `evan/dingwords-digest`'s grouped view.

## Profile and device set-up

Done 2026-12-16, after a review of the profile page, one commit each:

- **A passed check survives browser updates.** The stored result used to
  be keyed on the user agent as well as the model, and Chrome's reduced
  user agent changes every release, so everyone who had opted in quietly
  stopped listening about once a month, with nothing to say so. Now only a
  new model throws it away. The user agent is still stored, to say which
  browser the check ran in. A device that has got slower shows it in calls,
  where the existing safety nets still apply: a crash marks it failed, and
  so do two calls in a row given up for being busy. The pre-screen is kept
  the same way.
- **One status row per device.** The profile says where this device stands
  in one row (`VoiceDeviceStatus`), whatever the switch says: not set up
  (on for the account, but not listening here), checking, ready, stopped
  (marked failed in a call) or unavailable (too slow, probably too slow by
  the pre-screen, no model installed, or the check couldn't run, which says
  why in a sentence rather than as a bare error). It's an
  `<output>`, so the check's progress and result are read out. The
  pre-screen keeps what failed it (memory, cores) so that's said in a
  translatable sentence. `useDeviceCheck` keeps one check per page, so a
  check started anywhere shows everywhere.
- **A muted badge when it isn't listening here.** In a call, someone who is
  on for the account but whose device hasn't passed a check (or was marked
  failed) used to get no badge at all. Now they get a muted captions badge
  (`not-set-up`, or `failed`) that opens a short explanation with a link to
  set the device up from the profile, in a new tab so the call carries on.
- **Asked once per device to set it up.** In a hunt that allows voice
  dingwords, someone who is on for the account, on a device that isn't set
  up (and that the pre-screen passed) or that stopped working in a call,
  gets a nudge: "You're set to listen for teammates' dingwords, but this
  device isn't set up." "Set it up" runs the check there. "Not now" waits
  a week, and "Not on this device" stops it for good on that device. A
  browser update never prompts anything now.
- **Split by who it's for.** The voice section was one block with a long
  intro and three sub-headings, mounted below the Save button. It's two
  now, each next to what it's about:
  - `VoiceDingsReceiveSettings`, under the dingwords and their matching
    mode: "Dingwords said in calls", and while that's on, the words that
    also match in calls ("kakuro as “cockroach”") and reading your own
    aloud.
  - `VoiceTranscriptionSettings`, under the microphone in `AudioConfig`
    (which takes children there for it): "Listen for teammates' dingwords
    when I talk", the device's status row and what's set up on it.

  The intro and headings are gone; the switches' help says it, including
  the one privacy sentence (only the few words around a possible dingword
  are sent, and only the teammate it's for sees them).
- **One "Set up this device" dialog** (`SetUpDeviceDialog`) instead of
  separate Check this device, Try transcription, Read my dingwords, teach
  and voice sample buttons. It's a stepper, and only the first step is
  needed:
  1. check it's fast enough
  2. try it (`TranscriptionTest`, as a panel)
  3. read your dingwords aloud (`ReadingCheck`, as a panel), or, for
     someone listening in a hunt, teammates' words, with the fixes kept
  4. only my voice: the voice sample (`VoiceSamplePanel`), the gate
     switch, and deleting it

  Steps 3 and 4 need whisper. Each panel only exists while its step shows,
  so leaving a step stops its microphone and transcriber. The page shows
  the status row with two summary rows (only my voice, teammates' words)
  and one "Set up this device…" button, so it no longer grows sections when
  a check passes. The transcribe switch is never disabled: turning it on
  where the device isn't set up starts the check and opens the dialog, and
  the setting only turns on if the check passes, as the nudge does. The
  call badge's link (`#set-up-device`) opens the dialog too.
- **One save model on the profile: save on change.** There used to be four
  (a Save button mid-page, the voice switches saving at once, this
  browser's settings, and the per-device check). Now every field saves by
  itself, with "Saving…", "Saved" or the error beside its label, in an
  `<output>` so it's read out (`SaveStatus`). Display name, phone and
  dingwords save via `updateProfile` when they lose focus or on Enter,
  sending what was last saved for the other two; an empty display name is
  flagged and not sent. The fork's own preferences (matching mode, hunting
  remotely, board comment notifications) moved out of `updateProfile`,
  back to upstream's, into `setProfilePreferences`, shaped like
  `setVoiceDingwordSettings`, and save as they change. That also fixes
  trying transcription against saved dingwords while the dialog said to
  change them on the page: there's nothing unsaved any more.
- **Cancelling a reading while the model loads.** Cancelling a reading or
  a voice sample while the model was still loading (or leaving its step)
  left the load's "Transcriber stopped" rejection unhandled, which the dev
  overlay showed over the page. It's caught now, and a start that's
  cancelled while it waits for the microphone lets go of it.
- **The nudge and the download size.**
  - "About 82 MB" counted every pinned file. The check loads about 52 MB;
    the speaker model and cohort, about 30 MB more, only load for a voice
    sample (`speaker` on those files in `voiceModel.ts`). The check, the
    nudge, the voice sample step and the Setup page say so.
  - The receive nudge has "Don't ask again", which answers no
    (`voiceDingwords: false`); it only ever asks while undecided.
  - The transcribe nudge said "isn't fast enough" when the check couldn't
    run at all; it now says why it stayed off (no model, the error, or too
    slow), shows the size before "Turn on", and says if saving an answer
    failed.
- **The call badge, and accessibility.**
  - The badge was a 15×14 px button explained only on hover. It's a 24 px
    target round the same small corner now, and a click or tap opens what
    it means, with Pause or Resume there, in every state.
  - The × that removes an alias or a fix was 9×23 px; it's at least 24 px
    each way now.
  - The check's progress and result are in a live region, and the help
    text under each of the fork's switches and checkboxes describes it
    (`aria-describedby`). The transcribe switch is also described by the
    device's status.
  - "Whisper" no longer appears in anything people read, and free text
    (aliases, fixes, error messages) is no longer HTML-escaped twice.

## Running it locally

A development server can load the model from a local copy instead of the
image bucket: set `VOICE_MODEL_LOCAL_BASE` to where it's served, and
browsers load from `${VOICE_MODEL_LOCAL_BASE}/${VOICE_MODEL_PREFIX}`,
whether or not the model is installed in the bucket. The copy is the
bucket's files under that prefix, served with
`Access-Control-Allow-Origin` (plain files are fine; the bucket's gzip is
only to save bytes). It's ignored outside `Meteor.isDevelopment`.

## Decided

- Opt-in for both speaker and recipient, plus a hunt switch. Capable
  devices are nudged, not enrolled.
- The speaker's device prefilters; the server verifies on the window only.
  Full transcripts stay on the device.
- The voiceprint is optional, local only, and deletable.
- The vocabulary has no names attached.
- Recipients in the call are skipped. Voice dings last until dismissed.
- Whisper is the baseline. Web Speech is used only on-device, never the
  cloud version.
- An OS notification only when the tab is hidden and permission is already
  granted.
- Nobody else is told who is transcribing (decided 2026-12-08, after
  Phase 4). It only ever concerns that person's own speech, and people
  who opted in to voice dings already expect them. There's no badge on
  other callers' faces, no notice before joining, and no flag on call
  peers. Your own badge stays, and its state lives only in your browser.
  The earlier phases below still describe `Peers.transcribing`, its
  method and the notice. All three were removed.
