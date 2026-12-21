import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useId, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import type { FormControlProps } from "react-bootstrap/FormControl";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import { useTranslation } from "react-i18next";
import { DEFAULT_HUNT_TAGS } from "../../../../lib/defaultHuntTags";
import Settings from "../../../../lib/models/Settings";
import configureDefaultHuntTags from "../../../../methods/configureDefaultHuntTags";
import ActionButtonRow from "../../ActionButtonRow";
import { type SetupUi, SubmitState } from "./setupUi";

const HuntDefaultsSection = ({ ui }: { ui: SetupUi }) => {
  const { Section, SectionHeader, SectionHeaderLabel } = ui;
  const { t } = useTranslation();

  const initialDefaultTags = useTracker(() => {
    const setting = Settings.findOne({ name: "server.settings" });
    return setting?.value.defaultHuntTags ?? "";
  }, []);
  const [defaultTags, setDefaultTags] = useState(initialDefaultTags);
  const [submitState, setSubmitState] = useState(SubmitState.IDLE);
  const [submitError, setSubmitError] = useState("");
  const dismissAlert = useCallback(() => {
    setSubmitState(SubmitState.IDLE);
  }, []);

  const onDefaultTagsChange: NonNullable<FormControlProps["onChange"]> =
    useCallback((e) => {
      setDefaultTags(e.currentTarget.value);
    }, []);

  const shouldDisableForm = submitState === SubmitState.SUBMITTING;

  const onSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();

      setSubmitState(SubmitState.SUBMITTING);
      configureDefaultHuntTags.call(
        { defaultHuntTags: defaultTags !== "" ? defaultTags : undefined },
        (err) => {
          if (err) {
            setSubmitError(err.message);
            setSubmitState(SubmitState.ERROR);
          } else {
            setSubmitState(SubmitState.SUCCESS);
          }
        },
      );
    },
    [defaultTags],
  );

  const idPrefix = useId();

  return (
    <Section id="hunt-defaults">
      <SectionHeader>
        <SectionHeaderLabel>
          {t("serverSetup.huntDefaults.title", "Hunt defaults")}
        </SectionHeaderLabel>
      </SectionHeader>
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
        <FormGroup className="mb-3" controlId={`${idPrefix}-default-tags`}>
          <FormLabel>
            {t("serverSetup.huntDefaults.tags", "Default tags for new hunts")}
          </FormLabel>
          <FormControl
            type="text"
            placeholder={DEFAULT_HUNT_TAGS.join(", ")}
            value={defaultTags}
            disabled={shouldDisableForm}
            onChange={onDefaultTagsChange}
          />
          <FormText>
            {t(
              "serverSetup.huntDefaults.tagsHelp",
              "Comma-separated. These pre-fill the initial tags when creating a hunt. Leave blank to use the built-in list.",
            )}
          </FormText>
        </FormGroup>
        <ActionButtonRow>
          <Button variant="primary" type="submit" disabled={shouldDisableForm}>
            {t("common.save", "Save")}
          </Button>
        </ActionButtonRow>
      </form>
    </Section>
  );
};

export default HuntDefaultsSection;
