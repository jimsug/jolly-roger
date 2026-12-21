import type React from "react";
import { useCallback, useId, useMemo, useState } from "react";
import FormCheck from "react-bootstrap/FormCheck";
import FormGroup from "react-bootstrap/FormGroup";
import FormText from "react-bootstrap/FormText";
import { useTranslation } from "react-i18next";
import type { TagType } from "../../../../lib/models/Tags";
import { normalizeTagName, tagNameMatcher } from "../../../../lib/tagNames";

// The fork's additions to the tag manager's rename form: renaming onto a name
// another tag already has (or has as an alias) merges into that tag, the old
// name can be kept as an alias, and Rename waits for a tag and a new name.
const useRenameTagExtras = ({
  allTags,
  tagToRename,
  newTagName,
}: {
  allTags: TagType[];
  tagToRename: TagType | undefined;
  newTagName: string;
}) => {
  const [keepOldNameAsAlias, setKeepOldNameAsAlias] = useState(false);

  // The tag a rename would merge into, found the way the server finds it:
  // another tag whose name or alias matches the new name
  const mergeTarget = useMemo(() => {
    const name = normalizeTagName(newTagName);
    if (!tagToRename || !name) {
      return undefined;
    }
    const matcher = tagNameMatcher(name);
    return allTags.find(
      (tag) =>
        tag._id !== tagToRename._id &&
        (matcher.test(tag.name) ||
          (tag.aliases ?? []).some((alias) => matcher.test(alias))),
    );
  }, [allTags, tagToRename, newTagName]);

  const onKeepOldNameAsAliasChanged = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setKeepOldNameAsAlias(e.currentTarget.checked);
    },
    [],
  );

  const reset = useCallback(() => {
    setKeepOldNameAsAlias(false);
  }, []);

  const extraArgs = useMemo(
    () => ({ keepOldNameAsAlias }),
    [keepOldNameAsAlias],
  );

  // Nothing to rename until there's a tag and a new name for it
  const cantRename = !tagToRename || !newTagName.trim();

  const idPrefix = useId();

  const { t } = useTranslation();

  const submitLabel = mergeTarget
    ? t("tags.renameTagSection.mergeButton", "Merge into {{tag}}", {
        tag: mergeTarget.name,
        // Text node, so escaping only shows entities; goes once i18n stops escaping
        interpolation: { escapeValue: false },
      })
    : t("tags.renameTagSection.renameButton", "Rename");
  const mergeWarningId = `${idPrefix}-rename-merge-warning`;
  const mergeWarning =
    tagToRename && mergeTarget
      ? t(
          "tags.renameTagSection.mergeWarning",
          "Merging removes “{{tag}}” and tags its puzzles “{{target}}” instead. This can't be undone.",
          {
            tag: tagToRename.name,
            target: mergeTarget.name,
            // Text node, so escaping only shows entities; goes once i18n stops escaping
            interpolation: { escapeValue: false },
          },
        )
      : undefined;

  // Spread after the submit button's own props, so `disabled` here only ever
  // adds to upstream's
  const buttonProps = {
    ...(cantRename ? { disabled: true } : {}),
    "aria-describedby": mergeWarning ? mergeWarningId : undefined,
  };

  // Goes after the form's row of fields
  const below = (
    <>
      {mergeWarning && (
        <FormText as="p" id={mergeWarningId}>
          {mergeWarning}
        </FormText>
      )}
      <FormGroup className="mb-3" controlId={`${idPrefix}-rename-alias`}>
        <FormCheck
          type="checkbox"
          label={t(
            "tags.renameTagSection.aliasLabel",
            "Keep the old name as an alias of the new one",
          )}
          checked={keepOldNameAsAlias}
          onChange={onKeepOldNameAsAliasChanged}
        />
        <FormText>
          {t(
            "tags.renameTagSection.mergeHelp",
            "If a tag with the new name already exists, the two are merged into it. Aliases resolve to the tag whenever someone adds a tag by that name.",
          )}
        </FormText>
      </FormGroup>
    </>
  );

  return { extraArgs, reset, submitLabel, buttonProps, below };
};

export default useRenameTagExtras;
