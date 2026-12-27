import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Col from "react-bootstrap/Col";
import FormCheck from "react-bootstrap/FormCheck";
import type { FormControlProps } from "react-bootstrap/FormControl";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import Row from "react-bootstrap/Row";
import { Trans, useTranslation } from "react-i18next";
import type { GdriveMimeTypesType } from "../../../../lib/GdriveMimeTypes";
import guessTitleFromUrl from "../../../../lib/guessTitleFromUrl";
import Hunts from "../../../../lib/models/Hunts";
import { recentTagName } from "../../../../lib/recentTags";
import { tagsAfterEdit } from "../../../../lib/tagNames";
import { Url } from "../../../../lib/typedModel/regexes";
import { useAddPuzzleHuntRecentTags } from "../../../hooks/persisted-state";
import useTagSynonyms from "../../../hooks/useTagSynonyms";
import LabelledRadioGroup from "../../LabelledRadioGroup";
import type {
  PuzzleModalFormSubmitPayload,
  UsePuzzleFormArgs,
  UsePuzzleFormDefaults,
  UsePuzzleFormResult,
} from "../../PuzzleFormHelpers";
import { PuzzleModalFormSubmitState } from "../../PuzzleFormHelpers";
import LockedPuzzleFields from "./LockedPuzzleFields";
import PuzzleTagFields from "./PuzzleTagFields";

// The fork's puzzle form, in place of upstream's usePuzzleForm and with the
// same shape, so the modal and the add-puzzle page both take it. On top of
// upstream's: functional and content tag pickers, the Locked fields while
// the hunt allows unlockable puzzles, a title guessed from the URL, recent
// tags by canonical name, an edit's tags saved over the live ones (see
// tagsAfterEdit), a count of -1 for an unknown number of answers, and
// prime() to fill the form in as it opens.

export interface ForkPuzzleFormSubmitPayload
  extends PuzzleModalFormSubmitPayload {
  locked?: boolean;
  lockedSummary?: string;
}

// Fields to fill in as the form opens, e.g. a group's tags (by name) when
// adding a puzzle to it, or the page the bookmarklet was clicked on
export type PuzzleModalFormPrefill = UsePuzzleFormDefaults;

export interface UseForkPuzzleFormArgs
  extends Omit<UsePuzzleFormArgs, "onSubmit"> {
  onSubmit: (
    payload: ForkPuzzleFormSubmitPayload,
    callback: (error?: Error) => void,
  ) => void;
}

export interface UseForkPuzzleFormResult extends UsePuzzleFormResult {
  // Fills in the form from a prefill. Tags from an earlier prefill belong to
  // whatever opened the form with them, so priming without tags clears them.
  prime: (prefill?: PuzzleModalFormPrefill) => void;
}

