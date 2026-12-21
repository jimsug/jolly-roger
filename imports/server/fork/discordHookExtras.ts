import { Meteor } from "meteor/meteor";
import chatMessagePath, { commentThreadOf } from "../../lib/chatMessagePath";
import isReaction from "../../lib/isReaction";
import isWhiteboardPuzzle from "../../lib/isWhiteboardPuzzle";
import type { ChatMessageType } from "../../lib/models/ChatMessages";
import type { HuntType } from "../../lib/models/Hunts";
import type { PuzzleType } from "../../lib/models/Puzzles";
import Puzzles from "../../lib/models/Puzzles";
import { type TagKind, tagKind, tagPrefixValue } from "../../lib/tagNames";
import currentTagSynonyms from "../tagSynonyms";

// The fork's side of upstream's DiscordHooks: how tags and linked puzzles
// render in embeds, which channel creations and renames go to, where a
// firehose message links, and which messages aren't mirrored at all.

// Embed field values render markdown, so anything a tag name could smuggle in
// (a masked link, a spoiler, emphasis) is escaped. Discord hides the
// backslashes when it renders, so ordinary names look unchanged.
function escapeDiscordMarkdown(text: string): string {
  return text.replaceAll(/[\\`*_~|[\]()<>#-]/g, "\\$&");
}

// The kinds of tag whose prefix an embed shows as an emoji, matching the
// icons on the puzzle list's chips.
const TAG_KIND_EMOJI: Partial<Record<TagKind, string>> = {
  group: "📂",
  metaFor: "⭐️",
  location: "📍",
};

// Prefixed tags show an icon in place of the prefix so a long tag list stays
// readable in an embed. A synonym ("loc:") shows as its canonical kind.
export function formatTagForDiscord(tagName: string): string {
  const synonyms = currentTagSynonyms();
  const emoji = TAG_KIND_EMOJI[tagKind(tagName, synonyms)];
  const value = tagPrefixValue(tagName, synonyms);
  if (emoji && value !== undefined) {
    return `${emoji} ${escapeDiscordMarkdown(value)}`;
  }
  return escapeDiscordMarkdown(tagName);
}

// A puzzle's tags as the value of its embed's Tags field
export const formatTagsForDiscord = (tagNames: string[]) =>
  tagNames.map(formatTagForDiscord).join(" • ");

// A puzzle linked in a chat message, as a link in the firehose embed
export async function discordPuzzleLink(puzzleId: string) {
  const mentioned = await Puzzles.findOneAsync(puzzleId);
  if (!mentioned) {
    return " ??? ";
  }
  const url = Meteor.absoluteUrl(
    `hunts/${mentioned.hunt}/puzzles/${mentioned._id}`,
  );
  return ` [${escapeDiscordMarkdown(mentioned.title)}](${url}) `;
}

// The hunt as onPuzzleCreated sees it: creation messages go to their own
// channel when one is configured, so the solve channel stays low-traffic.
export const withCreationChannel = (hunt: HuntType): HuntType => ({
  ...hunt,
  puzzleHooksDiscordChannel:
    hunt.puzzleCreationDiscordChannel ?? hunt.puzzleHooksDiscordChannel,
});

// The hunt as onPuzzleUpdated sees it: renames are chatter rather than
// progress, so they go to the firehose channel rather than the solve
// channel (and nowhere without one).
export const withRenameChannel = (hunt: HuntType): HuntType => ({
  ...hunt,
  puzzleHooksDiscordChannel: hunt.firehoseDiscordChannel,
});

// Reactions are shown on the message they belong to, not mirrored.
export const skipsDiscordMirror = (chatMessage: ChatMessageType) =>
  isReaction(chatMessage);

// Where a firehose message links. A whiteboard message links to the board
// (at its thread, for a comment) rather than the hidden puzzle, which would
// only redirect.
export function chatMessageDiscordPath(
  chatMessage: ChatMessageType,
  puzzle: PuzzleType,
) {
  const whiteboard = isWhiteboardPuzzle(puzzle);
  return chatMessagePath({
    hunt: chatMessage.hunt,
    puzzle: chatMessage.puzzle,
    whiteboard,
    message: whiteboard ? chatMessage._id : undefined,
    thread: commentThreadOf(chatMessage),
  });
}
