import { Meteor } from "meteor/meteor";
import i18n from "i18next";
import Flags from "../../Flags";
import chatMessagePath, { commentThreadOf } from "../../lib/chatMessagePath";
import isReaction from "../../lib/isReaction";
import isWhiteboardPuzzle from "../../lib/isWhiteboardPuzzle";
import Announcements from "../../lib/models/Announcements";
import type { ChatMessageContentType } from "../../lib/models/ChatMessages";
import ChatMessages from "../../lib/models/ChatMessages";
import Hunts from "../../lib/models/Hunts";
import MeteorUsers from "../../lib/models/MeteorUsers";
import type { PuzzleType } from "../../lib/models/Puzzles";
import Puzzles from "../../lib/models/Puzzles";
import Settings from "../../lib/models/Settings";
import Tags from "../../lib/models/Tags";
import nodeIsImage from "../../lib/nodeIsImage";
import nodeIsPuzzle from "../../lib/nodeIsPuzzle";
import nodeIsRoleMention from "../../lib/nodeIsRoleMention";
import nodeIsText from "../../lib/nodeIsText";
import { computeSolvedness } from "../../lib/solvedness";
import { type TagKind, tagKind, tagPrefixValue } from "../../lib/tagNames";
import { DiscordBot } from "../discord";
import { serverLanguage } from "../lang";
import currentTagSynonyms from "../tagSynonyms";
import type Hookset from "./Hookset";

async function makeDiscordBotFromSettings(): Promise<DiscordBot | undefined> {
  // Above all else, obey the circuit breaker
  if (await Flags.activeAsync("disable.discord")) {
    return undefined;
  }

  const botSettings = await Settings.findOneAsync({ name: "discord.bot" });
  if (botSettings?.name !== "discord.bot") {
    return undefined;
  }

  const token = botSettings.value?.token;
  if (!token) {
    return undefined;
  }

  return new DiscordBot(token);
}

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

async function tagsFieldForPuzzle(puzzle: PuzzleType) {
  const tagNameList = await Tags.find({
    _id: { $in: puzzle.tags },
  }).mapAsync((t) => t.name);
  if (tagNameList.length === 0) {
    return undefined;
  }
  return [
    {
      name: i18n.t("tags.tags", "Tags", { lng: serverLanguage }),
      value: tagNameList.map(formatTagForDiscord).join(" • "),
      inline: true,
    },
  ];
}

type DescriptionContent = { description: string };
type ImageContent = { image: { url: string } };
type Content = DescriptionContent | ImageContent;
async function renderChatMessageContent(
  content: ChatMessageContentType,
): Promise<Content> {
  if (content.children.length === 1 && nodeIsImage(content.children[0]!)) {
    return { image: { url: content.children[0].url } };
  }

  const chunks = await Promise.all(
    content.children.map(async (child) => {
      if (nodeIsImage(child)) {
        return ` ${child.url} `;
      }
      if (nodeIsText(child)) {
        return child.text;
      }
      if (nodeIsRoleMention(child)) {
        return ` @${child.roleId} `;
      }
      if (nodeIsPuzzle(child)) {
        const mentioned = await Puzzles.findOneAsync(child.puzzleId);
        if (!mentioned) {
          return " ??? ";
        }
        const url = Meteor.absoluteUrl(
          `hunts/${mentioned.hunt}/puzzles/${mentioned._id}`,
        );
        return ` [${escapeDiscordMarkdown(mentioned.title)}](${url}) `;
      }
      const user = await MeteorUsers.findOneAsync(child.userId);
      return ` @${user?.displayName ?? child.userId} `;
    }),
  );

  return { description: chunks.join("") };
}

