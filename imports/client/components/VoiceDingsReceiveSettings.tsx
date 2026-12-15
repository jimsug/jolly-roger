import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useId, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import FormCheck from "react-bootstrap/FormCheck";
import FormGroup from "react-bootstrap/FormGroup";
import FormText from "react-bootstrap/FormText";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import Flags from "../../Flags";
import { aliasesFor } from "../../lib/dingwordLogic";
import setDingwordAliases from "../../methods/setDingwordAliases";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import { pickReadingWords } from "../voice/readingScript";
import useDeviceCheck from "../voice/useDeviceCheck";
import ReadingCheck from "./ReadingCheck";

// Under a switch, what only matters while it's on
export const Nested = styled.div`
  margin: 0.5rem 0 0 0.75rem;
  padding-left: 1rem;
  border-left: 3px solid var(--bs-border-color);
`;

// The receiving half of voice dingwords (docs/voice-dingwords.md), next to
// the dingwords it's about: whether your dingwords said in calls notify you,
// and what else they match there. Saves as it changes.
const VoiceDingsReceiveSettings = () => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const { voiceDingwords, ownWords, ownAliases, disabled } = useTracker(() => {
    const user = Meteor.user();
    return {
      voiceDingwords: !!user?.voiceDingwords,
      ownWords: user?.dingwords ?? [],
      ownAliases: (user?.dingwords ?? [])
        .map((word) => ({ word, aliases: user ? aliasesFor(user, word) : [] }))
        .filter((a) => a.aliases.length > 0),
      disabled:
        Flags.active("disable.voice_dingwords") ||
        Flags.active("disable.dingwords"),
    };
  }, []);
  // Reading them aloud runs on whisper
  const device = useDeviceCheck({ prescreen: false });
  const whisperReady =
    device.status.kind === "ready" && device.status.engine === "whisper";
  const [reading, setReading] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  const save = useCallback((on: boolean) => {
    setSaveError(undefined);
    setVoiceDingwordSettings.call({ voiceDingwords: on }, (err) => {
      if (err) setSaveError(err.message);
    });
  }, []);

  const saveAliases = useCallback((dingword: string, aliases: string[]) => {
    setSaveError(undefined);
    setDingwordAliases.call({ dingword, aliases }, (err) => {
      if (err) setSaveError(err.message);
    });
  }, []);

  if (disabled) {
    return null;
  }

  return (
    <FormGroup className="mb-3">
      {saveError ? <Alert variant="danger">{saveError}</Alert> : null}
      <FormCheck
        id={`${idPrefix}-voice-dingwords`}
        type="switch"
        checked={voiceDingwords}
        onChange={(e) => save(e.currentTarget.checked)}
        label={t("profile.voice.receive", "Dingwords said in calls")}
      />
      <FormText>
        {t(
          "profile.voice.receiveHelp",
          "When a teammate says one of your dingwords in a call you're not in, you get a notification with what they said. Best effort: their device does the listening.",
        )}
      </FormText>
      {voiceDingwords ? (
        <Nested>
          <div className="form-label mb-1">
            {t("profile.voice.aliasesLabel", "Also match in calls")}
          </div>
          {ownAliases.length > 0 ? (
            <ul className="list-unstyled mb-1">
              {ownAliases.map(({ word, aliases }) => (
                <li key={word}>
                  {aliases.map((alias) => (
                    <span key={alias} className="me-3">
                      {t("profile.voice.alias", "{{word}} as “{{alias}}”", {
                        word,
                        alias,
                      })}
                      <Button
                        variant="link"
                        size="sm"
                        className="py-0 px-1 align-baseline"
                        aria-label={t(
                          "profile.voice.removeAlias",
                          "Remove “{{alias}}”",
                          { alias },
                        )}
                        onClick={() =>
                          saveAliases(
                            word,
                            aliases.filter((a) => a !== alias),
                          )
                        }
                      >
                        ×
                      </Button>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          ) : null}
          <FormText className="d-block mb-2">
            {t(
              "profile.voice.heardHelp",
              "Transcription can hear a word as something else. Read yours aloud to find out, and keep what they come out as.",
            )}
          </FormText>
          <Button
            variant="outline-secondary"
            size="sm"
            disabled={!whisperReady || ownWords.length === 0}
            onClick={() => setReading(true)}
          >
            {t("profile.voice.readOwn", "Read my dingwords aloud…")}
          </Button>
          {!whisperReady ? (
            <FormText className="d-block">
              {t(
                "profile.voice.readOwnNeedsSetUp",
                "Set up this device under Audio first.",
              )}
            </FormText>
          ) : null}
        </Nested>
      ) : null}
      <ReadingCheck
        show={reading}
        onHide={() => setReading(false)}
        mode="own"
        words={pickReadingWords(ownWords)}
        promptWords={ownWords}
      />
    </FormGroup>
  );
};

export default VoiceDingsReceiveSettings;
