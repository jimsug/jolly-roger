import Alert from "react-bootstrap/Alert";
import { useTranslation } from "react-i18next";
import type { ForkPuzzleListContents } from "../../../../lib/fork/forkPuzzleList";

// Upstream's "showing solved puzzles instead" alert, for when the locked
// filter was on too
const FilteredFallbackAlert = ({ list }: { list: ForkPuzzleListContents }) => {
  const { t } = useTranslation();
  return list.fellBackFiltered ? (
    <Alert variant="info">
      {t(
        "puzzleList.maybeMatchWarningFiltered",
        "No matches found with the current filters; showing every matching puzzle",
      )}
    </Alert>
  ) : null;
};

export default FilteredFallbackAlert;
