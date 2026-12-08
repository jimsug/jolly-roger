import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gzip as gzipCallback } from "node:zlib";
import type { VoiceModelFile } from "../lib/voiceModel";

const gzip = promisify(gzipCallback);

// How long a browser may keep a file. Every file's key changes with its
// content, so forever.
export const VOICE_MODEL_CACHE_CONTROL = "public, max-age=31536000, immutable";

export type VoiceModelStore = {
  // Whether a file is already there, stored from content with this hash
  has(key: string, sha256: string): Promise<boolean>;
  put(object: {
    key: string;
    body: Uint8Array;
    contentType: string;
    contentEncoding?: string;
    sha256: string;
  }): Promise<void>;
};

// Copies each file that isn't stored yet from its source into the store,
// refusing any whose content isn't what was pinned. Separate from the job so
// it can be tested without the network or S3.
export default async function installVoiceModelFiles({
  files,
  prefix,
  fetchBytes,
  store,
  signal,
  onProgress,
}: {
  files: VoiceModelFile[];
  prefix: string;
  fetchBytes: (url: string, signal?: AbortSignal) => Promise<Uint8Array>;
  store: VoiceModelStore;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => Promise<void> | void;
}) {
  let completed = 0;
  await onProgress?.(completed, files.length);
  for (const file of files) {
    signal?.throwIfAborted();
    const key = `${prefix}/${file.path}`;
    if (!(await store.has(key, file.sha256))) {
      const bytes = await fetchBytes(file.source, signal);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      if (bytes.byteLength !== file.bytes || sha256 !== file.sha256) {
        throw new Error(
          `${file.path} from ${file.source} isn't the pinned file (got ${bytes.byteLength} bytes, sha256 ${sha256})`,
        );
      }
      await store.put({
        key,
        body: file.gzip ? await gzip(bytes, { level: 9 }) : bytes,
        contentType: file.contentType,
        ...(file.gzip ? { contentEncoding: "gzip" } : {}),
        sha256,
      });
    }
    completed += 1;
    await onProgress?.(completed, files.length);
  }
}