const DiscordHooks: Hookset = {
  name: "DiscordHooks",

  async onAnnouncement(announcementId: string) {
    const bot = await makeDiscordBotFromSettings();
    if (!bot) {
      return;
    }

    const announcement = (await Announcements.findOneAsync(announcementId))!;
    const sender = (await MeteorUsers.findOneAsync(announcement.createdBy))!;
    const hunt = (await Hunts.findOneAsync(announcement.hunt))!;
    const messageObj = {
      embed: {
        title: `Announcement from ${sender.displayName ?? sender._id}`,
        description: announcement.message,
      },
    };
    if (hunt.announcementDiscordChannel) {
      await bot.postMessageToChannel(
        hunt.announcementDiscordChannel.id,
        messageObj,
      );
    }
  },

  async onPuzzleCreated(puzzleId: string) {
    const bot = await makeDiscordBotFromSettings();
    if (!bot) {
      return;
    }

    const puzzle = (await Puzzles.findOneAsync(puzzleId))!;
    const hunt = (await Hunts.findOneAsync(puzzle.hunt))!;
    // Creation messages go to their own channel when one is configured, so
    // the solve channel stays low-traffic.
    const channel =
      hunt.puzzleCreationDiscordChannel ?? hunt.puzzleHooksDiscordChannel;
    if (channel) {
      const title = i18n.t("discord.hooks.unlocked", "{{puzzle}} unlocked", {
        lng: serverLanguage,
        puzzle: puzzle.title,
      });

      const url = Meteor.absoluteUrl(
        `hunts/${puzzle.hunt}/puzzles/${puzzle._id}`,
      );
      const messageObj = {
        embed: {
          title,
          url,
          fields: await tagsFieldForPuzzle(puzzle),
        },
      };
      await bot.postMessageToChannel(channel.id, messageObj);
    }
  },

  async onPuzzleUpdated(puzzleId: string, oldPuzzle: PuzzleType) {
    const bot = await makeDiscordBotFromSettings();
    if (!bot) {
      return;
    }

    const puzzle = (await Puzzles.findOneAsync(puzzleId))!;
    if (puzzle.title === oldPuzzle.title) {
      return;
    }

    const hunt = (await Hunts.findOneAsync(puzzle.hunt))!;
    // Renames are chatter rather than progress, so they go to the firehose
    // channel rather than the solve channel.
    const channel = hunt.firehoseDiscordChannel;
    if (channel) {
      const title = i18n.t(
        "discord.hooks.renamed",
        "{{oldTitle}} renamed to {{newTitle}}",
        {
          lng: serverLanguage,
          oldTitle: oldPuzzle.title,
          newTitle: puzzle.title,
        },
      );

      const url = Meteor.absoluteUrl(
        `hunts/${puzzle.hunt}/puzzles/${puzzle._id}`,
      );
      const messageObj = {
        embed: {
          title,
          url,
          fields: await tagsFieldForPuzzle(puzzle),
        },
      };
      await bot.postMessageToChannel(channel.id, messageObj);
    }
  },

  async onPuzzleSolved(puzzleId: string) {
    const bot = await makeDiscordBotFromSettings();
    if (!bot) {
      return;
    }

    const puzzle = (await Puzzles.findOneAsync(puzzleId))!;
    const hunt = (await Hunts.findOneAsync(puzzle.hunt))!;
    if (hunt.puzzleHooksDiscordChannel) {
      const url = Meteor.absoluteUrl(
        `hunts/${puzzle.hunt}/puzzles/${puzzle._id}`,
      );
      const answers = puzzle.answers
        .map((answer) => `\`${answer}\``)
        .join(", ");
      const answerLabel = i18n.t("puzzle.answerOrGuess.Answer", {
        lng: serverLanguage,
        count: puzzle.expectedAnswerCount,
      });

      const solvedness = computeSolvedness(puzzle);
      const color = {
        solved: 0x00ff00,
        unsolved: 0xffff00,
        noAnswers: 0,
      }[solvedness];
      const solvedStr = {
        solved: i18n.t("discord.hooks.solved", "solved", {
          lng: serverLanguage,
        }),
        unsolved: i18n.t("discord.hooks.partiallySolved", "partially solved", {
          lng: serverLanguage,
        }),
        noAnswers: "",
      }[solvedness];
      const title = `${puzzle.title} ${solvedStr}`;
      const messageObj = {
        embed: {
          color,
          title,
          url,
          fields: [{ name: answerLabel, value: answers, inline: true }],
        },
      };
      await bot.postMessageToChannel(
        hunt.puzzleHooksDiscordChannel.id,
        messageObj,
      );
    }
  },

  async onChatMessageCreated(chatMessageId: string) {
    const bot = await makeDiscordBotFromSettings();
    if (!bot) {
      return;
    }

    const chatMessage = await ChatMessages.findOneAsync(chatMessageId);
    if (!chatMessage?.content) {
      return;
    }
    // Reactions are shown on the message they belong to, not mirrored.
    if (isReaction(chatMessage)) {
      return;
    }
    const puzzle = (await Puzzles.findOneAsync(chatMessage.puzzle))!;
    const hunt = (await Hunts.findOneAsync(chatMessage.hunt))!;
    if (hunt.firehoseDiscordChannel) {
      const channel = hunt.firehoseDiscordChannel.id;

      let name: string;
      if (!chatMessage.sender) {
        name = "Jolly Roger";
      } else {
        name = chatMessage.sender;
        const user = await MeteorUsers.findOneAsync(chatMessage.sender);
        if (user?.discordAccount) {
          name = user.discordAccount.username;
        } else if (user?.displayName) {
          name = user.displayName;
        }
      }

      // A whiteboard message links to the board (at its thread, for a
      // comment) rather than the hidden puzzle, which would only redirect.
      const whiteboard = isWhiteboardPuzzle(puzzle);
      const url = Meteor.absoluteUrl(
        chatMessagePath({
          hunt: chatMessage.hunt,
          puzzle: chatMessage.puzzle,
          whiteboard,
          message: whiteboard ? chatMessage._id : undefined,
          thread: commentThreadOf(chatMessage),
        }),
      );
      let title = puzzle.title;
      if (title.length > 25) {
        title = `${title.slice(0, 24)}…`;
      }

      const description = await renderChatMessageContent(chatMessage.content);
      const msg = {
        embed: {
          author: {
            name,
          },
          url,
          title,
          ...description,
        },
        nonce: chatMessageId,
        allowed_mentions: {
          parse: [],
        },
      };

      void bot.postMessageToChannel(channel, msg);
    }
  },
};

export default DiscordHooks;
