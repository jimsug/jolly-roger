import { useEffect, useRef } from "react";

// SplitPaneMinus's onCommitted: once a drag that moved the divider ends, the
// size it settled on. onChanged reports every step along the way, which the
// parent feeds back in as size.
export default function useCommitOnDragEnd(
  dragging: boolean,
  size: number,
  onCommitted: ((newSize: number) => void) | undefined,
) {
  // The size when the drag started, and whether it has changed since
  const drag = useRef<{ from: number; moved: boolean } | undefined>(undefined);
  useEffect(() => {
    if (dragging) {
      drag.current ??= { from: size, moved: false };
      if (size !== drag.current.from) drag.current.moved = true;
      return;
    }
    if (drag.current?.moved) onCommitted?.(size);
    drag.current = undefined;
  }, [dragging, size, onCommitted]);
}
