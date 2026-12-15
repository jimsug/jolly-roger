import { Meteor } from "meteor/meteor";
import Bugsnag from "@bugsnag/js";
import { assert } from "chai";
import sinon from "sinon";
import z from "zod";
import Logger from "../../../../imports/Logger";
import TypedMethod, {
  stringifyMethodArgs,
} from "../../../../imports/methods/TypedMethod";

// A word that must not turn up anywhere a sensitive method's failure is
// recorded
const SECRET = "semaphore";

const SensitiveArgs = z.tuple([z.strictObject({ words: z.string().max(40) })]);
// Test-only methods that always fail, one marked sensitive
const sensitiveMethod = new TypedMethod(
  "test.methods.TypedMethod.sensitive",
  SensitiveArgs,
  z.void(),
  { sensitiveArgs: true },
);
const plainMethod = new TypedMethod(
  "test.methods.TypedMethod.plain",
  SensitiveArgs,
  z.void(),
);

if (Meteor.isServer) {
  const defineMethod: typeof import("../../../../imports/server/methods/defineMethod").default =
    require("../../../../imports/server/methods/defineMethod").default;

  for (const method of [sensitiveMethod, plainMethod]) {
    defineMethod(method, {
      run() {
        if (!Meteor.isAppTest) {
          throw new Meteor.Error(500, "This code must not run in production");
        }
        throw new Meteor.Error(403, "Refused");
      },
    });
  }
}

describe("stringifyMethodArgs", () => {
  it("returns undefined for non-objects or falsy values", () => {
    assert.isUndefined(stringifyMethodArgs(undefined));
    assert.isUndefined(stringifyMethodArgs(null));
    assert.isUndefined(stringifyMethodArgs(123));
    assert.isUndefined(stringifyMethodArgs("string"));
    assert.isUndefined(stringifyMethodArgs(true));
  });

  it("serializes normal objects as JSON", () => {
    assert.equal(
      stringifyMethodArgs({ foo: "bar", count: 42 }),
      JSON.stringify({ foo: "bar", count: 42 }),
    );
  });

  it("masks Uint8Array binary fields with their size", () => {
    for (const size of [0, 1, 2, 3, 4, 5]) {
      const data = new Uint8Array(size);
      const stringified = stringifyMethodArgs({
        name: "avatar",
        data,
      });
      assert.isDefined(stringified);
      const parsed = JSON.parse(stringified);
      assert.deepEqual(parsed, {
        name: "avatar",
        data: { $binary: `<${size} bytes>` },
      });
    }
  });

  it("masks nested Uint8Array binary fields", () => {
    const data = new Uint8Array(1024);
    const stringified = stringifyMethodArgs({
      nested: {
        file: {
          data,
        },
      },
    });
    assert.isDefined(stringified);
    const parsed = JSON.parse(stringified);
    assert.deepEqual(parsed, {
      nested: {
        file: {
          data: { $binary: "<1024 bytes>" },
        },
      },
    });
  });
});

describe("TypedMethod sensitiveArgs", function () {
  afterEach(function () {
    sinon.restore();
  });

  // Calls the method, which fails, and returns everything the failure left
  // in Bugsnag (breadcrumbs, and on the server the report's metadata) and
  // the log, as JSON
  const recordFailure = async (
    method: typeof sensitiveMethod,
    words: string,
  ) => {
    sinon.stub(Bugsnag, "isStarted").returns(true);
    const breadcrumbs = sinon.stub(Bugsnag, "leaveBreadcrumb");
    const reported: unknown[] = [];
    sinon.stub(Bugsnag, "notify").callsFake((error, onError) => {
      const event = {
        addMetadata: (section: string, values: unknown) => {
          reported.push({ section, values });
        },
      };
      void onError?.(event as any, () => undefined);
      reported.push(String((error as Error).stack));
    });
    const info = sinon.stub(Logger, "info");
    const error = sinon.stub(Logger, "error");

    let thrown: unknown;
    try {
      await method.callPromise({ words });
    } catch (e) {
      thrown = e;
    } finally {
      sinon.restore();
    }
    assert.isDefined(thrown, "the method should have failed");
    return {
      breadcrumbs: breadcrumbs.args.map(([, metadata]) => metadata),
      reported,
      recorded: JSON.stringify({
        breadcrumbs: breadcrumbs.args,
        reported,
        logged: [...info.args, ...error.args],
        thrown: String((thrown as Error).stack ?? thrown),
      }),
    };
  };

  it("leaves the arguments out of what it gives logs and reports", function () {
    const args = [{ words: SECRET }];
    assert.equal(sensitiveMethod.argsForLog(args), "<redacted>");
    assert.equal(plainMethod.argsForLog(args), stringifyMethodArgs(args));
  });

  it("records a failed call's arguments only when they aren't sensitive", async function () {
    const plain = await recordFailure(plainMethod, SECRET);
    // Proves the paths below are being watched
    assert.include(plain.recorded, SECRET);

    const sensitive = await recordFailure(sensitiveMethod, SECRET);
    assert.notInclude(sensitive.recorded, SECRET);
    assert.deepEqual(sensitive.breadcrumbs, [
      { method: sensitiveMethod.name, arguments: "<redacted>" },
    ]);
    if (Meteor.isServer) {
      assert.deepInclude(sensitive.reported, {
        section: "method",
        values: { arguments: "<redacted>" },
      });
    }
  });

  it("keeps the arguments out of a sensitive call's validation failure", async function () {
    const { recorded } = await recordFailure(
      sensitiveMethod,
      `${SECRET} `.repeat(10),
    );
    assert.notInclude(recorded, SECRET);
  });
});
