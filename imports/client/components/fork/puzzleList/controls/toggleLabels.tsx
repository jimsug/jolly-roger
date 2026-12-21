import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { faClock } from "@fortawesome/free-regular-svg-icons/faClock";
import { faFolderOpen } from "@fortawesome/free-regular-svg-icons/faFolderOpen";
import { faPencilAlt } from "@fortawesome/free-solid-svg-icons/faPencilAlt";
import { faStar } from "@fortawesome/free-solid-svg-icons/faStar";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useTranslation } from "react-i18next";

const toggleIcons = {
  group: faFolderOpen,
  unlock: faClock,
} satisfies Record<string, IconDefinition>;

// The icon (and its space) in front of one of upstream's toggle labels
export const ToggleIcon = ({ of }: { of: keyof typeof toggleIcons }) => (
  <>
    <FontAwesomeIcon icon={toggleIcons[of]} />{" "}
  </>
);

// The operator-actions toggle as the fork words it: Solver mode hides the
// operator controls, Deputy mode shows them (upstream's Off and On, whose
// keys other pages share)
export const ViewModeLabel = ({ mode }: { mode: "solver" | "deputy" }) => {
  const { t } = useTranslation();
  return mode === "solver" ? (
    <>
      <FontAwesomeIcon icon={faPencilAlt} />{" "}
      {t("puzzleList.viewMode.solver", "Solver")}
    </>
  ) : (
    <>
      <FontAwesomeIcon icon={faStar} />{" "}
      {t("puzzleList.viewMode.deputy", "Deputy")}
    </>
  );
};
