import type { ComponentPropsWithRef, FC } from "react";
import Button from "react-bootstrap/Button";
import styled, { css } from "styled-components";
import ShowOnBoardLink from "../../board/ShowOnBoardLink";
import { mediaBreakpointDown } from "../../styling/responsive";

// The fork's parts of a puzzle list row. They carry their own copies of the
// row's column and button rules rather than deriving from Puzzle.tsx's
// private ones.

export const PuzzleColumn = styled.div`
  padding: 0 2px;
  display: inline-block;
  flex: none;
  overflow: hidden;
`;

export const StyledButton: FC<ComponentPropsWithRef<typeof Button>> = styled(
  Button,
)`
  /* Precedence boost needed to override bootstrap default button padding */
  && {
    /* Resize button to fit in one line-height */
    display: block;
    height: 24px;
    width: 24px;
    padding: 0;
  }
`;

// Shown while the row is hovered or has focus, and always on touch screens,
// which can't hover.
export const RowBoardLink = styled(ShowOnBoardLink)`
  margin-left: 0.5rem;
  opacity: 0;

  &:focus-visible {
    opacity: 1;
  }

  @media (hover: none) {
    opacity: 1;
  }
`;

// Laid into the row's own styles: stripes while the puzzle is locked (see
// useForkPuzzleRow's divProps), a highlight on hover, and the board link
// shown on hover or focus.
export const forkPuzzleRowCss = css`
  transition: filter 0.1s ease-in-out;

  &[data-locked] {
    background-image: repeating-linear-gradient(
      -45deg,
      transparent,
      transparent 8px,
      ${({ theme }) => theme.colors.lockedPuzzleStripe} 8px,
      ${({ theme }) => theme.colors.lockedPuzzleStripe} 16px
    );
  }

  &:hover {
    filter: ${({ theme }) =>
      theme.basicMode === "dark" ? "brightness(1.2)" : "brightness(0.95)"};
  }

  &:hover ${RowBoardLink}, &:focus-within ${RowBoardLink} {
    opacity: 1;
  }
`;

// A column that takes the whole row in narrow views
export const wholeRowWhenNarrow = mediaBreakpointDown(
  "xs",
  css`
    flex: 0 0 100%;
  `,
);
