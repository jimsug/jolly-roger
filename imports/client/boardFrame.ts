// The board iframe on screen, so something outside it (a "show on board" in
// the board page's chat) can ask the board to show a comment. One message,
// posted to the board's own origin; the board pans to the comment, opens it
// and pulses its pin. The iframe's address doesn't change, so the board
// doesn't reload.

let frame: { window: Window; origin: string } | undefined;

export function setBoardFrame(
  element: HTMLIFrameElement | null,
  origin: string,
) {
  const window = element?.contentWindow;
  frame = window ? { window, origin } : undefined;
}

// Whether there's a board on screen to ask
export const hasBoardFrame = () => frame !== undefined;

export function focusBoardComment(threadId: string) {
  frame?.window.postMessage({ t: "focus", comment: threadId }, frame.origin);
}
