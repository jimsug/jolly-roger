import type React from "react";
import { useId } from "react";
import Col from "react-bootstrap/Col";
import FormCheck from "react-bootstrap/FormCheck";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import Row from "react-bootstrap/Row";
import { useTranslation } from "react-i18next";
import type { SavedDiscordObjectType } from "../../../../lib/models/Hunts";
import type { ForkHuntFieldsState } from "./useForkHuntFields";

// HuntEditPage's DiscordChannelSelector, passed in (import/no-cycle)
type ChannelSelector = React.ComponentType<{
  guildId: string;
  disable: boolean;
  value: SavedDiscordObjectType | undefined;
  onChange: (next: SavedDiscordObjectType | undefined) => void;
}>;

// The fork's hunt fields, each group shown after the upstream field named by
// `at`. The Discord one also needs the page's channel selector and guild.
const ForkHuntFields = ({
  fork,
  at,
  disabled,
  channelSelector: DiscordChannelSelector,
  guildId,
}: {
  fork: ForkHuntFieldsState;
  at:
    | "name"
    | "signupMessage"
    | "guessQueue"
    | "homepage"
    | "template"
    | "discord";
  disabled: boolean;
  channelSelector?: ChannelSelector;
  guildId?: string;
}) => {
  const {
    isNew,
    initialTags,
    defaultInitialTags,
    onInitialTagsChanged,
    moreInfo,
    onMoreInfoChanged,
    allowUnlockablePuzzles,
    onAllowUnlockablePuzzlesChanged,
    allowVoiceDingwords,
    onAllowVoiceDingwordsChanged,
    isArchived,
    onIsArchivedChanged,
    archivedHuntUrl,
    onArchivedHuntUrlChanged,
    customLinkName,
    onCustomLinkNameChanged,
    customLinkUrl,
    onCustomLinkUrlChanged,
    customLinkEmbed,
    onCustomLinkEmbedChanged,
    puzzleCreationDiscordChannel,
    onPuzzleCreationDiscordChannelChanged,
  } = fork.fields;
  const disableForm = disabled;
  const idPrefix = useId();
  const { t } = useTranslation();

  switch (at) {
    case "name":
      return isNew ? (
        <FormGroup
          as={Row}
          className="mb-3"
          controlId={`${idPrefix}-hunt-form-initial-tags`}
        >
          <FormLabel column xs={3}>
            {t("huntEdit.initialTags.field", "Initial tags")}
          </FormLabel>
          <Col xs={9}>
            <FormControl
              type="text"
              value={initialTags ?? defaultInitialTags}
              onChange={onInitialTagsChanged}
              disabled={disableForm}
            />
            <FormText>
              {t(
                "huntEdit.initialTags.help",
                `These (comma-separated) tags will be created along with
                the hunt. Leave this blank to start without any tags.`,
              )}
            </FormText>
          </Col>
        </FormGroup>
      ) : null;
    case "signupMessage":
      return (
        <FormGroup
          as={Row}
          className="mb-3"
          controlId={`${idPrefix}-hunt-form-more-info`}
        >
          <FormLabel column xs={3}>
            {t("huntEdit.moreInfo.field", "More information")}
          </FormLabel>
          <Col xs={9}>
            <FormControl
              as="textarea"
              value={moreInfo}
              onChange={onMoreInfoChanged}
              disabled={disableForm}
            />
            <FormText>
              {t(
                "huntEdit.moreInfo.help",
                `This message (rendered as markdown) will be shown to members
                on the hunt's More page. It's a good place for links to
                resources and other static information. Anyone signed in to
                Jolly Roger can read it, so don't put anything private here.`,
              )}
            </FormText>
          </Col>
        </FormGroup>
      );
    case "guessQueue":
      return (
        <>
          <FormGroup
            as={Row}
            className="mb-3"
            controlId={`${idPrefix}-hunt-form-allow-unlockable-puzzles`}
          >
            <FormLabel column xs={3}>
              {t(
                "huntEdit.allowUnlockablePuzzles.field",
                "Allow unlockable puzzles",
              )}
            </FormLabel>
            <Col xs={9}>
              <FormCheck
                id={`${idPrefix}-hunt-form-allow-unlockable-puzzles`}
                checked={allowUnlockablePuzzles}
                onChange={onAllowUnlockablePuzzlesChanged}
                disabled={disableForm}
              />
              <FormText>
                {t(
                  "huntEdit.allowUnlockablePuzzles.help",
                  `If enabled, puzzles can be added in a locked state and
                members can vote on which to unlock. If disabled, all puzzles
                are created unlocked.`,
                )}
              </FormText>
            </Col>
          </FormGroup>

          <FormGroup
            as={Row}
            className="mb-3"
            controlId={`${idPrefix}-hunt-form-allow-voice-dingwords`}
          >
            <FormLabel column xs={3}>
              {t(
                "huntEdit.allowVoiceDingwords.field",
                "Allow voice dingwords in calls",
              )}
            </FormLabel>
            <Col xs={9}>
              <FormCheck
                id={`${idPrefix}-hunt-form-allow-voice-dingwords`}
                checked={allowVoiceDingwords}
                onChange={onAllowVoiceDingwordsChanged}
                disabled={disableForm}
              />
              <FormText>
                {t(
                  "huntEdit.allowVoiceDingwords.help",
                  `If enabled, members can choose to have their own speech in
                puzzle calls transcribed on their device, so teammates who
                opt in hear about their dingwords being said. Nobody is
                transcribed without turning it on for themselves, and only
                their own speech is ever transcribed.`,
                )}
              </FormText>
            </Col>
          </FormGroup>
        </>
      );
    case "homepage":
      return (
        <>
          <FormGroup
            as={Row}
            className="mb-3"
            controlId={`${idPrefix}-hunt-form-is-archived`}
          >
            <FormLabel column xs={3}>
              {t("huntEdit.archived.field", "Archived")}
            </FormLabel>
            <Col xs={9}>
              <FormCheck
                id={`${idPrefix}-hunt-form-is-archived`}
                checked={isArchived}
                onChange={onIsArchivedChanged}
                disabled={disableForm}
              />
              <FormText>
                {t(
                  "huntEdit.archived.help",
                  `If archived, this hunt is listed below active hunts on the
                hunt list. It otherwise works as normal.`,
                )}
              </FormText>
            </Col>
          </FormGroup>

          <FormGroup
            as={Row}
            className="mb-3"
            controlId={`${idPrefix}-hunt-form-archived-hunt-url`}
          >
            <FormLabel column xs={3}>
              {t("huntEdit.archivedUrl.field", "Archive URL")}
            </FormLabel>
            <Col xs={9}>
              <FormControl
                type="text"
                value={archivedHuntUrl}
                onChange={onArchivedHuntUrlChanged}
                disabled={disableForm}
              />
              <FormText>
                {t(
                  "huntEdit.archivedUrl.help",
                  `If provided, this replaces the homepage URL as the hunt link
                in the navigation bar, e.g. once the hunt site has moved to an
                archive.`,
                )}
              </FormText>
            </Col>
          </FormGroup>
        </>
      );
    case "template":
      return (
        <>
          <h4>{t("huntEdit.customLink.heading", "Custom navigation link")}</h4>

          <FormGroup
            as={Row}
            className="mb-3"
            controlId={`${idPrefix}-hunt-form-custom-link-name`}
          >
            <FormLabel column xs={3}>
              {t("huntEdit.customLink.name.field", "Link name")}
            </FormLabel>
            <Col xs={9}>
              <FormControl
                type="text"
                value={customLinkName}
                onChange={onCustomLinkNameChanged}
                disabled={disableForm}
              />
              <FormText>
                {t(
                  "huntEdit.customLink.name.help",
                  `If a name and URL are both provided, an extra link with this
                name is shown in the hunt navigation bar.`,
                )}
              </FormText>
            </Col>
          </FormGroup>

          <FormGroup
            as={Row}
            className="mb-3"
            controlId={`${idPrefix}-hunt-form-custom-link-url`}
          >
            <FormLabel column xs={3}>
              {t("huntEdit.customLink.url.field", "Link URL")}
            </FormLabel>
            <Col xs={9}>
              <FormControl
                type="text"
                value={customLinkUrl}
                onChange={onCustomLinkUrlChanged}
                disabled={disableForm}
              />
            </Col>
          </FormGroup>

          <FormGroup
            as={Row}
            className="mb-3"
            controlId={`${idPrefix}-hunt-form-custom-link-embed`}
          >
            <FormLabel column xs={3}>
              {t("huntEdit.customLink.embed.field", "Embed link")}
            </FormLabel>
            <Col xs={9}>
              <FormCheck
                id={`${idPrefix}-hunt-form-custom-link-embed`}
                type="switch"
                checked={customLinkEmbed}
                onChange={onCustomLinkEmbedChanged}
                disabled={disableForm}
                label={
                  customLinkEmbed
                    ? t("huntEdit.customLink.embed.enabled", "Embedded")
                    : t(
                        "huntEdit.customLink.embed.disabled",
                        "Opens in new tab",
                      )
                }
              />
              <FormText>
                {t(
                  "huntEdit.customLink.embed.help",
                  `If enabled, the linked page is embedded inside Jolly Roger.
                Otherwise it opens in a new tab.`,
                )}
              </FormText>
            </Col>
          </FormGroup>
        </>
      );
    case "discord":
      if (!DiscordChannelSelector || !guildId) return null;
      return (
        <FormGroup
          as={Row}
          className="mb-3"
          controlId={`${idPrefix}-hunt-form-puzzle-creation-discord-channel`}
        >
          <FormLabel column xs={3}>
            {t(
              "huntEdit.puzzleCreationChannel.field",
              "Puzzle creation Discord channel",
            )}
          </FormLabel>
          <Col xs={9}>
            <DiscordChannelSelector
              guildId={guildId}
              disable={disableForm}
              value={puzzleCreationDiscordChannel}
              onChange={onPuzzleCreationDiscordChannelChanged}
            />
            <FormText>
              {t(
                "huntEdit.puzzleCreationChannel.help",
                `If this field is specified, when a puzzle in this hunt is
                added, a message will be sent to the specified channel
                instead of the puzzle notifications channel.`,
              )}
            </FormText>
          </Col>
        </FormGroup>
      );
    default:
      return null;
  }
};

export default ForkHuntFields;
