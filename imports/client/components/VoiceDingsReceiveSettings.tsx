import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useId } from "react";
import Button from "react-bootstrap/Button";
import FormCheck from "react-bootstrap/FormCheck";
import FormGroup from "react-bootstrap/FormGroup";
import FormText from "react-bootstrap/FormText";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import Flags from "../../Flags";
import { aliasesFor } from "../../lib/fork/dingwordMatch";
import setDingwordAliases from "../../methods/setDingwordAliases";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import { useMeteorUser } from "../hooks/useMeteorUser";
import SaveStatus, { LabelRow, useSaveStatus } from "./SaveStatus";

// The × that removes an alias or a fix: a fair target round a small mark
export const RemoveButton = styled(Button)`
  min-width: 24px;
  min-height: 24px;
  line-height: 1;
`;

// Under a switch, what only matters while it's on
export const Nested = styled.div`
  margin: 0.5rem 0 0 0.75rem;
  padding-left: 1rem;
  border-left: 3px solid var(--bs-border-color);
`;

// The receiving half of voice dingwords (docs/voice-dingwords.md), next to
// the dingwords it's about: whether your dingwords said in calls notify you,
// and what else they match there. Saves as it changes. Reading them aloud,
// which finds those, is part of setting up a device.
const VoiceDingsReceiveSettings = () => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const user = useMeteorUser();
  const { voiceDingwords, ownAliases, disabled } = useTracker(
    () => ({
      voiceDingwords: !!user.voiceDingwords,
      ownAliases: (user.dingwords ?? [])
        .map((word) => ({ word, aliases: aliasesFor(user, word) }))
        .filter((a) => a.aliases.length > 0),
      disabled:
        Flags.active("disable.voice_dingwords") ||
        Flags.active("disable.dingwords"),
    }),
    [user],
  );
  const [switchStatus, trackSwitch] = useSaveStatus();
  const [aliasesStatus, trackAliases] = useSaveStatus();

  const save = useCallback(
    (on: boolean) =>
      trackSwitch((done) =>
        setVoiceDingwordSettings.call({ voiceDingwords: on }, done),
      ),
    [trackSwitch],
  );

  const saveAliases = useCallback(
    (dingword: string, aliases: string[]) =>
      trackAliases((done) =>
        setDingwordAliases.call({ dingword, aliases }, done),
      ),
    [trackAliases],
  );

  if (disabled) {
    return null;
  }

  return (
    <FormGroup className="mb-3">
      <LabelRow>
        <FormCheck
          id={`${idPrefix}-voice-dingwords`}
          type="switch"
          checked={voiceDingwords}
          onChange={(e) => save(e.currentTarget.checked)}
          label={t("profile.voice.receive", "Dingwords said in calls")}
          aria-describedby={`${idPrefix}-voice-dingwords-help`}
        />
        <SaveStatus state={switchStatus} />
      </LabelRow>
      <FormText id={`${idPrefix}-voice-dingwords-help`}>
        {t(
          "profile.voice.receiveHelp",
          "When a teammate says one of your dingwords in a call you're not in, you get a notification with what they said. Best effort: their device does the listening.",
        )}
      </FormText>
      {voiceDingwords ? (
        <Nested>
          <LabelRow>
            <div className="form-label mb-1">
              {t("profile.voice.aliasesLabel", "Also match in calls")}
            </div>
            <SaveStatus state={aliasesStatus} />
          </LabelRow>
          {ownAliases.length > 0 ? (
            <ul className="list-unstyled mb-1">
              {ownAliases.map(({ word, aliases }) => (
                <li key={word}>
                  {aliases.map((alias) => (
                    <span key={alias} className="me-3">
                      {t("profile.voice.alias", "{{word}} as “{{alias}}”", {
                        word,
                        alias,
                        interpolation: { escapeValue: false },
                      })}
                      <RemoveButton
                        variant="link"
                        size="sm"
                        className="p-0 align-baseline"
                        aria-label={t(
                          "profile.voice.removeAlias",
                          "Remove “{{alias}}”",
                          { alias, interpolation: { escapeValue: false } },
                        )}
                        onClick={() =>
                          saveAliases(
                            word,
                            aliases.filter((a) => a !== alias),
                          )
                        }
                      >
                        ×
                      </RemoveButton>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mb-1">
              {t("profile.voice.noAliases", "Nothing else yet.")}
            </div>
          )}
          <FormText className="d-block">
            {t(
              "profile.voice.heardHelp",
              "Transcription can hear a word as something else. Read yours aloud from “Set up this device…”, under Audio, to find out and keep what they come out as.",
            )}
          </FormText>
        </Nested>
      ) : null}
    </FormGroup>
  );
};

export default VoiceDingsReceiveSettings;
