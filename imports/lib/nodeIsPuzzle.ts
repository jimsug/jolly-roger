import type { ChatMessagePuzzleNodeType } from "./fork/chatMessageFields";
import type { ChatMessageContentNodeType } from "./models/ChatMessages";

export default function nodeIsPuzzle(
  node: ChatMessageContentNodeType,
): node is ChatMessagePuzzleNodeType {
  return "type" in node && node.type === "puzzle";
}
