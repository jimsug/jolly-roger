import type { Meteor } from "meteor/meteor";
import type React from "react";
import { useCallback, useId, useState } from "react";
import FormCheck from "react-bootstrap/FormCheck";
import FormGroup from "react-bootstrap/FormGroup";
import FormText from "react-bootstrap/FormText";
import { Trans, useTranslation } from "react-i18next";
import setProfilePreferences from "../../../../methods/setProfilePreferences";
import LabelledRadioGroup from "../../LabelledRadioGroup";
import SaveStatus, { LabelRow, useSaveStatus } from "../../SaveStatus";
import VoiceDingsReceiveSettings from "../../VoiceDingsReceiveSettings";

// The fork's profile preferences. Each saves as it changes, with its own
// status. Together they go after the dingwords field; on their own they fit
// a sectioned page (matching mode, voice dings and board comments with
// notifications, offsite with the profile).

export const DingwordMatchingMode = ({ user }: { user: Meteor.User }) => {
  const { t } = useTranslation();
  const [dingwordsOpenMatch, setDingwordsOpenMatch] = useState(
    user.dingwordsOpenMatch ?? false,
  );
  const [dingwordsModeStatus, trackDingwordsMode] = useSaveStatus();

  const handleDingwordsModeChange = useCallback(
    (mode: string) => {
      setDingwordsOpenMatch(mode === "prefix");
      trackDingwordsMode((done) =>
        setProfilePreferences.call(
          { dingwordsOpenMatch: mode === "prefix" },
          done,
        ),
      );
    },
    [trackDingwordsMode],
  );

  return (
    <fieldset className="mb-3">
      <LabelRow>
        <legend className="form-label fs-6">
          {t("profile.dingwordsMode.label", "Dingwords matching mode")}
        </legend>
        <SaveStatus state={dingwordsModeStatus} />
      </LabelRow>
      <LabelledRadioGroup
        header=""
        options={[
          {
            value: "word",
            label: (
              <Trans
                i18nKey="profile.dingwordsMode.word"
                t={t}
                defaults="<strong>Match whole words:</strong> dingwords must match whole words or phrases (case doesn't matter)."
                components={{ strong: <strong /> }}
              />
            ),
          },
          {
            value: "prefix",
            label: (
              <Trans
                i18nKey="profile.dingwordsMode.prefix"
                t={t}
                defaults="<strong>Match word starts:</strong> dingwords only need to match the <em>start</em> of a word or phrase. For example, the dingword <code>logic</code> would match “logic”, “logician”, and “logical”, but not “illogical”."
                components={{
                  strong: <strong />,
                  em: <em />,
                  code: <code />,
                }}
              />
            ),
          },
        ]}
        initialValue={dingwordsOpenMatch ? "prefix" : "word"}
        help=""
        onChange={handleDingwordsModeChange}
      />
    </fieldset>
  );
};

export const BoardCommentNotifications = ({ user }: { user: Meteor.User }) => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const [boardCommentNotifications, setBoardCommentNotifications] = useState(
    user.boardCommentNotifications ?? true,
  );
  const [boardCommentsStatus, trackBoardComments] = useSaveStatus();

  const handleBoardCommentNotificationsChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const on = e.currentTarget.checked;
      setBoardCommentNotifications(on);
      trackBoardComments((done) =>
        setProfilePreferences.call({ boardCommentNotifications: on }, done),
      );
    },
    [trackBoardComments],
  );

  return (
    <FormGroup className="mb-3">
      <LabelRow>
        <div className="form-label">
          {t("profile.boardComments.label", "Whiteboard comments")}
        </div>
        <SaveStatus state={boardCommentsStatus} />
      </LabelRow>
      <FormCheck
        id={`${idPrefix}-board-comments`}
        type="checkbox"
        checked={boardCommentNotifications}
        onChange={handleBoardCommentNotificationsChange}
        label={t(
          "profile.boardComments.checkbox",
          "Tell me about board comments on puzzles I'm on",
        )}
        aria-describedby={`${idPrefix}-board-comments-help`}
      />
      <FormText id={`${idPrefix}-board-comments-help`}>
        {t(
          "profile.boardComments.help",
          "When someone pins a new comment to a puzzle's card on the whiteboard, you'll get a notification if you've had that puzzle open in the last few minutes, are in its call, or have bookmarked it.",
        )}
      </FormText>
    </FormGroup>
  );
};

export const OffsitePreference = ({ user }: { user: Meteor.User }) => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const [isOffsite, setIsOffsite] = useState(user.isOffsite ?? false);
  const [offsiteStatus, trackOffsite] = useSaveStatus();

  const handleIsOffsiteChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const on = e.currentTarget.checked;
      setIsOffsite(on);
      trackOffsite((done) =>
        setProfilePreferences.call({ isOffsite: on }, done),
      );
    },
    [trackOffsite],
  );

  return (
    <FormGroup className="mb-3">
      <LabelRow>
        <div className="form-label">
          {t("profile.offsite.label", "Are you hunting remotely?")}
        </div>
        <SaveStatus state={offsiteStatus} />
      </LabelRow>
      <FormCheck
        id={`${idPrefix}-is-offsite`}
        type="checkbox"
        checked={isOffsite}
        onChange={handleIsOffsiteChange}
        label={t("profile.offsite.checkbox", "I'm hunting remotely")}
        aria-describedby={`${idPrefix}-is-offsite-help`}
      />
      <FormText id={`${idPrefix}-is-offsite-help`}>
        <Trans
          i18nKey="profile.offsite.help"
          t={t}
          defaults="Puzzles tagged <code>where:campus</code> or <code>where:mit</code> sort below the rest of their group for you."
          components={{ code: <code /> }}
        />
      </FormText>
    </FormGroup>
  );
};

const ProfilePreferences = ({ user }: { user: Meteor.User }) => (
  <>
    <DingwordMatchingMode user={user} />
    <VoiceDingsReceiveSettings />
    <BoardCommentNotifications user={user} />
    <OffsitePreference user={user} />
  </>
);

export default ProfilePreferences;
