import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useMemo } from "react";
import { css } from "styled-components";
import { type TagKind, tagKind } from "../../../../lib/tagNames";
import usePuzzleSortExtras from "../../../hooks/fork/usePuzzleSortExtras";
import { LOCATION_TAG_COLOR, NEEDS_TAG_COLOR } from "../../tagColors";
import { tagKindIcon } from "../../tagKindIcons";

// Tag's chip colours that the fork changes or adds, keyed on the kind the
// chip carries in data-tag-kind. Class and attribute outrank the class
// alone, so these win over TagDiv's own.
export const forkTagCss = css`
  &[data-tag-kind="metaFor"] {
    background-color: #ff0;
  }

  &[data-tag-kind="needs"] {
    background-color: ${NEEDS_TAG_COLOR};
  }

  &[data-tag-kind="location"] {
    background-color: ${LOCATION_TAG_COLOR};
  }
`;

type TagDivKindProps = Partial<{
  $isAdministrivia: boolean;
  $isMeta: boolean;
  $isGroup: boolean;
  $isMetaFor: boolean;
  $isNeeds: boolean;
  $isPriority: boolean;
  "data-tag-kind": TagKind;
}>;

// How the fork shows a tag: its kind read through the synonym table (so
// loc:atrium is a location), with group, meta-for and location prefixes
// drawn as an icon, and related puzzles sorted as the puzzle list sorts them.
const useForkTag = (name: string) => {
  const sortArgs = usePuzzleSortExtras();
  const kind = tagKind(name, sortArgs.synonyms);

  // Spread onto TagDiv after upstream's own kind flags, which it replaces
  const tagDivProps: TagDivKindProps = useMemo(
    () => ({
      $isAdministrivia: kind === "administrivia",
      $isMeta: kind === "meta" || kind === "metameta",
      $isGroup: kind === "group",
      $isMetaFor: kind === "metaFor",
      $isNeeds: kind === "needs",
      $isPriority: kind === "priority",
      "data-tag-kind": kind,
    }),
    [kind],
  );

  // Group, meta-for and location prefixes are drawn as an icon instead of the
  // prefix text (see the legend on the puzzle list).
  const prefixIcon = tagKindIcon(kind);
  // What the name's loop pushes for each colon-separated part
  const namePart = useCallback(
    (
      part: string,
      i: number,
      withColon: boolean,
    ): (string | React.JSX.Element)[] => {
      if (prefixIcon && i === 0) {
        // Screen readers skip the icon, so the prefix text stays for them (and
        // for copying), just not on screen
        return [
          <FontAwesomeIcon
            icon={prefixIcon}
            className="me-1"
            key="prefix-icon"
          />,
          <span className="visually-hidden" key="prefix">{`${part}:`}</span>,
        ];
      }
      return [`${part}${withColon ? ":" : ""}`];
    },
    [prefixIcon],
  );

  return { sortArgs, tagDivProps, namePart };
};

export default useForkTag;
