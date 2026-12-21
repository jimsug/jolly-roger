import type React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import styled, { css } from "styled-components";

// Holds the tag list either inline on the action row (one line, clipped
// while the layout is being measured) or on a row of its own (wrapping).
const PuzzleMetadataTags = styled.div<{ $inline: boolean }>`
  display: flex;
  align-items: center;
  ${({ $inline }) =>
    $inline
      ? css`
          flex: 0 1 auto;
          flex-wrap: nowrap;
          min-width: 0;
          overflow: hidden;
        `
      : css`
          width: 100%;
          flex-wrap: wrap;
        `}
`;

// The tags sit on the metadata's action row while they fit beside everything
// else on one line; otherwise they get a row of their own. Measured from the
// elements' own widths (tags are laid out at their natural width in both
// places), so moving them doesn't change the answer.
export default function useInlineTagLayout(tags: unknown) {
  const rowRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const [onOwnRow, setOnOwnRow] = useState(false);
  const measure = useCallback(() => {
    const row = rowRef.current;
    const tagsEl = tagsRef.current;
    if (!row || !tagsEl) {
      return;
    }
    const outerWidth = (el: Element) => {
      const style = window.getComputedStyle(el);
      return (
        el.getBoundingClientRect().width +
        Number.parseFloat(style.marginLeft) +
        Number.parseFloat(style.marginRight)
      );
    };
    // The tag list renders with display: contents, so the tags themselves
    // are the holder's grandchildren
    const tagsWidth = [...tagsEl.querySelectorAll(":scope > * > *")].reduce(
      (sum, el) => sum + outerWidth(el),
      0,
    );
    const othersWidth = [...row.children]
      .filter((el) => el !== tagsEl)
      .reduce((sum, el) => sum + outerWidth(el), 0);
    setOnOwnRow(tagsWidth + othersWidth > row.clientWidth);
  }, []);
  useLayoutEffect(() => {
    measure();
  }, [measure, tags]);
  useEffect(() => {
    const row = rowRef.current;
    if (!row) {
      return undefined;
    }
    // The row doesn't wrap and the inline tag holder clips, so a sibling
    // growing (the buttons operator mode adds, the document link once the
    // sheet exists) leaves the row the same size: watch the children too,
    // again once the tags have moved rows and the children have changed.
    const observer = new ResizeObserver(() => measure());
    observer.observe(row);
    [...row.children].forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [measure, onOwnRow]);

  const holder = (tagList: React.ReactNode) => (
    <PuzzleMetadataTags ref={tagsRef} $inline={!onOwnRow}>
      {tagList}
    </PuzzleMetadataTags>
  );
  return { rowRef, onOwnRow, holder };
}
