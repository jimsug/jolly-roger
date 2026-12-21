import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Trans, useTranslation } from "react-i18next";
import { TAG_KIND_ICONS } from "../../tagKindIcons";

// What the icons on tag chips mean, in the toolbar above the list
const PuzzleListLegend = () => {
  const { t } = useTranslation();
  return (
    <div>
      <Trans
        i18nKey="puzzleList.legend"
        defaults="<group /> = group; <metaFor /> = meta for; <where /> = where"
        t={t}
        components={{
          group: <FontAwesomeIcon icon={TAG_KIND_ICONS.group} />,
          metaFor: <FontAwesomeIcon icon={TAG_KIND_ICONS.metaFor} />,
          where: <FontAwesomeIcon icon={TAG_KIND_ICONS.location} />,
        }}
      />
    </div>
  );
};

export default PuzzleListLegend;
