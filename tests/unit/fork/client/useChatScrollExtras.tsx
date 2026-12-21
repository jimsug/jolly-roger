import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { assert } from "chai";
import type React from "react";
import sinon from "sinon";
import { ThemeProvider } from "styled-components";
import useChatScrollExtras from "../../../../imports/client/components/fork/chat/useChatScrollExtras";
import useStickToBottom from "../../../../imports/client/hooks/useStickToBottom";
import { lightTheme } from "../../../../imports/client/theme";

const ROW_PX = 50;

// A stand-in for the chat history: upstream's sticking plus the fork's
// extras, over rows of a fixed height
const History = ({
  count,
  initialMessageId,
  onInitialMessageShown = () => undefined,
}: {
  count: number;
  initialMessageId?: string;
  onInitialMessageShown?: () => void;
}) => {
  const { scrollRef, contentRef, scrollToBottom } = useStickToBottom();
  const { unreadPill, registerMessageRef, pulsingMessageId } =
    useChatScrollExtras({
      scrollRef,
      scrollToBottom,
      messageCount: count,
      initialMessageId,
      onInitialMessageShown,
    });
  return (
    <div
      ref={scrollRef}
      data-testid="history"
      style={{
        height: 200,
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div ref={contentRef} style={{ marginTop: "auto" }}>
        {Array.from({ length: count }, (_, i) => `m${i}`).map((id) => (
          <div
            key={id}
            ref={(el) => registerMessageRef(id, el)}
            data-pulsing={pulsingMessageId === id}
            style={{ height: ROW_PX }}
          >
            {id}
          </div>
        ))}
      </div>
      {unreadPill}
    </div>
  );
};

// Lets the first frames go by, as they would before anyone could scroll:
// the mount's own scroll to the bottom and the ResizeObserver's first call
const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
const settle = () =>
  act(async () => {
    for (let i = 0; i < 3; i++) {
      await nextFrame();
    }
  });

const show = async (props: React.ComponentProps<typeof History>) => {
  const result = render(
    <ThemeProvider theme={lightTheme}>
      <History {...props} />
    </ThemeProvider>,
  );
  await settle();
  return result;
};

const history = () => screen.getByTestId("history");
const distanceFromBottom = () => {
  const el = history();
  return el.scrollHeight - el.scrollTop - el.clientHeight;
};
// Scrolls as the reader would, and waits for the scroll event to land
const scrollTo = async (scrollTop: number) => {
  const el = history();
  el.scrollTop = scrollTop;
  await act(async () => {
    fireEvent.scroll(el);
    await nextFrame();
  });
};

describe("useChatScrollExtras", function () {
  afterEach(function () {
    cleanup();
  });

  it("follows new messages from the bottom", async function () {
    const { rerender } = await show({ count: 20 });
    assert.isAtMost(distanceFromBottom(), 1);
    rerender(
      <ThemeProvider theme={lightTheme}>
        <History count={21} />
      </ThemeProvider>,
    );
    await waitFor(() => assert.isAtMost(distanceFromBottom(), 1));
    assert.isNull(screen.queryByRole("button"));
  });

  it("counts messages that arrive while scrolled up, and jumps back down", async function () {
    const { rerender } = await show({ count: 20 });
    await scrollTo(0);
    rerender(
      <ThemeProvider theme={lightTheme}>
        <History count={22} />
      </ThemeProvider>,
    );
    const pill = await screen.findByRole("button", { name: /2 new messages/ });
    assert.equal(history().scrollTop, 0, "the backlog stays put");

    fireEvent.click(pill);
    await waitFor(() => assert.isAtMost(distanceFromBottom(), 1));
    assert.isNull(screen.queryByRole("button"));
  });

  it("forgets the count once scrolled back down", async function () {
    const { rerender } = await show({ count: 20 });
    await scrollTo(0);
    rerender(
      <ThemeProvider theme={lightTheme}>
        <History count={21} />
      </ThemeProvider>,
    );
    await screen.findByRole("button", { name: /1 new message/ });
    await scrollTo(history().scrollHeight);
    await waitFor(() => assert.isNull(screen.queryByRole("button")));
  });

  it("pulls the history down from near the bottom", async function () {
    const { rerender } = await show({ count: 20 });
    // Up a little: upstream lets go of the bottom, the fork doesn't yet
    await scrollTo(history().scrollTop - 30);
    assert.isAbove(distanceFromBottom(), 10);
    rerender(
      <ThemeProvider theme={lightTheme}>
        <History count={21} />
      </ThemeProvider>,
    );
    await waitFor(() => assert.isAtMost(distanceFromBottom(), 1));
    assert.isNull(screen.queryByRole("button"));
  });

  it("lands on the message it was opened for", async function () {
    const shown = sinon.fake();
    await show({
      count: 40,
      initialMessageId: "m5",
      onInitialMessageShown: shown,
    });
    assert.isTrue(shown.called);
    const target = screen.getByText("m5");
    assert.equal(target.dataset.pulsing, "true");
    await waitFor(() => {
      const box = history().getBoundingClientRect();
      const row = target.getBoundingClientRect();
      assert.isAtLeast(row.top, box.top);
      assert.isAtMost(row.bottom, box.bottom);
    });
  });
});
