import styled from "styled-components";
import type { GuessType } from "../../../../lib/models/Guesses";
import { GuessConfidenceBadge, GuessDirectionBadge } from "../guessLevels";

// The guess queue's own table cell, which the page keeps private
const LevelCell = styled.div`
  overflow: hidden;
  padding: 4px;
  background-color: inherit;
`;

// A guess's direction and confidence as level badges, in place of upstream's
// labelled arrow and bar cells
const GuessLevelCells = ({ guess }: { guess: GuessType }) => (
  <>
    <LevelCell>
      <GuessDirectionBadge value={guess.direction} />
    </LevelCell>
    <LevelCell>
      {/* A legacy guess with no confidence recorded reads as low
          here (the guess history and toast read it as medium) */}
      <GuessConfidenceBadge value={guess.confidence ?? 0} />
    </LevelCell>
  </>
);

export default GuessLevelCells;
