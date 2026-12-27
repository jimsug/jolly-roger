import type { TFunction } from "i18next";
import type { ChatMessageContentType } from "../lib/models/ChatMessages";
import nodeIsImage from "../lib/nodeIsImage";
import nodeIsMention from "../lib/nodeIsMention";
import nodeIsPuzzle from "../lib/nodeIsPuzzle";
import nodeIsRoleMention from "../lib/nodeIsRoleMention";
import firehosePuzzleLink from "./components/fork/chat/firehosePuzzleLink";

export default function flattenChatContent(
  content: ChatMessageContentType,
  displayNames: Map<string, string>,
  t: TFunction,
): string {
  return content.children
    .map((child) => {
      if (nodeIsMention(child)) {
        return ` @${displayNames.get(child.userId) ?? "???"} `;
      } else if (nodeIsRoleMention(child)) {
        return ` @${child.roleId} `;
      } else if (nodeIsImage(child)) {
        return t("chat.image", "[image]");
      } else if (nodeIsPuzzle(child)) {
        // fork: a link to another puzzle
        return firehosePuzzleLink(child.puzzleId, t);
      } else {
        return child.text;
      }
    })
    .join(" ");
}