const useForkPuzzleForm = ({
  huntId,
  tags: propsTags,
  onSubmit,
  puzzle,
  defaults,
}: UseForkPuzzleFormArgs): UseForkPuzzleFormResult => {
  const tagNamesForIds = useCallback(
    (tagIds: string[]) => {
      const tagNames: Record<string, string> = {};
      propsTags.forEach((t) => {
        tagNames[t._id] = t.name;
      });
      return tagIds.map((t) => tagNames[t] ?? t);
    },
    [propsTags],
  );

  // A default URL with no default title gets a title guessed from it, as a
  // prefilled one does
  const defaultUrl = defaults?.url;
  const defaultTitleGuess = useMemo(
    () => (defaultUrl ? guessTitleFromUrl(defaultUrl) : undefined),
    [defaultUrl],
  );
  const defaultTitle =
    defaults?.title === undefined || defaults.title === ""
      ? (defaultTitleGuess ?? "")
      : defaults.title;

  const allowLocked = useTracker(
    () => Hunts.findOne(huntId)?.allowUnlockablePuzzles ?? false,
    [huntId],
  );

  const [title, setTitle] = useState(puzzle?.title ?? defaultTitle);
  const [url, setUrl] = useState(puzzle?.url ?? defaults?.url ?? "");
  const [tags, setTags] = useState(
    puzzle ? tagNamesForIds(puzzle.tags) : (defaults?.tags ?? []),
  );
  const [docType, setDocType] = useState<GdriveMimeTypesType | undefined>(
    puzzle ? undefined : "spreadsheet",
  );
  const [expectedAnswerCount, setExpectedAnswerCount] = useState(
    puzzle ? puzzle.expectedAnswerCount : 1,
  );
  const [considerCompletedWithNoAnswer, setConsiderCompletedWithNoAnswer] =
    useState<boolean | undefined>(puzzle?.completedWithNoAnswer);
  const [locked, setLocked] = useState(puzzle?.locked ?? false);
  const [lockedSummary, setLockedSummary] = useState(
    puzzle?.lockedSummary ?? "",
  );
  const [confirmingDuplicateUrl, setConfirmingDuplicateUrl] = useState(false);
  const [allowDuplicateUrls, setAllowDuplicateUrls] = useState(
    puzzle ? undefined : false,
  );
  const [submitState, setSubmitState] = useState(
    PuzzleModalFormSubmitState.IDLE,
  );
  const [errorMessage, setErrorMessage] = useState("");
  const [titleDirty, setTitleDirty] = useState(false);
  const [urlDirty, setUrlDirty] = useState(false);
  const [tagsDirty, setTagsDirty] = useState(false);
  const [expectedAnswerCountDirty, setExpectedAnswerCountDirty] =
    useState(false);
  const [
    considerCompletedWithNoAnswerDirty,
    setConsiderCompletedWithNoAnswerDirty,
  ] = useState(false);
  const [lockedDirty, setLockedDirty] = useState(false);
  const [lockedSummaryDirty, setLockedSummaryDirty] = useState(false);

  const tagSynonyms = useTagSynonyms();
  const [recentTags, addPuzzleHuntRecentTags] =
    useAddPuzzleHuntRecentTags(huntId);

  // The title last guessed from the URL, so a later URL can replace it but a
  // title someone typed is left alone. Editing a puzzle never replaces a
  // title, so this only follows guesses made in this form.
  const lastGuessedTitle = useRef(puzzle ? undefined : defaultTitleGuess);
  // Whether the tags came from a prefill, which belongs to whatever opened
  // the form with it: the next prime() without tags clears them.
  const tagsPrefilled = useRef(false);
  // The puzzle's tags as this edit first changed them, so that a save only
  // adds and removes what the edit did (see tagsAfterEdit). Unset when the
  // tags were replaced by a prefill.
  const tagsBefore = useRef<string[] | undefined>(undefined);

  const onTitleChange: NonNullable<FormControlProps["onChange"]> = useCallback(
    (event) => {
      setTitle(event.currentTarget.value);
      setTitleDirty(true);
    },
    [],
  );

  const onDocTypeChange = useCallback((newValue: string) => {
    setDocType(newValue as GdriveMimeTypesType);
  }, []);

  const onExpectedAnswerCountChange: NonNullable<FormControlProps["onChange"]> =
    useCallback((event) => {
      const string = event.currentTarget.value;
      const value = Number(string);
      setExpectedAnswerCount(value);
      setExpectedAnswerCountDirty(true);
      if (value === 0) {
        setConsiderCompletedWithNoAnswer(false);
      } else {
        setConsiderCompletedWithNoAnswer(undefined);
      }
      setConsiderCompletedWithNoAnswerDirty(true);
    }, []);

  const onAllowDuplicateUrlsChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setAllowDuplicateUrls(event.currentTarget.checked);
    },
    [],
  );

  const onConsiderSolvedWithNoAnswerChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setConsiderCompletedWithNoAnswer(event.currentTarget.checked);
      setConsiderCompletedWithNoAnswerDirty(true);
    },
    [],
  );

  const onLockedChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setLocked(event.currentTarget.checked);
      setLockedDirty(true);
    },
    [],
  );

  const onLockedSummaryChange: NonNullable<FormControlProps["onChange"]> =
    useCallback((event) => {
      setLockedSummary(event.currentTarget.value);
      setLockedSummaryDirty(true);
    }, []);

  const { t } = useTranslation();

  const currentTitle = useMemo(() => {
    if (!titleDirty && puzzle) {
      return puzzle.title;
    } else {
      return title;
    }
  }, [titleDirty, puzzle, title]);

  // Fills in a title from the URL while the title is blank or, when adding a
  // puzzle, still the one guessed from the previous URL. Editing a puzzle's
  // URL leaves a title it has alone.
  const onUrlChange: NonNullable<FormControlProps["onChange"]> = useCallback(
    (event) => {
      const newUrl = event.currentTarget.value;
      setUrl(newUrl);
      setUrlDirty(true);
      const guessed = guessTitleFromUrl(newUrl);
      if (guessed === undefined) {
        return;
      }
      if (
        currentTitle === "" ||
        (!puzzle && currentTitle === lastGuessedTitle.current)
      ) {
        setTitle(guessed);
        setTitleDirty(true);
      }
      lastGuessedTitle.current = guessed;
    },
    [currentTitle, puzzle],
  );

  const currentUrl = useMemo(() => {
    if (!urlDirty && puzzle) {
      // Always make this a string so that currentUrl is not undefined, which
      // makes React confused about whether the input is controller or not.
      // If the string is empty, we'll turn it back into undefined in onFormSubmit.
      return puzzle.url ?? "";
    } else {
      return url;
    }
  }, [urlDirty, puzzle, url]);

  // Mirror the server-side validation so a malformed URL gets a useful error
  // instead of a generic failure.
  const urlInvalid = currentUrl !== "" && !Url.test(currentUrl);

  const currentTags = useMemo(() => {
    if (!tagsDirty && puzzle) {
      return tagNamesForIds(puzzle.tags);
    } else {
      return tags;
    }
  }, [tagsDirty, puzzle, tagNamesForIds, tags]);

  const currentExpectedAnswerCount = useMemo(() => {
    if (!expectedAnswerCountDirty && puzzle) {
      return puzzle.expectedAnswerCount;
    } else {
      return expectedAnswerCount;
    }
  }, [expectedAnswerCountDirty, puzzle, expectedAnswerCount]);

  const currentConsiderCompletedWithNoAnswer = useMemo(() => {
    if (!considerCompletedWithNoAnswerDirty && puzzle) {
      return puzzle.completedWithNoAnswer ?? false;
    } else {
      return considerCompletedWithNoAnswer ?? false;
    }
  }, [
    considerCompletedWithNoAnswerDirty,
    puzzle,
    considerCompletedWithNoAnswer,
  ]);

  const currentLocked = useMemo(() => {
    if (!lockedDirty && puzzle) {
      return puzzle.locked ?? false;
    } else {
      return locked;
    }
  }, [lockedDirty, puzzle, locked]);

  const currentLockedSummary = useMemo(() => {
    if (!lockedSummaryDirty && puzzle) {
      return puzzle.lockedSummary ?? "";
    } else {
      return lockedSummary;
    }
  }, [lockedSummaryDirty, puzzle, lockedSummary]);

  const changeTags = useCallback(
    (next: string[]) => {
      if (!tagsDirty) {
        tagsBefore.current = currentTags;
      }
      setTags(next);
      setTagsDirty(true);
    },
    [tagsDirty, currentTags],
  );

  // What a save sends for the tags. An edit goes from the puzzle's tags as
  // they are now, so that a tag someone else has added or removed since the
  // form opened stays that way unless this edit changed it too.
  const tagsToSave = useCallback(() => {
    if (!puzzle) {
      return tags;
    }
    const live = tagNamesForIds(puzzle.tags);
    if (!tagsDirty) {
      return live;
    }
    return tagsAfterEdit(live, tagsBefore.current ?? live, tags);
  }, [puzzle, tags, tagsDirty, tagNamesForIds]);

  const submit = useCallback(
    (callback?: () => void) => {
      if (urlInvalid) {
        setErrorMessage(
          t(
            "puzzle.edit.invalidUrl",
            "Enter a full URL including the domain, like https://example.com/puzzle.",
          ),
        );
        setSubmitState(PuzzleModalFormSubmitState.FAILED);
        return;
      }
      setSubmitState(PuzzleModalFormSubmitState.SUBMITTING);
      const payload: ForkPuzzleFormSubmitPayload = {
        huntId,
        title: currentTitle,
        url: currentUrl !== "" ? currentUrl : undefined, // Make sure we send undefined if url is falsy
        tags: tagsToSave(),
        expectedAnswerCount: currentExpectedAnswerCount,
        completedWithNoAnswer: currentConsiderCompletedWithNoAnswer
          ? true
          : undefined,
      };
      if (docType) {
        payload.docType = docType;
      }
      if (allowDuplicateUrls) {
        payload.allowDuplicateUrls = allowDuplicateUrls;
      }
      if (allowLocked) {
        payload.locked = currentLocked;
        const trimmedSummary = currentLockedSummary.trim();
        if (currentLocked && trimmedSummary !== "") {
          payload.lockedSummary = trimmedSummary;
        }
      }
      onSubmit(payload, (error) => {
        if (error) {
          if (
            error instanceof Meteor.Error &&
            typeof error.error === "number" &&
            error.error === 409
          ) {
            setErrorMessage(
              t(
                "puzzle.edit.duplicateUrlWarning",
                `A puzzle already exists with this URL - did someone else
                    already add this puzzle? To force creation anyway, check
                  the "Allow puzzles with identical URLs" box above and try
                  again.`,
              ),
            );
            setConfirmingDuplicateUrl(true);
          } else {
            setErrorMessage(error.message);
          }
          setSubmitState(PuzzleModalFormSubmitState.FAILED);
        } else {
          setSubmitState(PuzzleModalFormSubmitState.IDLE);
          setErrorMessage("");
          setTitleDirty(false);
          setUrlDirty(false);
          setTagsDirty(false);
          setExpectedAnswerCountDirty(false);
          setConsiderCompletedWithNoAnswerDirty(false);
          setLockedDirty(false);
          setLockedSummaryDirty(false);
          setConfirmingDuplicateUrl(false);
          setAllowDuplicateUrls(false);
          // Only a new puzzle's tags count as recent: editing a puzzle is
          // usually about that puzzle, not the next one to be added
          if (!puzzle) {
            addPuzzleHuntRecentTags(
              currentTags.map((name) =>
                recentTagName(name, propsTags, tagSynonyms),
              ),
            );
          }
          callback?.();
        }
      });
    },
    [
      onSubmit,
      puzzle,
      huntId,
      currentTitle,
      currentUrl,
      urlInvalid,
      currentTags,
      tagsToSave,
      propsTags,
      tagSynonyms,
      currentExpectedAnswerCount,
      currentConsiderCompletedWithNoAnswer,
      docType,
      allowDuplicateUrls,
      allowLocked,
      currentLocked,
      currentLockedSummary,
      addPuzzleHuntRecentTags,
      t,
    ],
  );

  const reset = useCallback(() => {
    setTitle(puzzle?.title ?? defaultTitle);
    setUrl(puzzle?.url ?? defaults?.url ?? "");
    setTags(puzzle ? tagNamesForIds(puzzle.tags) : (defaults?.tags ?? []));
    setExpectedAnswerCount(puzzle ? puzzle.expectedAnswerCount : 1);
    setDocType(puzzle ? undefined : "spreadsheet");
    setConsiderCompletedWithNoAnswer(puzzle?.completedWithNoAnswer);
    setLocked(puzzle?.locked ?? false);
    setLockedSummary(puzzle?.lockedSummary ?? "");
    setTitleDirty(false);
    setUrlDirty(false);
    setTagsDirty(false);
    setExpectedAnswerCountDirty(false);
    setConsiderCompletedWithNoAnswerDirty(false);
    setLockedDirty(false);
    setLockedSummaryDirty(false);
    setConfirmingDuplicateUrl(false);
    setAllowDuplicateUrls(puzzle ? undefined : false);
    setSubmitState(PuzzleModalFormSubmitState.IDLE);
    setErrorMessage("");
    lastGuessedTitle.current = puzzle ? undefined : defaultTitleGuess;
    tagsPrefilled.current = false;
    tagsBefore.current = undefined;
  }, [
    puzzle,
    defaultTitle,
    defaultTitleGuess,
    defaults?.url,
    defaults?.tags,
    tagNamesForIds,
  ]);

  const prime = useCallback((prefill?: PuzzleModalFormPrefill) => {
    if (prefill?.title !== undefined) {
      setTitle(prefill.title);
      setTitleDirty(true);
    }
    if (prefill?.url !== undefined) {
      setUrl(prefill.url);
      setUrlDirty(true);
      const guessed = guessTitleFromUrl(prefill.url);
      if (guessed !== undefined) {
        if (!prefill.title) {
          setTitle(guessed);
          setTitleDirty(true);
        }
        lastGuessedTitle.current = guessed;
      }
    }
    // Upstream's list opens the form with no tags for its own Add button, which
    // here leaves alone whatever tags someone already typed
    if (prefill?.tags !== undefined && prefill.tags.length > 0) {
      setTags([...new Set(prefill.tags)]);
      setTagsDirty(true);
      tagsPrefilled.current = true;
      tagsBefore.current = undefined;
    } else if (tagsPrefilled.current) {
      setTags([]);
      setTagsDirty(true);
      tagsPrefilled.current = false;
      tagsBefore.current = undefined;
    }
  }, []);

  const disableForm = submitState === PuzzleModalFormSubmitState.SUBMITTING;

  const idPrefix = useId();

  const docTypeSelector =
    !puzzle && docType ? (
      <FormGroup as={Row} className="mb-3">
        <FormLabel column xs={3}>
          {t("puzzle.edit.documentType", "Document type")}
        </FormLabel>
        <Col xs={9}>
          <LabelledRadioGroup
            header=""
            options={[
              {
                value: "spreadsheet",
                label: "Spreadsheet",
              },
              {
                value: "document",
                label: "Document",
              },
            ]}
            initialValue={docType}
            help={t(
              "puzzle.edit.documentTypeHelp",
              `This can't be changed once a puzzle has been created. Unless
                you're absolutely sure, use a spreadsheet. We only expect to
                use documents for administrivia.`,
            )}
            onChange={onDocTypeChange}
          />
        </Col>
      </FormGroup>
    ) : null;

  const allowDuplicateUrlsCheckbox =
    !puzzle && allowDuplicateUrls !== undefined && confirmingDuplicateUrl ? (
      <FormCheck
        id={`${idPrefix}-allow-duplicate-urls`}
        label={t(
          "puzzle.edit.allowDuplicateUrls",
          "Allow puzzles with identical URLs",
        )}
        type="checkbox"
        disabled={disableForm}
        onChange={onAllowDuplicateUrlsChange}
        className="mt-1"
      />
    ) : null;

  const formTitle = puzzle
    ? t("puzzle.edit.editPuzzle", "Edit puzzle")
    : t("puzzle.edit.addPuzzle", "Add puzzle");

  const formFields = (
    <>
      <FormGroup
        as={Row}
        className="mb-3"
        controlId={`${idPrefix}-new-puzzle-title`}
      >
        <FormLabel column xs={3}>
          {t("puzzle.edit.title", "Title")}
        </FormLabel>
        <Col xs={9}>
          <FormControl
            type="text"
            autoFocus
            disabled={disableForm}
            onChange={onTitleChange}
            value={currentTitle}
          />
        </Col>
      </FormGroup>

      <FormGroup
        as={Row}
        className="mb-3"
        controlId={`${idPrefix}-new-puzzle-url`}
      >
        <FormLabel column xs={3}>
          {t("puzzle.edit.url", "URL")}
        </FormLabel>
        <Col xs={9}>
          <FormControl
            type="text"
            disabled={disableForm}
            onChange={onUrlChange}
            value={currentUrl}
            isInvalid={
              submitState === PuzzleModalFormSubmitState.FAILED && urlInvalid
            }
          />
          {allowDuplicateUrlsCheckbox}
        </Col>
      </FormGroup>

      <hr />

      <PuzzleTagFields
        idPrefix={idPrefix}
        huntTags={propsTags}
        tags={currentTags}
        recentTags={recentTags}
        disabled={disableForm}
        onChange={changeTags}
      />

      <hr />

      {docTypeSelector}

      <FormGroup
        as={Row}
        className="mb-3"
        controlId={`${idPrefix}-new-puzzle-expected-answer-count`}
      >
        <FormLabel column xs={3}>
          {t("puzzle.edit.answerCount", "Expected # of answers")}
        </FormLabel>
        <Col xs={9}>
          <FormControl
            type="number"
            disabled={disableForm}
            onChange={onExpectedAnswerCountChange}
            value={currentExpectedAnswerCount}
            min={-1}
            step={1}
          />
          <FormText>
            <Trans
              i18nKey="puzzle.edit.answerCountHelp"
              t={t}
              defaults="For non-puzzle items, set to <code>0</code>. If the number of answers isn't known yet, set to <code>-1</code>: the puzzle won't show as solved until the count is corrected."
              components={{ code: <code /> }}
            />
          </FormText>
        </Col>
      </FormGroup>

      {currentExpectedAnswerCount === 0 ? (
        <FormCheck
          id={`${idPrefix}-solved-with-no-answers`}
          label={t(
            "puzzle.edit.considerSolvedWithNoAnswer",
            "Consider solved with no answers",
          )}
          type="checkbox"
          checked={currentConsiderCompletedWithNoAnswer}
          disabled={disableForm}
          onChange={onConsiderSolvedWithNoAnswerChange}
          className="mt-1"
        />
      ) : undefined}

      {allowLocked && (
        <LockedPuzzleFields
          idPrefix={idPrefix}
          locked={currentLocked}
          lockedSummary={currentLockedSummary}
          disabled={disableForm}
          onLockedChange={onLockedChange}
          onLockedSummaryChange={onLockedSummaryChange}
        />
      )}

      {submitState === PuzzleModalFormSubmitState.FAILED && (
        <Alert variant="danger">{errorMessage}</Alert>
      )}
    </>
  );

  return {
    title: formTitle,
    fields: formFields,
    submit,
    reset,
    disabled: disableForm,
    prime,
  };
};

export default useForkPuzzleForm;
