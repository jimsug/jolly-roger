import { useMemo } from "react";
import type { TagType } from "../../../../lib/models/Tags";
import {
  compareTagNames,
  type TagKind,
  tagKind,
} from "../../../../lib/tagNames";
import useTagSynonyms from "../../../hooks/useTagSynonyms";

// Where each kind of tag goes among a puzzle's tags, lowest first; anything
// not listed comes last. Kinds in the same place sort A to Z.
const KIND_ORDER: Partial<Record<TagKind, number>> = {
  metameta: -6,
  meta: -5,
  metaFor: -4,
  group: -3,
  needs: -2,
  priority: -1,
  location: -1,
};

// TagList's order with the fork's kinds: read through the synonym table,
// location tags beside priority ones, and names compared ignoring case.
// Applied over upstream's sort.
export default function useForkTagOrder(tags: TagType[]): TagType[] {
  const synonyms = useTagSynonyms();
  return useMemo(
    () =>
      tags.toSorted((a, b) => {
        const ia = KIND_ORDER[tagKind(a.name, synonyms)] ?? 0;
        const ib = KIND_ORDER[tagKind(b.name, synonyms)] ?? 0;
        return ia !== ib ? ia - ib : compareTagNames(a.name, b.name);
      }),
    [tags, synonyms],
  );
}
