import type React from "react";
import { useTranslation } from "react-i18next";

// The hunt list's archived hunts (of those you're a member of), folded away
// below your active ones.
const ArchivedHuntList = ({ hunts }: { hunts: React.JSX.Element[] }) => {
  const { t } = useTranslation();
  if (hunts.length === 0) {
    return null;
  }
  return (
    <details>
      <summary>{t("huntList.archivedHunts", "Archived hunts")}:</summary>
      <p>
        {t(
          "huntList.archivedHelp",
          "These hunts have been archived, but you can still use them as normal.",
        )}
      </p>
      <ul>{hunts}</ul>
    </details>
  );
};

export default ArchivedHuntList;
