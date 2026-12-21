import React, { useCallback, useMemo } from "react";
import Button from "react-bootstrap/Button";
import Col from "react-bootstrap/Col";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import Row from "react-bootstrap/Row";
import { Trans, useTranslation } from "react-i18next";
import type { ActionMeta } from "react-select";
import { useTheme } from "styled-components";
import type { TagType } from "../../../../lib/models/Tags";
import { recentTagsToOffer } from "../../../../lib/recentTags";
import { compareTagNames, isFunctionalTag } from "../../../../lib/tagNames";
import useTagSynonyms from "../../../hooks/useTagSynonyms";
import type { TagSelectOption } from "../../PuzzleFormHelpers";

// Casting away the React.lazy because otherwise we lose access to the generic parameter
const Creatable = React.lazy(
  () => import("react-select/creatable"),
) as typeof import("react-select/creatable").default;

const sortTagNames = (names: Iterable<string>) =>
  [...new Set(names)].filter(Boolean).toSorted(compareTagNames);

// The puzzle form's tags, as two pickers (functional tags like group: and
// priority:, and content tags for everything else) and a row of recently
// used ones. Each picker replaces its own half of the list and keeps the
// other.
const PuzzleTagFields = ({
  idPrefix,
  huntTags,
  tags,
  recentTags,
  disabled,
  onChange,
}: {
  idPrefix: string;
  // All known tags for this hunt
  huntTags: TagType[];
  // The names of the tags on the puzzle as the form has them
  tags: string[];
  recentTags: string[];
  disabled: boolean;
  onChange: (tags: string[]) => void;
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const tagSynonyms = useTagSynonyms();

  const functionalTags = useMemo(
    () => tags.filter((name) => isFunctionalTag(name, tagSynonyms)),
    [tags, tagSynonyms],
  );
  const contentTags = useMemo(
    () => tags.filter((name) => !isFunctionalTag(name, tagSynonyms)),
    [tags, tagSynonyms],
  );

  const onHalfChange = useCallback(
    (
      value: readonly TagSelectOption[],
      action: ActionMeta<TagSelectOption>,
      otherHalf: string[],
    ) => {
      switch (action.action) {
        case "clear":
        case "create-option":
        case "deselect-option":
        case "pop-value":
        case "remove-value":
        case "select-option":
          onChange([...otherHalf, ...value.map((v) => v.value)]);
          break;
        default:
          break;
      }
    },
    [onChange],
  );

  const onFunctionalTagsChange = useCallback(
    (
      value: readonly TagSelectOption[],
      action: ActionMeta<TagSelectOption>,
    ) => {
      onHalfChange(value, action, contentTags);
    },
    [onHalfChange, contentTags],
  );

  const onContentTagsChange = useCallback(
    (
      value: readonly TagSelectOption[],
      action: ActionMeta<TagSelectOption>,
    ) => {
      onHalfChange(value, action, functionalTags);
    },
    [onHalfChange, functionalTags],
  );

  const offeredRecentTags = useMemo(
    () => recentTagsToOffer(recentTags, huntTags, tags, tagSynonyms),
    [recentTags, huntTags, tags, tagSynonyms],
  );

  const onRecentTagClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const name = event.currentTarget.dataset.tag;
      if (name) {
        onChange([...tags, name]);
      }
    },
    [onChange, tags],
  );

  const selectOptions: TagSelectOption[] = sortTagNames([
    ...huntTags.map((tag) => tag.name),
    ...tags,
  ]).map((name) => {
    return { value: name, label: name };
  });
  const functionalSelectOptions = selectOptions.filter((o) =>
    isFunctionalTag(o.value, tagSynonyms),
  );
  const contentSelectOptions = selectOptions.filter(
    (o) => !isFunctionalTag(o.value, tagSynonyms),
  );
  const tagsPlaceholder = t(
    "puzzle.edit.tagsPlaceholder",
    "Type to search or create",
  );

  return (
    <>
      <FormGroup
        as={Row}
        className="mb-3"
        controlId={`${idPrefix}-new-puzzle-functional-tags`}
      >
        <FormLabel column xs={3}>
          {t("puzzle.edit.functionalTags", "Functional tags")}
        </FormLabel>
        <Col xs={9}>
          <Creatable
            inputId={`${idPrefix}-new-puzzle-functional-tags`}
            theme={theme.reactSelectTheme}
            options={functionalSelectOptions}
            isMulti
            placeholder={tagsPlaceholder}
            isDisabled={disabled}
            onChange={onFunctionalTagsChange}
            value={functionalTags.map((name) => {
              return { label: name, value: name };
            })}
          />
          <FormText>
            <Trans
              i18nKey="puzzle.edit.functionalTagsHelp"
              t={t}
              defaults="Tags with a prefix, like <code>group:</code>, <code>meta-for:</code>, <code>priority:</code>, or <code>where:</code> (e.g. <code>priority:high</code>; <code>group:events</code>). A bare <code>stuck</code> counts as <code>is:stuck</code>."
              components={{ code: <code /> }}
            />
          </FormText>
        </Col>
      </FormGroup>

      <FormGroup
        as={Row}
        className="mb-3"
        controlId={`${idPrefix}-new-puzzle-content-tags`}
      >
        <FormLabel column xs={3}>
          {t("puzzle.edit.contentTags", "Content tags")}
        </FormLabel>
        <Col xs={9}>
          <Creatable
            inputId={`${idPrefix}-new-puzzle-content-tags`}
            theme={theme.reactSelectTheme}
            options={contentSelectOptions}
            isMulti
            placeholder={tagsPlaceholder}
            isDisabled={disabled}
            onChange={onContentTagsChange}
            value={contentTags.map((name) => {
              return { label: name, value: name };
            })}
          />
          <FormText>
            <Trans
              i18nKey="puzzle.edit.contentTagsHelp"
              t={t}
              defaults="Tags that describe the mechanics, content, or skills involved (e.g. <code>cryptic</code>; <code>Pokémon</code>; <code>writing stuff</code>)"
              components={{ code: <code /> }}
            />
          </FormText>
        </Col>
      </FormGroup>

      {offeredRecentTags.length > 0 && (
        <Row className="mb-3">
          <Col xs={{ span: 9, offset: 3 }}>
            <fieldset
              aria-labelledby={`${idPrefix}-recent-tags`}
              className="d-flex flex-wrap gap-1 align-items-center"
            >
              <small id={`${idPrefix}-recent-tags`} className="text-muted me-1">
                {t("puzzle.edit.recentTags", "Recent:")}
              </small>
              {offeredRecentTags.map(({ label, value }) => (
                <Button
                  key={value}
                  variant="outline-secondary"
                  size="sm"
                  className="py-0 px-1"
                  disabled={disabled}
                  data-tag={value}
                  onClick={onRecentTagClick}
                >
                  +{label}
                </Button>
              ))}
            </fieldset>
          </Col>
        </Row>
      )}
    </>
  );
};

export default PuzzleTagFields;
