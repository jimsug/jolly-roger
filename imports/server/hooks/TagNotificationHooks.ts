import i18n from "i18next";
import Flags from "../../Flags";
import { normalizedTagForDingwordSearch } from "../../lib/fork/dingwordMatch";
import PuzzleNotifications from "../../lib/models/PuzzleNotifications";
import Puzzles from "../../lib/models/Puzzles";
import Tags from "../../lib/models/Tags";
import findDingwordRecipients from "../findDingwordRecipients";
import type { ForkHookset } from "../fork/ForkHooks";
import { serverLanguage } from "../lang";

// Notifies hunt members whose dingwords match a tag that was just added to a
// puzzle, the same way chat messages do, mutes on the puzzle included.
const TagNotificationHooks: ForkHookset = {
  name: "TagNotificationHooks",

  async onPuzzleTagAdded(
    puzzleId: string,
    tagId: string,
    addingUserId: string,
  ) {
    if (await Flags.activeAsync("disable.dingwords")) {
      return;
    }

    const puzzle = await Puzzles.findOneAsync(puzzleId);
    const tag = await Tags.findOneAsync(tagId);
    if (!puzzle || !tag) {
      return;
    }

    // Multi-word dingwords match single spaces, so "group:events" is
    // searched as "group events".
    const normalizedText = normalizedTagForDingwordSearch(tag.name);
    const content = i18n.t(
      "notification.puzzle.tagged",
      "{{puzzle}} has been tagged with '{{tag}}'",
      {
        lng: serverLanguage,
        puzzle: puzzle.title,
        tag: tag.name,
        // Plain text in the toast, so escaping only shows entities; drop once both i18n inits stop escaping
        interpolation: { escapeValue: false },
      },
    );

    // The same people a chat message with the tag's words would ding, so
    // the words they've muted on this puzzle count here too
    const recipients = await findDingwordRecipients({
      hunt: puzzle.hunt,
      puzzle: puzzleId,
      normalizedText,
      exclude: [addingUserId],
    });
    for (const [userId, dingwords] of recipients) {
      await PuzzleNotifications.insertAsync({
        user: userId,
        hunt: puzzle.hunt,
        puzzle: puzzleId,
        content,
        background: "secondary",
        dingwords,
      });
    }
  },
};

export default TagNotificationHooks;
