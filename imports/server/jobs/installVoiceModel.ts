import { readFile } from "node:fs/promises";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import installVoiceModel from "../../lib/jobs/installVoiceModel";
import Settings from "../../lib/models/Settings";
import { VOICE_MODEL_FILES, VOICE_MODEL_PREFIX } from "../../lib/voiceModel";
import { imageBucket } from "../getS3UploadParams";
import installVoiceModelFiles, {
  VOICE_MODEL_CACHE_CONTROL,
} from "../installVoiceModelFiles";
import defineJob from "./framework/defineJob";
import PermanentJobError from "./framework/PermanentJobError";

async function fetchBytes(url: string, signal?: AbortSignal) {
  if (url.startsWith("private:")) {
    const file = Assets.absoluteFilePath(url.slice("private:".length));
    if (!file) throw new Error(`No private asset ${url}`);
    return new Uint8Array(await readFile(file));
  }
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Fetching ${url} failed: ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

defineJob(installVoiceModel, {
  async run(_args, { signal, setResult }) {
    const bucket = await imageBucket();
    if (!bucket) {
      throw new PermanentJobError("No image bucket is configured");
    }
    const s3 = new S3Client({ region: bucket.bucketRegion });

    await installVoiceModelFiles({
      files: VOICE_MODEL_FILES,
      prefix: VOICE_MODEL_PREFIX,
      fetchBytes,
      signal,
      onProgress: (filesCompleted, filesTotal) =>
        setResult({ filesCompleted, filesTotal }),
      store: {
        async has(key, sha256) {
          try {
            const head = await s3.send(
              new HeadObjectCommand({ Bucket: bucket.bucketName, Key: key }),
              { abortSignal: signal },
            );
            return head.Metadata?.sha256 === sha256;
          } catch (error) {
            if (
              error instanceof S3ServiceException &&
              error.$metadata.httpStatusCode === 404
            ) {
              return false;
            }
            throw error;
          }
        },
        async put({ key, body, contentType, contentEncoding, sha256 }) {
          await s3.send(
            new PutObjectCommand({
              Bucket: bucket.bucketName,
              Key: key,
              Body: body,
              ContentType: contentType,
              ContentEncoding: contentEncoding,
              CacheControl: VOICE_MODEL_CACHE_CONTROL,
              Metadata: { sha256 },
            }),
            { abortSignal: signal },
          );
        },
      },
    });

    await Settings.upsertAsync(
      { name: "voice.model" },
      {
        $set: {
          "value.prefix": VOICE_MODEL_PREFIX,
          "value.installedAt": new Date(),
        },
      },
    );
  },
});
