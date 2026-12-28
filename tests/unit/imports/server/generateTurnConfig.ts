import crypto from "node:crypto";
import { assert } from "chai";
import generateTurnConfig from "../../../../imports/server/generateTurnConfig";

describe("generateTurnConfig", function () {
  it("is unset without a server or any credentials", function () {
    assert.isUndefined(generateTurnConfig({}));
    assert.isUndefined(generateTurnConfig({ TURN_SECRET: "sekrit" }));
    assert.isUndefined(
      generateTurnConfig({ TURN_SERVER: " , ", TURN_SECRET: "sekrit" }),
    );
    assert.isUndefined(generateTurnConfig({ TURN_SERVER: "turn:a" }));
    // A username without a credential doesn't count as static credentials
    assert.isUndefined(
      generateTurnConfig({ TURN_SERVER: "turn:a", TURN_USERNAME: "user" }),
    );
  });

  it("derives time-limited credentials from the shared secret", function () {
    const now = Math.floor(Date.now() / 1000);
    const config = generateTurnConfig({
      TURN_SERVER: "turn:turn.example.com:443",
      TURN_SECRET: "sekrit",
    });
    assert.isDefined(config);
    assert.equal(config.urls, '["turn:turn.example.com:443"]');

    const [validUntil, nonce] = config.username.split(":");
    const threeDays = 3 * 24 * 60 * 60;
    assert.approximately(Number(validUntil), now + threeDays, 5);
    assert.isNotEmpty(nonce);
    assert.equal(
      config.credential,
      crypto
        .createHmac("sha1", "sekrit")
        .update(config.username)
        .digest("base64"),
    );
  });

  it("uses static credentials when both are set and there's no shared secret", function () {
    const env = {
      TURN_SERVER: "turn:turn.example.com:443",
      TURN_USERNAME: "user",
      TURN_CREDENTIAL: "password",
    };
    assert.deepEqual(generateTurnConfig(env), {
      urls: '["turn:turn.example.com:443"]',
      username: "user",
      credential: "password",
    });
  });

  it("prefers a shared secret to static credentials", function () {
    const config = generateTurnConfig({
      TURN_SERVER: "turn:turn.example.com:443",
      TURN_SECRET: "sekrit",
      TURN_USERNAME: "user",
      TURN_CREDENTIAL: "password",
    });
    assert.isDefined(config);
    assert.notEqual(config.username, "user");
    assert.equal(
      config.credential,
      crypto
        .createHmac("sha1", "sekrit")
        .update(config.username)
        .digest("base64"),
    );
  });

  it("splits a comma-separated server list", function () {
    const servers =
      "turn:turn.example.com:80, turn:turn.example.com:443?transport=tcp,";
    const urls = (env: NodeJS.ProcessEnv) => {
      const config = generateTurnConfig(env);
      assert.isDefined(config);
      return JSON.parse(config.urls);
    };
    assert.deepEqual(
      urls({
        TURN_SERVER: servers,
        TURN_USERNAME: "user",
        TURN_CREDENTIAL: "password",
      }),
      ["turn:turn.example.com:80", "turn:turn.example.com:443?transport=tcp"],
    );
    assert.deepEqual(urls({ TURN_SERVER: servers, TURN_SECRET: "sekrit" }), [
      "turn:turn.example.com:80",
      "turn:turn.example.com:443?transport=tcp",
    ]);
    // A single server is a list of one
    assert.deepEqual(
      urls({
        TURN_SERVER: " turn:turn.example.com:443 ,",
        TURN_SECRET: "sekrit",
      }),
      ["turn:turn.example.com:443"],
    );
  });
});
