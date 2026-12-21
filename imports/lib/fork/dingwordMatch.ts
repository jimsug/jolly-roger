import type { Meteor } from "meteor/meteor";
import type { ChatMessageType } from "../models/ChatMessages";
import nodeIsMention from "../nodeIsMention";
import nodeIsRoleMention from "../nodeIsRoleMention";
import nodeIsText from "../nodeIsText";
import { listAllRolesForHunt } from "../permission_stubs";

type NeededChatFields = "content" | "sender" | "hunt";
type PartialChatMessageType = Pick<ChatMessageType, NeededChatFields>;

// The fork's dingword matching, used everywhere in place of upstream's
// ../dingwordLogic: whole words by default (a user's "Match start" setting,
// dingwordsOpenMatch, matches word starts as upstream does), per-puzzle mutes,
// tag dings, and looser matching with aliases for voice transcripts. Kept
// apart from upstream's file so upstream's rework of its matching merges
// cleanly; once that lands, typed chat can use upstream's tokenizer with the
// Match start setting layered on top.

// Stored in a user's suppressedDingwords[hunt][puzzle] list to mute every
// dingword on that puzzle, not just one.
export const SUPPRESS_ALL_DINGWORDS = "__ALL__";

// Lowercases text and collapses runs of whitespace, so a dingword normalised
// the same way can be found in it with a plain substring search.
export function normalizeDingwordText(text: string): string {
  return text.trim().toLowerCase().replaceAll(/\s+/g, " ");
}

export function normalizedForDingwordSearch(
  chatMessage: PartialChatMessageType,
): string {
  return normalizeDingwordText(
    chatMessage.content?.children
      .map((child) => {
        if (nodeIsText(child)) {
          return child.text;
        } else {
          // No need to look for dingwords in @-mentions, but let them split words
          return " ";
        }
      })
      .join("") ?? "",
  );
}

// A tag name as text to search for dingwords in, with colons splitting words
// the way spaces do.
export function normalizedTagForDingwordSearch(name: string): string {
  return normalizeDingwordText(name.replaceAll(":", " "));
}

// A word character for the purpose of dingword boundaries: letters, digits
// and underscore, in any script. Both are sticky so they test one position
// of the message rather than scanning it.
const WORD_CHAR_BEFORE = /(?<=[\p{L}\p{N}_])/uy;
const WORD_CHAR_AT = /[\p{L}\p{N}_]/uy;

function wordCharBefore(text: string, index: number): boolean {
  WORD_CHAR_BEFORE.lastIndex = index;
  return WORD_CHAR_BEFORE.test(text);
}

function wordCharAt(text: string, index: number): boolean {
  WORD_CHAR_AT.lastIndex = index;
  return WORD_CHAR_AT.test(text);
}

// Whether a normalised dingword appears in the normalised message. The
// dingword must start at a word boundary; matching whole words (the default)
// it must end at one too, while matching word starts (openMatch) it can be
// the start of a longer word ("logic" dings on "logician").
function dingwordAppears(
  message: string,
  dingword: string,
  openMatch: boolean | undefined,
): boolean {
  for (
    let start = message.indexOf(dingword);
    start !== -1;
    start = message.indexOf(dingword, start + 1)
  ) {
    if (
      !wordCharBefore(message, start) &&
      (openMatch || !wordCharAt(message, start + dingword.length))
    ) {
      return true;
    }
  }
  return false;
}

