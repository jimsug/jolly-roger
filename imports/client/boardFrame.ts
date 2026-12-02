// The board iframe on screen, so something outside it can ask the board to
// show a comment (a "show on board" in chat) or to follow someone (a face in
// chat). Messages are posted to the board's own origin; the iframe's address
// doesn't change, so the board doesn't reload. A board that has only just
// been loaded isn't listening yet, so messages wait until it says it's
// ready, and ones sent before there's a frame at all wait for the next one.

type BoardMessage =
  | { t: "focus"; comment: string }
  | { t: "follow"; user: string };

let frame: { window: Window; origin: string; ready: boolean } | undefined;
// At most one of each kind waits: only the latest ask matters
let pending: BoardMessage[] = [];

const flush = () => {
  if (!frame?.ready) return;
  const messages = pending;
  pending = [];
  messages.forEach((message) =>
    frame?.window.postMessage(message, frame.origin),
  );
};

window.addEventListener("message", (event: MessageEvent) => {
  if (!frame || event.source !== frame.window) return;
  if (event.origin !== frame.origin) return;
  if ((event.data as { t?: unknown } | null)?.t !== "ready") return;
  frame.ready = true;
  flush();
});

export function setBoardFrame(
  element: HTMLIFrameElement | null,
  origin: string,
) {
  const window = element?.contentWindow;
  // The same frame registered again keeps what it said
  const ready = !!window && frame?.window === window && frame.ready;
  frame = window ? { window, origin, ready } : undefined;
}

// Whether there's a board on screen to ask
export const hasBoardFrame = () => frame !== undefined;

const send = (message: BoardMessage) => {
  pending = [...pending.filter((m) => m.t !== message.t), message];
  flush();
};

export function focusBoardComment(threadId: string) {
  send({ t: "focus", comment: threadId });
}

export function followOnBoard(user: string) {
  send({ t: "follow", user });
}
