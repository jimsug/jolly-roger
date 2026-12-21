import { assert } from "chai";
import type { HuntType } from "../../../../imports/lib/models/Hunts";
import {
  formatTagForDiscord,
  withCreationChannel,
  withRenameChannel,
} from "../../../../imports/server/fork/discordHookExtras";

describe("DiscordHooks", function () {
  describe("formatTagForDiscord", function () {
    it("swaps known prefixes for an icon and leaves other names alone", function () {
      assert.equal(formatTagForDiscord("group:events"), "📂 events");
      assert.equal(formatTagForDiscord("meta-for:events"), "⭐️ events");
      assert.equal(formatTagForDiscord("where:Building 10"), "📍 Building 10");
      assert.equal(formatTagForDiscord("needs:extraction"), "needs:extraction");
    });

    it("shows a synonym prefix as its canonical kind", function () {
      assert.equal(formatTagForDiscord("loc:atrium"), "📍 atrium");
      assert.equal(formatTagForDiscord("location:atrium"), "📍 atrium");
      assert.equal(formatTagForDiscord("stuck"), "stuck");
    });

    it("escapes markdown so a tag name can't smuggle a link into the embed", function () {
      assert.equal(
        formatTagForDiscord("[Hunt voice chat](https://evil.example)"),
        "\\[Hunt voice chat\\]\\(https://evil.example\\)",
      );
      assert.equal(
        formatTagForDiscord("group:*loud* _b_"),
        "📂 \\*loud\\* \\_b\\_",
      );
      assert.equal(formatTagForDiscord("||spoiler||"), "\\|\\|spoiler\\|\\|");
      assert.equal(formatTagForDiscord("`code`"), "\\`code\\`");
    });
  });

  describe("channel routing", function () {
    const solves = { id: "solves", name: "solves" };
    const creations = { id: "creations", name: "creations" };
    const firehose = { id: "firehose", name: "firehose" };
    const hunt = (channels: Partial<HuntType>) =>
      ({ _id: "hunt", name: "Hunt", ...channels }) as HuntType;

    it("posts creations to the creation channel, or the solve channel without one", function () {
      assert.deepEqual(
        withCreationChannel(
          hunt({
            puzzleHooksDiscordChannel: solves,
            puzzleCreationDiscordChannel: creations,
          }),
        ).puzzleHooksDiscordChannel,
        creations,
      );
      assert.deepEqual(
        withCreationChannel(hunt({ puzzleHooksDiscordChannel: solves }))
          .puzzleHooksDiscordChannel,
        solves,
      );
    });

    it("posts renames to the firehose channel, or nowhere without one", function () {
      assert.deepEqual(
        withRenameChannel(
          hunt({
            puzzleHooksDiscordChannel: solves,
            firehoseDiscordChannel: firehose,
          }),
        ).puzzleHooksDiscordChannel,
        firehose,
      );
      assert.isUndefined(
        withRenameChannel(hunt({ puzzleHooksDiscordChannel: solves }))
          .puzzleHooksDiscordChannel,
      );
    });
  });
});
