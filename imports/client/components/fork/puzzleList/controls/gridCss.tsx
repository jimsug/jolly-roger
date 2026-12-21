import { css } from "styled-components";

// Upstream's controls grid has a column each for its two toggles and the
// operator actions, then the add button. The fork's toggles (see
// PuzzleListToggles) add a column each. Both of upstream's styled parts take
// $canUpdate.
type ForkGridProps = { $forkToggles?: number; $canUpdate?: boolean };

export const forkViewControlsCss = css<ForkGridProps>`
  ${({ $forkToggles }) =>
    $forkToggles
      ? css`
          grid-template-columns: ${"auto ".repeat(3 + $forkToggles)}1fr;
        `
      : ""}
`;

// Without the operator actions, the search box starts after the toggles
export const forkSearchColumnCss = css<ForkGridProps>`
  ${({ $forkToggles, $canUpdate }) =>
    $forkToggles && !$canUpdate
      ? css`
          grid-column: ${3 + $forkToggles} / -1;
        `
      : ""}
`;