const APOSTROPHES = /['\u2018\u2019]/g;

// Normalises a speech transcript for dingword search, more loosely than
// typed text: accents go ("Vigenere" for Vigenère) and apostrophes split
// words, so "Priya's" still has "Priya" in it. A transcriber's spelling of
// these is a guess, where someone typing chose theirs.
export function foldDingwordText(text: string): string {
  return normalizeDingwordText(
    text
      .normalize("NFD")
      .replaceAll(/\p{M}/gu, "")
      .replaceAll(APOSTROPHES, " "),
  );
}

// The forms of a dingword to look for in text normalised one way or the
// other. Folded, a dingword with an apostrophe is looked for both split
// there and run together, since a transcriber writes "knights tour" as
// often as "knight's tour".
function dingwordForms(dingword: string, folded: boolean): string[] {
  if (!folded) {
    return [normalizeDingwordText(dingword)];
  }
  return [
    ...new Set([
      foldDingwordText(dingword),
      foldDingwordText(dingword.replaceAll(APOSTROPHES, "")),
    ]),
  ];
}

// Transcribers split and join compounds as they please ("pig pen" for
// pigpen, and the other way), so folded matching ignores the spaces in a
// dingword and allows one between any two of its letters. Only for
// dingwords long enough that this can't find them by chance.
export const SPACING_MIN_LETTERS = 5;
const REGEX_SYNTAX = /[\\^$.*+?()[\]{}|/]/g;

function appearsAnySpacing(
  message: string,
  form: string,
  openMatch: boolean | undefined,
): boolean {
  const letters = Array.from(form.replaceAll(" ", ""));
  if (letters.length < SPACING_MIN_LETTERS) return false;
  const body = letters
    .map((c) => c.replaceAll(REGEX_SYNTAX, "\\$&"))
    .join(" ?");
  const end = openMatch ? "" : "(?![\\p{L}\\p{N}_])";
  return new RegExp(`(?<![\\p{L}\\p{N}_])${body}${end}`, "u").test(message);
}

// Returns the dingwords that appear in the message, so callers can tell the
// user which word dinged them (and offer to mute it). With folded, the
// message was normalised by foldDingwordText rather than
// normalizeDingwordText.
// With folded, a dingword's aliases (other spellings a transcriber writes
// for it) count as the dingword too, and spaces inside a dingword don't
// matter (appearsAnySpacing).
export function dingwordsMatchingMessage(
  normalizedMessage: string,
  user: Pick<
    Meteor.User,
    "dingwords" | "dingwordsOpenMatch" | "dingwordAliases"
  >,
  { folded = false }: { folded?: boolean } = {},
): string[] {
  return (user.dingwords ?? []).filter((dingword) =>
    [dingword, ...(folded ? aliasesFor(user, dingword) : [])].some((spelling) =>
      dingwordForms(spelling, folded).some(
        (form) =>
          form !== "" &&
          (dingwordAppears(normalizedMessage, form, user.dingwordsOpenMatch) ||
            (folded &&
              appearsAnySpacing(
                normalizedMessage,
                form,
                user.dingwordsOpenMatch,
              ))),
      ),
    ),
  );
}

// A dingword's aliases, as the user set them
export function aliasesFor(
  user: Pick<Meteor.User, "dingwordAliases">,
  dingword: string,
): string[] {
  const key = normalizeDingwordText(dingword);
  return (
    user.dingwordAliases?.find((a) => normalizeDingwordText(a.dingword) === key)
      ?.aliases ?? []
  );
}

export function dingedByMentions(
  chatMessage: PartialChatMessageType,
  user: Pick<Meteor.User, "_id">,
): boolean {
  return (chatMessage.content?.children ?? []).some((child) => {
    if (nodeIsMention(child)) {
      return child.userId === user._id;
    } else {
      return false;
    }
  });
}

export function dingedByRoleMentions(
  chatMessage: PartialChatMessageType,
  user: Meteor.User,
): boolean {
  const roles = listAllRolesForHunt(user, { _id: chatMessage.hunt });
  return (chatMessage.content?.children ?? []).some((child) => {
    if (nodeIsRoleMention(child)) {
      return roles.includes(child.roleId);
    } else {
      return false;
    }
  });
}

export function messageDingsUser(
  chatMessage: PartialChatMessageType,
  user: Meteor.User,
): boolean {
  if (chatMessage.sender === user._id || chatMessage.sender === undefined) {
    // You can never be dinged by yourself, nor by system messages.
    return false;
  }
  const normalizedText = normalizedForDingwordSearch(chatMessage);
  const dingedByDingwords =
    dingwordsMatchingMessage(normalizedText, user).length > 0;
  return (
    dingedByDingwords ||
    dingedByMentions(chatMessage, user) ||
    dingedByRoleMentions(chatMessage, user)
  );
}
