import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import { assert } from "chai";
import Settings from "../../../../imports/lib/models/Settings";
import type { VoiceModelFile } from "../../../../imports/lib/voiceModel";
import {
  VOICE_COHORT_PATH,
  VOICE_MODEL_FILES,
  VOICE_MODEL_PREFIX,
  VOICE_ORT_BUNDLE_PATH,
  VOICE_SPEAKER_DOWNLOAD_BYTES,
  VOICE_SPEAKER_MODEL_PATH,
  VOICE_TRANSCRIBER_DOWNLOAD_BYTES,
} from "../../../../imports/lib/voiceModel";
import installVoiceModelFiles from "../../../../imports/server/installVoiceModelFiles";
import voiceModelBaseUrl from "../../../../imports/server/voiceModelBaseUrl";
import asUser from "../../../lib/asUser";
import resetDatabase from "../../../lib/resetDatabase";

const bytesOf = (text: string) => new TextEncoder().encode(text);
const sha256 = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

const fileFor = (
  path: string,
  content: string,
  gzip = false,
): VoiceModelFile => {
  const bytes = bytesOf(content);
  return {
    path,
    source: `https://example.com/${path}`,
    sha256: sha256(bytes),
    bytes: bytes.byteLength,
    contentType: "application/json",
    ...(gzip ? { gzip } : {}),
  };
};

describe("voice model", function () {
  describe("installVoiceModelFiles", function () {
    const contents: Record<string, string> = {
      "https://example.com/a.json": '{"a":1}',
      "https://example.com/b.js": "export const b = 2;",
    };
    const fetchBytes = (url: string) => {
      const content = contents[url];
      return content === undefined
        ? Promise.reject(new Error(`no ${url}`))
        : Promise.resolve(bytesOf(content));
    };

    it("copies what isn't stored yet, gzipping where asked, and reports progress", async function () {
      const a = fileFor("a.json", contents["https://example.com/a.json"]!);
      const b = fileFor("b.js", contents["https://example.com/b.js"]!, true);
      const put: Record<string, { body: Uint8Array; encoding?: string }> = {};
      const progress: string[] = [];
      await installVoiceModelFiles({
        files: [a, b],
        prefix: "voice/test",
        fetchBytes,
        store: {
          has: (key) => Promise.resolve(key === "voice/test/a.json"),
          put: ({ key, body, contentEncoding }) => {
            put[key] = { body, encoding: contentEncoding };
            return Promise.resolve();
          },
        },
        onProgress: (done, total) => {
          progress.push(`${done}/${total}`);
        },
      });
      assert.sameMembers(Object.keys(put), ["voice/test/b.js"]);
      assert.equal(put["voice/test/b.js"]?.encoding, "gzip");
      assert.equal(
        gunzipSync(put["voice/test/b.js"]!.body).toString(),
        "export const b = 2;",
      );
      assert.deepEqual(progress, ["0/2", "1/2", "2/2"]);
    });

    it("refuses a file that isn't the pinned content", async function () {
      const a = { ...fileFor("a.json", '{"a":1}'), sha256: "0".repeat(64) };
      let stored = false;
      try {
        await installVoiceModelFiles({
          files: [a],
          prefix: "voice/test",
          fetchBytes,
          store: {
            has: () => Promise.resolve(false),
            put: () => {
              stored = true;
              return Promise.resolve();
            },
          },
        });
        assert.fail("expected it to refuse");
      } catch (error) {
        assert.match((error as Error).message, /isn't the pinned file/);
      }
      assert.isFalse(stored);
    });

    it("pins every real file by hash and size", function () {
      for (const file of VOICE_MODEL_FILES) {
        assert.match(file.sha256, /^[0-9a-f]{64}$/, file.path);
        assert.isAbove(file.bytes, 0, file.path);
        assert.match(file.source, /^(https:\/\/|private:)/, file.path);
      }
    });
  });

  describe("download sizes", function () {
    it("counts what the check loads apart from what a voice sample adds", function () {
      const mb = (bytes: number) => Math.round(bytes / 1e6);
      assert.equal(mb(VOICE_TRANSCRIBER_DOWNLOAD_BYTES), 52);
      assert.equal(mb(VOICE_SPEAKER_DOWNLOAD_BYTES), 30);
      assert.deepEqual(
        VOICE_MODEL_FILES.filter((f) => f.speaker).map((f) => f.path),
        [VOICE_ORT_BUNDLE_PATH, VOICE_SPEAKER_MODEL_PATH, VOICE_COHORT_PATH],
      );
    });
  });

  describe("voiceModelBaseUrl", function () {
    this.timeout(30000);

    this.beforeEach(async function () {
      await resetDatabase("voiceModelBaseUrl");
    });

    it("is the bucket's prefix once this version is installed there", async function () {
      assert.isUndefined(await voiceModelBaseUrl(), "nothing configured");

      const admin = await Accounts.createUserAsync({
        email: "admin@example.com",
        password: "password",
      });
      const insert = (setting: Parameters<typeof Settings.insertAsync>[0]) =>
        asUser(admin, () => Settings.insertAsync(setting));
      await insert({
        name: "s3.image_bucket",
        value: { bucketName: "jr-images", bucketRegion: "ap-southeast-2" },
      });
      assert.isUndefined(await voiceModelBaseUrl(), "not installed");

      await insert({
        name: "voice.model",
        value: { prefix: "voice/an-older-version", installedAt: new Date() },
      });
      assert.isUndefined(await voiceModelBaseUrl(), "an older version");

      await Settings.updateAsync(
        { name: "voice.model" },
        { $set: { "value.prefix": VOICE_MODEL_PREFIX } },
      );
      assert.equal(
        await voiceModelBaseUrl(),
        `https://s3.ap-southeast-2.amazonaws.com/jr-images/${VOICE_MODEL_PREFIX}`,
      );
    });

    it("is a local copy in development when one is set, installed or not", async function () {
      const saved = process.env.VOICE_MODEL_LOCAL_BASE;
      process.env.VOICE_MODEL_LOCAL_BASE = "http://127.0.0.1:3700/";
      try {
        assert.equal(
          await voiceModelBaseUrl(),
          Meteor.isDevelopment
            ? `http://127.0.0.1:3700/${VOICE_MODEL_PREFIX}`
            : undefined,
        );
      } finally {
        if (saved === undefined) delete process.env.VOICE_MODEL_LOCAL_BASE;
        else process.env.VOICE_MODEL_LOCAL_BASE = saved;
      }
    });
  });
});
