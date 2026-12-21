import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { assert } from "chai";
import type React from "react";
import sinon from "sinon";
import { ThemeProvider } from "styled-components";
import type {
  ForkChat,
  ForkChatMessage,
} from "../../../../imports/client/components/fork/chat/ForkChatContext";
import {
  ForkChatContext,
  ForkChatStore,
  PinnedPaneContext,
} from "../../../../imports/client/components/fork/chat/ForkChatContext";
import { ChatHistoryMessage } from "../../../../imports/client/components/PuzzlePage";
import { lightTheme } from "../../../../imports/client/theme";

const SELF = "historySelf";
const OTHER = "historyOther";

const message = (
  sender: string,
  {
    deleted = false,
    ...extra
  }: { edited?: boolean; editedAt?: Date; deleted?: boolean } = {},
): ForkChatMessage => ({
  _id: `${sender}Message`,
  hunt: "hunt",
  puzzle: "puzzle",
  sender,
  // A deleted message has no content left
  content: deleted
    ? undefined
    : {
        type: "message" as const,
        children: [{ text: `from ${sender}` }],
      },
  timestamp: new Date(),
  ...extra,
});

// The fork's chat state, as the puzzle page provides it
const forkChat = (): ForkChat => {
  const store = new ForkChatStore({
    messages: [],
    reactionsByParent: new Map(),
    commentsWithOthersReplies: new Set(),
    pinnedMessage: undefined,
    displayNames: new Map(),
    replyingTo: undefined,
    pulsingMessageId: undefined,
    initialMessageId: undefined,
    deleting: undefined,
  });
  return {
    store,
    huntId: "hunt",
    puzzleId: "puzzle",
    messageElements: new Map(),
    reply: sinon.fake(),
    cancelReply: sinon.fake(),
    requestDelete: (m) => store.set({ deleting: m }),
    cancelDelete: sinon.fake(),
    initialMessageShown: sinon.fake(),
    scrollToMessage: sinon.fake.returns(true),
    registerHistory: () => () => undefined,
    registerInput: () => () => undefined,
  };
};

const renderMessage = (
  shown: ForkChatMessage,
  {
    chat = forkChat(),
    inPinnedPane = false,
    ...props
  }: Partial<React.ComponentProps<typeof ChatHistoryMessage>> & {
    chat?: ForkChat;
    inPinnedPane?: boolean;
  } = {},
) => {
  render(
    <ThemeProvider theme={lightTheme}>
      <ForkChatContext value={chat}>
        <PinnedPaneContext value={inPinnedPane}>
          <ChatHistoryMessage
            message={shown}
            displayNames={
              new Map([
                [SELF, "Self"],
                [OTHER, "Other"],
              ])
            }
            isSystemMessage={false}
            isHighlighted={false}
            suppressSender={false}
            selfUserId={SELF}
            roles={[]}
            users={[]}
            onEdit={sinon.fake()}
            onDelete={sinon.fake()}
            {...props}
          />
        </PinnedPaneContext>
      </ForkChatContext>
    </ThemeProvider>,
  );
  return chat;
};

describe("ChatHistoryMessage", function () {
  afterEach(function () {
    cleanup();
  });

  it("offers Edit and Delete on your own message, through the fork's pill", function () {
    const onEdit = sinon.fake();
    const mine = message(SELF);
    const chat = renderMessage(mine, { onEdit });
    fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
    assert.isTrue(onEdit.calledOnceWith(mine), "upstream's edit flow");
    fireEvent.click(screen.getByRole("button", { name: "Delete message" }));
    assert.equal(
      chat.store.getState().deleting,
      mine,
      "the fork's delete dialog",
    );
    assert.lengthOf(
      screen.getAllByRole("button", { name: "Edit message" }),
      1,
      "upstream's own buttons stay hidden",
    );
  });

  it("offers neither on someone else's message", function () {
    renderMessage(message(OTHER));
    assert.exists(screen.getByRole("button", { name: "Reply" }));
    assert.isNull(screen.queryByRole("button", { name: "Edit message" }));
    assert.isNull(screen.queryByRole("button", { name: "Delete message" }));
  });

  it("offers neither in the pinned pane", function () {
    renderMessage(message(SELF), { inPinnedPane: true });
    assert.exists(screen.getByRole("button", { name: "Reply" }));
    assert.isNull(screen.queryByRole("button", { name: "Edit message" }));
    assert.isNull(screen.queryByRole("button", { name: "Delete message" }));
  });

  it("shows a deleted message as a placeholder with no actions", function () {
    renderMessage(message(SELF, { deleted: true }));
    assert.exists(screen.getByText("Message deleted"));
    assert.exists(screen.getByText("Self"), "who sent it still shows");
    assert.lengthOf(screen.queryAllByRole("button"), 0);
  });

  it("marks an edited message", function () {
    renderMessage(message(OTHER, { edited: true, editedAt: new Date() }));
    assert.exists(screen.getByText("(edited)"));
    assert.exists(screen.getByText("from historyOther"));
  });

  it("doesn't mark a message that hasn't been edited", function () {
    renderMessage(message(OTHER));
    assert.isNull(screen.queryByText("(edited)"));
  });

  it("marks the message a reply is being written to", function () {
    const shown = message(OTHER);
    const chat = renderMessage(shown);
    assert.isNull(document.querySelector("[data-jr-reply-target]"));
    act(() => chat.store.set({ replyingTo: shown._id }));
    assert.exists(document.querySelector("[data-jr-reply-target]"));
  });
});
