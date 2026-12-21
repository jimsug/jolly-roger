import { Random } from "meteor/random";
import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useMemo, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import FormText from "react-bootstrap/FormText";
import Modal from "react-bootstrap/Modal";
import Table from "react-bootstrap/Table";
import { useTranslation } from "react-i18next";
import Settings from "../../../../lib/models/Settings";
import {
  cleanTagSynonymRules,
  TAG_SYNONYMS,
  type TagSynonymRule,
  tagSynonymRuleProblems,
} from "../../../../lib/tagNames";
import configureTagSynonyms from "../../../../methods/configureTagSynonyms";
import useTagSynonyms from "../../../hooks/useTagSynonyms";
import ActionButtonRow from "../../ActionButtonRow";
import ApplyTagSynonymsModal from "../../ApplyTagSynonymsModal";
import TagSynonymRuleRow from "../../TagSynonymRuleRow";
import { type SetupUi, SubmitState } from "./setupUi";

// Rows carry a key of their own so removing one doesn't shift the others'
// inputs.
type TagSynonymRow = TagSynonymRule & { key: string };

const tagSynonymRows = (rules: readonly TagSynonymRule[]): TagSynonymRow[] =>
  rules.map((rule) => ({ ...rule, key: Random.id() }));

const TagSynonymsSection = ({ ui }: { ui: SetupUi }) => {
  const {
    Section,
    SectionHeader,
    SectionHeaderLabel,
    Subsection,
    SubsectionHeader,
  } = ui;
  const { t } = useTranslation();

  const savedRules = useTagSynonyms();
  const hasSavedTable = useTracker(
    () => !!Settings.findOne({ name: "tag.synonyms" }),
    [],
  );
  const [rows, setRows] = useState(() => tagSynonymRows(savedRules));
  const [submitState, setSubmitState] = useState(SubmitState.IDLE);
  const [submitError, setSubmitError] = useState("");
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyStarted, setApplyStarted] = useState(false);
  const dismissAlert = useCallback(() => {
    setSubmitState(SubmitState.IDLE);
  }, []);
  const dismissApplyStarted = useCallback(() => {
    setApplyStarted(false);
  }, []);

  const rules = useMemo(
    () =>
      cleanTagSynonymRules(
        rows.map(({ kind, match, to }) => ({ kind, match, to })),
      ),
    [rows],
  );
  const problems = useMemo(() => tagSynonymRuleProblems(rules), [rules]);
  // Applying uses the saved rules, so it waits until what's shown is saved.
  const unsaved =
    rules.length !== savedRules.length ||
    rules.some((rule, i) => {
      const saved = savedRules[i];
      return (
        rule.kind !== saved?.kind ||
        rule.match !== saved.match ||
        rule.to !== saved.to
      );
    });

  const onRuleChange = useCallback((index: number, rule: TagSynonymRule) => {
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...rule, key: row.key } : row)),
    );
  }, []);
  const onRuleRemove = useCallback((index: number) => {
    setRows((current) => current.filter((_row, i) => i !== index));
  }, []);
  const addRule = useCallback(() => {
    setRows((current) => [
      ...current,
      ...tagSynonymRows([{ kind: "prefix", match: "", to: "" }]),
    ]);
  }, []);

  const shouldDisableForm = submitState === SubmitState.SUBMITTING;

  const onSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();

      setSubmitState(SubmitState.SUBMITTING);
      configureTagSynonyms.call({ rules }, (err) => {
        if (err) {
          setSubmitError(err.message);
          setSubmitState(SubmitState.ERROR);
        } else {
          setSubmitState(SubmitState.SUCCESS);
        }
      });
    },
    [rules],
  );

  // Dropping the saved table can't be undone, so it asks first. The question
  // stays up until the server answers, so a refusal has somewhere to show.
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetError, setResetError] = useState<string>();
  const resetting = confirmingReset && shouldDisableForm;
  const askReset = useCallback(() => {
    setResetError(undefined);
    setConfirmingReset(true);
  }, []);
  const cancelReset = useCallback(() => {
    if (!resetting) setConfirmingReset(false);
  }, [resetting]);

  // Drops the saved table, as a blank list of default tags does, so the
  // built-in rules apply again.
  const resetToBuiltIn = useCallback(() => {
    setResetError(undefined);
    setSubmitState(SubmitState.SUBMITTING);
    configureTagSynonyms.call({ rules: [], reset: true }, (err) => {
      if (err) {
        setResetError(err.reason ?? err.message);
        setSubmitState(SubmitState.IDLE);
      } else {
        setRows(tagSynonymRows(TAG_SYNONYMS));
        setSubmitState(SubmitState.SUCCESS);
        setConfirmingReset(false);
      }
    });
  }, []);

  const openApply = useCallback(() => {
    setApplyStarted(false);
    setApplyOpen(true);
  }, []);
  const hideApply = useCallback(() => {
    setApplyOpen(false);
  }, []);
  const onApplyStarted = useCallback(() => {
    setApplyOpen(false);
    setApplyStarted(true);
  }, []);

  return (
    <Section id="tag-synonyms">
      <SectionHeader>
        <SectionHeaderLabel>
          {t("serverSetup.tagSynonyms.title", "Tag synonyms")}
        </SectionHeaderLabel>
      </SectionHeader>
      <p>
        {t(
          "serverSetup.tagSynonyms.description",
          "A synonym is another way of writing a tag. A tag added under a synonym is filed under its canonical name, so loc:atrium and where:atrium end up as one tag, and the puzzle list reads tags that already exist through the same rules.",
        )}
      </p>
      <p>
        {t(
          "serverSetup.tagSynonyms.rulesHelp",
          "A prefix rule rewrites the start of a name and a whole-tag rule the entire name; both match case exactly. Synonyms apply to every hunt on this server. A tag's aliases are different: they're the old names of one tag in one hunt, kept when it's renamed or merged.",
        )}
      </p>
      <p>
        {t(
          "serverSetup.tagSynonyms.limitsHelp",
          "Rules can't rewrite into or out of group:, meta-for: or is:, since the puzzle list and whiteboard read those as written; the built-in stuck rule is the exception. Saving an empty table turns synonyms off. “Use the built-in rules” goes back to the table Jolly Roger comes with.",
        )}
      </p>
      {submitState === SubmitState.SUCCESS ? (
        <Alert variant="success" dismissible onClose={dismissAlert}>
          {t("common.saveSuccess", "Saved changes.")}
        </Alert>
      ) : null}
      {submitState === SubmitState.ERROR ? (
        <Alert variant="danger" dismissible onClose={dismissAlert}>
          {`${t("common.saveFailed", "Saving failed")}: ${submitError}`}
        </Alert>
      ) : null}
      <form onSubmit={onSubmit}>
        <Table size="sm" className="mb-2">
          <thead>
            <tr>
              <th>{t("serverSetup.tagSynonyms.kind", "Kind")}</th>
              <th>{t("serverSetup.tagSynonyms.match", "Synonym")}</th>
              <th>{t("serverSetup.tagSynonyms.to", "Canonical name")}</th>
              <th aria-hidden />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <TagSynonymRuleRow
                key={row.key}
                index={index}
                rule={row}
                problem={problems.get(index)}
                disabled={shouldDisableForm}
                onChange={onRuleChange}
                onRemove={onRuleRemove}
              />
            ))}
          </tbody>
        </Table>
        {rows.length === 0 && (
          <FormText as="p">
            {t(
              "serverSetup.tagSynonyms.empty",
              "No rules. Saving an empty table turns synonyms off, so tags are only matched by name and alias.",
            )}
          </FormText>
        )}
        <ActionButtonRow>
          <Button
            variant="outline-secondary"
            onClick={addRule}
            disabled={shouldDisableForm}
          >
            {t("serverSetup.tagSynonyms.add", "Add rule")}
          </Button>
          <Button
            variant="outline-secondary"
            onClick={askReset}
            disabled={shouldDisableForm || !hasSavedTable}
          >
            {t("serverSetup.tagSynonyms.useBuiltIn", "Use the built-in rules")}
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={shouldDisableForm || problems.size > 0}
          >
            {t("common.save", "Save")}
          </Button>
        </ActionButtonRow>
        {!hasSavedTable && (
          <FormText as="p">
            {t(
              "serverSetup.tagSynonyms.usingBuiltIn",
              "This server is using the built-in rules.",
            )}
          </FormText>
        )}
      </form>
      <Modal
        show={confirmingReset}
        onHide={cancelReset}
        backdrop={resetting ? "static" : true}
        keyboard={!resetting}
      >
        <Modal.Header closeButton={!resetting}>
          <Modal.Title>
            {t(
              "serverSetup.tagSynonyms.resetConfirm.title",
              "Use the built-in rules?",
            )}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className={resetError ? undefined : "mb-0"}>
            {t(
              "serverSetup.tagSynonyms.resetConfirm.body",
              "This removes the saved table and its {{count}} rules, and goes back to the rules Jolly Roger comes with. It can't be undone.",
              { count: savedRules.length },
            )}
          </p>
          {resetError && (
            <Alert variant="danger" className="mb-0">
              {t(
                "serverSetup.tagSynonyms.resetConfirm.failed",
                "Couldn't remove the saved table: {{reason}}",
                {
                  reason: resetError,
                  // React escapes text, so i18next's escaping would only show
                  // entities.
                  interpolation: { escapeValue: false },
                },
              )}
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={cancelReset}
            disabled={resetting}
          >
            {t("common.cancel", "Cancel")}
          </Button>
          <Button
            variant="danger"
            onClick={resetToBuiltIn}
            disabled={resetting}
            aria-busy={resetting}
          >
            {t(
              "serverSetup.tagSynonyms.resetConfirm.confirm",
              "Remove the saved table",
            )}
          </Button>
        </Modal.Footer>
      </Modal>
      <Subsection>
        <SubsectionHeader>
          {t(
            "serverSetup.tagSynonyms.applyTitle",
            "Apply synonyms to existing tags",
          )}
        </SubsectionHeader>
        <p>
          {t(
            "serverSetup.tagSynonyms.applyHelp",
            "Tags made before a rule existed keep their names. This renames them, in every hunt, to their canonical names using the saved rules, merging a tag into one that already has its canonical name and keeping each old name as an alias. You'll see how many tags would change before anything happens.",
          )}
        </p>
        {applyStarted && (
          <Alert variant="success" dismissible onClose={dismissApplyStarted}>
            {t(
              "serverSetup.tagSynonyms.applyStarted",
              "Applying synonyms in the background. The server log records each hunt and a summary when it's done.",
            )}
          </Alert>
        )}
        {unsaved && (
          <FormText as="p">
            {t(
              "serverSetup.tagSynonyms.applyUnsaved",
              "Save your changes before applying them.",
            )}
          </FormText>
        )}
        <ActionButtonRow>
          <Button
            variant="outline-danger"
            onClick={openApply}
            disabled={unsaved}
          >
            {t(
              "serverSetup.tagSynonyms.apply",
              "Apply synonyms to existing tags…",
            )}
          </Button>
        </ActionButtonRow>
        {applyOpen && (
          <ApplyTagSynonymsModal
            onHide={hideApply}
            onStarted={onApplyStarted}
          />
        )}
      </Subsection>
    </Section>
  );
};

export default TagSynonymsSection;
