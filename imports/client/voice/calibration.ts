import { foldDingwordText } from "../../lib/fork/dingwordMatch";

// What reading dingwords aloud taught this device (docs/voice-dingwords.md,
// "Calibration"): rewrites from how this speaker's words come out to the
// dingword they were ("shavon" to Siobhan), and which words have been read.
// Kept in this browser only.
export type Rewrite = { heard: string; word: string };
export type StoredCalibration = { rewrites: Rewrite[]; calibrated: string[] };

const STORAGE_KEY = "voiceDingwords.calibration";

export function storedCalibration(): StoredCalibration {
  try {
    const stored = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<StoredCalibration> | null;
    return {
      rewrites: stored?.rewrites ?? [],
      calibrated: stored?.calibrated ?? [],
    };
  } catch {
    return { rewrites: [], calibrated: [] };
  }
}

function store(calibration: StoredCalibration) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(calibration));
  } catch {
    // Without storage the rewrites only last this page
  }
}

export function addRewrite(heard: string, word: string) {
  const current = storedCalibration();
  const key = foldDingwordText(heard);
  store({
    ...current,
    rewrites: [
      ...current.rewrites.filter((r) => foldDingwordText(r.heard) !== key),
      { heard: key, word },
    ],
  });
}

export function removeRewrite(heard: string) {
  const current = storedCalibration();
  store({
    ...current,
    rewrites: current.rewrites.filter((r) => r.heard !== heard),
  });
}

export function markCalibrated(words: string[]) {
  const current = storedCalibration();
  store({
    ...current,
    calibrated: [
      ...new Set([...current.calibrated, ...words.map(foldDingwordText)]),
    ],
  });
}

const escape = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Puts the dingword in wherever the transcript has what this speaker's
// version of it comes out as, so the window sent already says "Siobhan"
export function applyRewrites(transcript: string, rewrites: Rewrite[]): string {
  return rewrites.reduce((text, { heard, word }) => {
    const pattern = heard.split(" ").map(escape).join("[\\s,.;:!?'\"-]+");
    return text.replaceAll(
      new RegExp(`(?<![\\p{L}\\p{N}_])${pattern}(?![\\p{L}\\p{N}_])`, "giu"),
      word,
    );
  }, transcript);
}
