import { Meteor } from "meteor/meteor";
import { OAuth } from "meteor/oauth";
import { useTracker } from "meteor/react-meteor-data";
import { ServiceConfiguration } from "meteor/service-configuration";
import { faBookmark } from "@fortawesome/free-solid-svg-icons/faBookmark";
import { faPencil } from "@fortawesome/free-solid-svg-icons/faPencil";
import { faSpinner } from "@fortawesome/free-solid-svg-icons/faSpinner";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import Container from "react-bootstrap/Container";
import FormCheck from "react-bootstrap/FormCheck";
import type { FormControlProps } from "react-bootstrap/FormControl";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import ListGroup from "react-bootstrap/ListGroup";
import ListGroupItem from "react-bootstrap/ListGroupItem";
import { Trans, useTranslation } from "react-i18next";
import styled from "styled-components";
import Flags from "../../Flags";
import { formatDiscordName } from "../../lib/discord";
import type { APIKeyType } from "../../lib/models/APIKeys";
import Hunts from "../../lib/models/Hunts";
import { userMayWritePuzzlesForAnyHunt } from "../../lib/permission_stubs";
import huntsAll from "../../lib/publications/huntsAll";
import addUserAccountEmail from "../../methods/addUserAccountEmail";
import createAPIKey from "../../methods/createAPIKey";
import linkUserDiscordAccount from "../../methods/linkUserDiscordAccount";
import makeUserEmailPrimary from "../../methods/makeUserEmailPrimary";
import removeCustomAvatar from "../../methods/removeCustomAvatar";
import removeUserAccountEmail from "../../methods/removeUserAccountEmail";
import sendUserVerificationEmail from "../../methods/sendUserVerificationEmail";
import setProfilePreferences from "../../methods/setProfilePreferences";
import unlinkUserDiscordAccount from "../../methods/unlinkUserDiscordAccount";
import updateProfile from "../../methods/updateProfile";
import uploadCustomAvatar from "../../methods/uploadCustomAvatar";
import { processAvatarFile } from "../avatarUtils";
import { requestDiscordCredential } from "../discord";
import useS3ImageBucketConfigured from "../hooks/useS3ImageBucketConfigured";
import useTeamName from "../hooks/useTeamName";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import APIKeysTable from "./APIKeysTable";
import AudioConfig from "./AudioConfig";
import Avatar from "./Avatar";
import GoogleLinkBlock from "./GoogleLinkBlock";
import LabelledRadioGroup from "./LabelledRadioGroup";
import { useUnlinkedServices } from "./LinkAccountsNudge";
import SaveStatus, { LabelRow, useSaveStatus } from "./SaveStatus";
import VoiceDingsReceiveSettings from "./VoiceDingsReceiveSettings";
import VoiceTranscriptionSettings from "./VoiceTranscriptionSettings";

enum DiscordLinkBlockLinkState {
  IDLE = "idle",
  LINKING = "linking",
  ERROR = "error",
}

type DiscordLinkBlockState =
  | {
      state: DiscordLinkBlockLinkState.IDLE | DiscordLinkBlockLinkState.LINKING;
    }
  | {
      state: DiscordLinkBlockLinkState.ERROR;
      error: Error;
    };

const DiscordLinkBlock = ({ user }: { user: Meteor.User }) => {
  const [state, setState] = useState<DiscordLinkBlockState>({
    state: DiscordLinkBlockLinkState.IDLE,
  });

  const config = useTracker(
    () => ServiceConfiguration.configurations.findOne({ service: "discord" }),
    [],
  );
  const discordDisabled = useTracker(() => Flags.active("disable.discord"), []);
  const { teamName } = useTeamName();

  const requestComplete = useCallback((token: string) => {
    const secret = OAuth._retrieveCredentialSecret(token);
    if (!secret) {
      setState({ state: DiscordLinkBlockLinkState.IDLE });
      return;
    }

    linkUserDiscordAccount.call({ key: token, secret }, (error) => {
      if (error) {
        setState({ state: DiscordLinkBlockLinkState.ERROR, error });
      } else {
        setState({ state: DiscordLinkBlockLinkState.IDLE });
      }
    });
  }, []);

  const onLink = useCallback(() => {
    setState({ state: DiscordLinkBlockLinkState.LINKING });
    requestDiscordCredential(requestComplete);
  }, [requestComplete]);

  const onUnlink = useCallback(() => {
    unlinkUserDiscordAccount.call();
  }, []);

  const dismissAlert = useCallback(() => {
    setState({ state: DiscordLinkBlockLinkState.IDLE });
  }, []);

  const { t } = useTranslation();

  const linkButton = useMemo(() => {
    if (state.state === DiscordLinkBlockLinkState.LINKING) {
      return (
        <Button variant="primary" disabled>
          Linking...
        </Button>
      );
    }

    if (discordDisabled) {
      return (
        <Button variant="primary" disabled>
          Discord integration currently disabled
        </Button>
      );
    }

    const text = user.discordAccount
      ? t("profile.discord.linkDifferent", "Link a different Discord account")
      : t("profile.discord.link", "Link your Discord account");

    return (
      <Button variant="primary" onClick={onLink}>
        {text}
      </Button>
    );
  }, [state.state, discordDisabled, user.discordAccount, onLink, t]);

  const unlinkButton = useMemo(() => {
    if (user.discordAccount) {
      return (
        <Button variant="danger" onClick={onUnlink}>
          {t("profile.discord.unlink", "Unlink")}
        </Button>
      );
    }

    return null;
  }, [user.discordAccount, onUnlink, t]);

  const currentAccount = useMemo(() => {
    if (user.discordAccount) {
      const acct = user.discordAccount;
      return <div>Currently linked to {formatDiscordName(acct)}</div>;
    }

    return null;
  }, [user.discordAccount]);

  if (!config) {
    return <div />;
  }

  return (
    <FormGroup className="mb-3">
      <FormLabel>{t("profile.discord.account", "Discord account")}</FormLabel>
      {state.state === DiscordLinkBlockLinkState.ERROR ? (
        <Alert variant="danger" dismissible onClose={dismissAlert}>
          Linking Discord account failed: {state.error.message}
        </Alert>
      ) : undefined}
      <div>
        {currentAccount}
        {linkButton} {unlinkButton}
      </div>
      <FormText>
        {t(
          "profile.discord.help",
          `Linking your Discord account will add you to the {{teamName}}
          Discord server. Additionally, we'll be able to link up your identity
          there and in jolly-roger chat.`,
          { teamName: teamName },
        )}
      </FormText>
    </FormGroup>
  );
};

const EmailSection = ({ user }: { user: Meteor.User }) => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const handleAddEmail = useCallback(() => {
    const trimmed = newEmail.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(undefined);
    addUserAccountEmail.call({ email: trimmed }, (err) => {
      setBusy(false);
      if (err) {
        if (err instanceof Meteor.Error && err.error === 409) {
          setError(
            t(
              "profile.emails.conflict",
              "That email address belongs to another account. If you'd like to merge the accounts, contact an admin.",
            ),
          );
        } else {
          setError(err.reason ?? err.message);
        }
      } else {
        setNewEmail("");
      }
    });
  }, [newEmail, t]);

  const handleRemoveEmail = useCallback((email: string) => {
    setError(undefined);
    removeUserAccountEmail.call({ email }, (err) => {
      if (err) {
        setError(err.reason ?? err.message);
      }
    });
  }, []);

  const handleMakePrimary = useCallback((email: string) => {
    setError(undefined);
    makeUserEmailPrimary.call({ email }, (err) => {
      if (err) {
        setError(err.reason ?? err.message);
      }
    });
  }, []);

  const handleResendVerification = useCallback((email: string) => {
    setError(undefined);
    sendUserVerificationEmail.call({ email }, (err) => {
      if (err) {
        setError(err.reason ?? err.message);
      }
    });
  }, []);

  const emails = user.emails ?? [];

  return (
    <FormGroup className="mb-3">
      <FormLabel>{t("profile.emails.label", "Email addresses")}</FormLabel>
      {error && (
        <Alert variant="danger" dismissible onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      <ListGroup className="mb-2">
        {emails.map((entry, index) => (
          <ListGroupItem
            key={entry.address}
            className="d-flex justify-content-between align-items-center"
          >
            <div>
              {entry.address}{" "}
              {index === 0 && (
                <Badge bg="primary">
                  {t("profile.emails.primary", "Primary")}
                </Badge>
              )}{" "}
              {entry.verified ? (
                <Badge bg="success">
                  {t("profile.emails.verified", "Verified")}
                </Badge>
              ) : (
                <Badge bg="warning" text="dark">
                  {t("profile.emails.unverified", "Unverified")}
                </Badge>
              )}
            </div>
            <div>
              {index !== 0 && entry.verified && (
                <Button
                  variant="outline-primary"
                  size="sm"
                  className="me-1"
                  onClick={() => handleMakePrimary(entry.address)}
                >
                  {t("profile.emails.makePrimary", "Make primary")}
                </Button>
              )}
              {!entry.verified && (
                <Button
                  variant="outline-secondary"
                  size="sm"
                  className="me-1"
                  onClick={() => handleResendVerification(entry.address)}
                >
                  {t(
                    "profile.emails.resendVerification",
                    "Resend verification",
                  )}
                </Button>
              )}
              {index !== 0 && (
                <Button
                  variant="outline-danger"
                  size="sm"
                  onClick={() => handleRemoveEmail(entry.address)}
                >
                  {t("profile.emails.remove", "Remove")}
                </Button>
              )}
            </div>
          </ListGroupItem>
        ))}
      </ListGroup>
      <div className="d-flex gap-2">
        <FormControl
          id={`${idPrefix}-add-email`}
          type="email"
          placeholder={t("profile.emails.addPlaceholder", "Add email address")}
          value={newEmail}
          onChange={(e) => setNewEmail(e.currentTarget.value)}
          disabled={busy}
        />
        <Button
          variant="outline-primary"
          onClick={handleAddEmail}
          disabled={busy || !newEmail.trim()}
          style={{ whiteSpace: "nowrap" }}
        >
          {t("profile.emails.add", "Add")}
        </Button>
      </div>
    </FormGroup>
  );
};

const APIKeysSection = ({ apiKeys }: { apiKeys?: APIKeyType[] }) => {
  const [createState, setCreateState] = useState<
    "idle" | "requesting" | "success" | "error"
  >("idle");
  const [createError, setCreateError] = useState<string | undefined>(undefined);
  const createKey = useCallback(() => {
    setCreateState("requesting");
    createAPIKey.call((error, _newKey) => {
      if (error) {
        setCreateState("error");
        setCreateError(error.message);
      } else {
        setCreateState("success");
      }
    });
  }, []);
  const disabled = createState === "requesting";
  const { t } = useTranslation();
  return (
    <>
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <h3>{t("profile.apiKeys.label", "API Keys")}</h3>
        <Button disabled={disabled} onClick={createKey}>
          + {t("profile.apiKeys.create", "Create API key")}
        </Button>
      </div>
      {createState === "error" ? (
        <Alert
          variant="danger"
          onClose={() => setCreateState("idle")}
          dismissible
        >
          Creating API key failed: {createError}
        </Alert>
      ) : undefined}
      <p>
        {t(
          "profile.apiKeys.help",
          "Authorization credentials used to make API calls. Keep them secret!",
        )}
      </p>
      <APIKeysTable apiKeys={apiKeys} />
    </>
  );
};

const AvatarButton = styled.button<{ $interactive: boolean }>`
  position: relative;
  display: inline-block;
  padding: 0;
  border: none;
  background: none;
  cursor: ${({ $interactive }) => ($interactive ? "pointer" : "default")};
  line-height: 0;

  &:hover .avatar-overlay,
  &:focus-visible .avatar-overlay {
    opacity: ${({ $interactive }) => ($interactive ? 1 : 0)};
  }
`;

const AvatarOverlay = styled.div<{ $visible?: boolean }>`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgb(0 0 0 / 45%);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.25rem;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.15s ease-in-out;
  pointer-events: none;
`;

const AvatarSection = ({ initialUser }: { initialUser: Meteor.User }) => {
  const user = useTracker(() => Meteor.user() ?? initialUser, [initialUser]);
  const { configured: s3Configured } = useS3ImageBucketConfigured();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { t } = useTranslation();

  const onUploadClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const onFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setError(undefined);
    void (async () => {
      try {
        const data = await processAvatarFile(file);
        await uploadCustomAvatar.callPromise({ data, mimeType: "image/jpeg" });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to upload avatar",
        );
      } finally {
        setUploading(false);
      }
    })();
  }, []);

  const onRemove = useCallback(() => {
    setUploading(true);
    setError(undefined);
    void (async () => {
      try {
        await removeCustomAvatar.callPromise();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to remove avatar",
        );
      } finally {
        setUploading(false);
      }
    })();
  }, []);

  return (
    <div className="mb-3">
      {error && (
        <Alert variant="danger" dismissible onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      <div className="d-flex align-items-center">
        {s3Configured ? (
          <>
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: "none" }}
              accept="image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp,image/svg+xml,.png,.jpg,.jpeg,.gif,.webp,.avif,.bmp,.svg"
              onChange={onFileChange}
            />
            <AvatarButton
              type="button"
              $interactive={!uploading}
              onClick={uploading ? undefined : onUploadClick}
              disabled={uploading}
              aria-label={t("profile.avatar.upload", "Change avatar")}
              title={t("profile.avatar.upload", "Change avatar")}
            >
              <Avatar {...user} size={64} />
              <AvatarOverlay className="avatar-overlay" $visible={uploading}>
                {uploading ? (
                  <FontAwesomeIcon icon={faSpinner} spin />
                ) : (
                  <FontAwesomeIcon icon={faPencil} />
                )}
              </AvatarOverlay>
            </AvatarButton>
            {user.customAvatar && (
              <div className="ms-3">
                <Button
                  variant="outline-danger"
                  size="sm"
                  onClick={onRemove}
                  disabled={uploading}
                >
                  {t("profile.avatar.remove", "Remove custom avatar")}
                </Button>
              </div>
            )}
          </>
        ) : (
          <Avatar {...user} size={64} />
        )}
      </div>
    </div>
  );
};

const BookmarkletSection = () => {
  const { t } = useTranslation();
  const huntsLoading = useTypedSubscribe(huntsAll);
  const loadingHunts = huntsLoading();
  const canUseBookmarklet = useTracker(() => {
    if (loadingHunts) {
      return false;
    }
    return userMayWritePuzzlesForAnyHunt(Meteor.user(), Hunts.find({}).fetch());
  }, [loadingHunts]);

  const bookmarkletHref = useMemo(() => {
    const targetUrl = Meteor.absoluteUrl("/hunts/addpuzzle");
    const code = `
      (function () {
        const title = encodeURIComponent(document.title);
        const url = encodeURIComponent(window.location.href);
        const target = "${targetUrl}?popup=1&url=" + url + "&title=" + title;
        window.open(target, "jr_addpuzzle", "width=550,height=700,scrollbars=yes");
      })();
    `;
    return `javascript:${encodeURIComponent(code)}`;
  }, []);

  // React blocks javascript: URLs in href attributes as a security precaution.
  // We set the href directly on the DOM element via a ref callback to bypass this.
  const setLinkRef = useCallback(
    (node: HTMLAnchorElement | null) => {
      if (node) {
        node.setAttribute("href", bookmarkletHref);
      }
    },
    [bookmarkletHref],
  );

  const preventClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => e.preventDefault(),
    [],
  );

  if (!canUseBookmarklet) {
    return null;
  }

  return (
    <section className="mb-4">
      <h3>{t("profile.bookmarklet.title", "Add Puzzle Bookmarklet")}</h3>
      <p>
        {t(
          "profile.bookmarklet.help",
          "Drag this button to your bookmarks bar. When viewing a puzzle on an external site, click the bookmarklet to quickly add it to Jolly Roger with the title and URL prepopulated.",
        )}
      </p>
      <div>
        {/* The href is set via ref callback to bypass React's javascript: URL blocking.
            We keep href="#" here so the <a> is valid for a11y linting. */}
        {/* oxlint-disable-next-line jsx-a11y/anchor-is-valid -- must be an <a> with href for bookmarklet drag-to-bookmarks-bar; onClick only prevents in-page navigation */}
        <a
          ref={setLinkRef}
          href="#"
          className="btn btn-outline-primary"
          onClick={preventClick}
          title={t(
            "profile.bookmarklet.dragHelp",
            "Drag me to your bookmarks bar!",
          )}
        >
          <FontAwesomeIcon icon={faBookmark} className="me-2" />
          {t("profile.bookmarklet.button", "+ Jolly Roger Puzzle")}
        </a>
      </div>
    </section>
  );
};

const OwnProfilePage = ({
  initialUser,
  apiKeys,
}: {
  initialUser: Meteor.User;
  apiKeys?: APIKeyType[];
}) => {
  const [displayName, setDisplayName] = useState(initialUser.displayName ?? "");
  const [phoneNumber, setPhoneNumber] = useState(initialUser.phoneNumber ?? "");
  const [dingwordsFlat, setDingwordsFlat] = useState(
    initialUser.dingwords ? initialUser.dingwords.join(",") : "",
  );
  const [dingwordsOpenMatch, setDingwordsOpenMatch] = useState(
    initialUser.dingwordsOpenMatch ?? false,
  );
  const [isOffsite, setIsOffsite] = useState(initialUser.isOffsite ?? false);
  const [boardCommentNotifications, setBoardCommentNotifications] = useState(
    initialUser.boardCommentNotifications ?? true,
  );
  // Each field saves on its own: text when it loses focus (or on Enter),
  // the rest as it changes
  const [displayNameStatus, trackDisplayName] = useSaveStatus();
  const [phoneNumberStatus, trackPhoneNumber] = useSaveStatus();
  const [dingwordsStatus, trackDingwords] = useSaveStatus();
  const [dingwordsModeStatus, trackDingwordsMode] = useSaveStatus();
  const [boardCommentsStatus, trackBoardComments] = useSaveStatus();
  const [offsiteStatus, trackOffsite] = useSaveStatus();

  const handleDisplayNameFieldChange: NonNullable<
    FormControlProps["onChange"]
  > = useCallback((e) => {
    setDisplayName(e.currentTarget.value);
  }, []);

  const handlePhoneNumberFieldChange: NonNullable<
    FormControlProps["onChange"]
  > = useCallback((e) => {
    setPhoneNumber(e.currentTarget.value);
  }, []);

  const handleDingwordsChange: NonNullable<FormControlProps["onChange"]> =
    useCallback((e) => {
      setDingwordsFlat(e.currentTarget.value);
    }, []);

  // updateProfile takes all three text fields at once, so each save sends
  // what was last saved for the other two
  const saved = useRef({
    displayName: initialUser.displayName ?? "",
    phoneNumber: initialUser.phoneNumber ?? "",
    dingwords: initialUser.dingwords ?? [],
  });
  const saveProfileField = useCallback(
    (
      field: "displayName" | "phoneNumber" | "dingwords",
      track: ReturnType<typeof useSaveStatus>[1],
    ) => {
      const next = {
        ...saved.current,
        displayName:
          field === "displayName"
            ? displayName.trim()
            : saved.current.displayName,
        phoneNumber:
          field === "phoneNumber"
            ? phoneNumber.trim()
            : saved.current.phoneNumber,
        dingwords:
          field === "dingwords"
            ? dingwordsFlat
                .split(",")
                .map((x) => x.trim().toLowerCase())
                .filter((x) => x.length > 0)
            : saved.current.dingwords,
      };
      if (JSON.stringify(next) === JSON.stringify(saved.current)) return;
      if (next.displayName === "") return;
      track((done) => {
        updateProfile.call(
          {
            displayName: next.displayName,
            phoneNumber: next.phoneNumber !== "" ? next.phoneNumber : undefined,
            dingwords: next.dingwords,
          },
          (error) => {
            if (!error) saved.current = next;
            done(error);
          },
        );
      });
    },
    [displayName, phoneNumber, dingwordsFlat],
  );
  const saveOnEnter = useCallback(
    (save: () => void) => (e: React.KeyboardEvent) => {
      if (e.key === "Enter") save();
    },
    [],
  );
  const saveDisplayName = useCallback(
    () => saveProfileField("displayName", trackDisplayName),
    [saveProfileField, trackDisplayName],
  );
  const savePhoneNumber = useCallback(
    () => saveProfileField("phoneNumber", trackPhoneNumber),
    [saveProfileField, trackPhoneNumber],
  );
  const saveDingwords = useCallback(
    () => saveProfileField("dingwords", trackDingwords),
    [saveProfileField, trackDingwords],
  );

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

  const idPrefix = useId();

  const { t } = useTranslation();
  const unlinked = useUnlinkedServices();

  return (
    <Container>
      {unlinked.includes("google") ? (
        <Alert variant="danger">
          {t(
            "profile.linkGoogleNudge",
            "Please link your Google account below for full functionality.",
          )}
        </Alert>
      ) : null}
      {unlinked.includes("discord") ? (
        <Alert variant="danger">
          {t(
            "profile.linkDiscordNudge",
            "Please link your Discord account below for full functionality.",
          )}
        </Alert>
      ) : null}
      <h1>{t("profile.ownProfileTitle", "Account information")}</h1>
      <AvatarSection initialUser={initialUser} />
      <EmailSection user={initialUser} />

      <GoogleLinkBlock user={initialUser} />

      <DiscordLinkBlock user={initialUser} />

      <FormGroup className="mb-3" controlId={`${idPrefix}-display-name`}>
        <LabelRow>
          <FormLabel>
            {t("profile.displayName.label", "Display name")}
          </FormLabel>
          <SaveStatus state={displayNameStatus} />
        </LabelRow>
        <FormControl
          type="text"
          value={displayName}
          isInvalid={displayName.trim() === ""}
          onChange={handleDisplayNameFieldChange}
          onBlur={saveDisplayName}
          onKeyDown={saveOnEnter(saveDisplayName)}
        />
        <FormControl.Feedback type="invalid">
          {t("profile.displayName.empty", "Display name must not be empty")}
        </FormControl.Feedback>
        <FormText>
          {t(
            "profile.displayName.help",
            "We suggest your full name, to avoid ambiguity.",
          )}
        </FormText>
      </FormGroup>

      <FormGroup className="mb-3" controlId={`${idPrefix}-phone`}>
        <LabelRow>
          <FormLabel>
            {t("profile.phoneNumber.label", "Phone number (optional)")}
          </FormLabel>
          <SaveStatus state={phoneNumberStatus} />
        </LabelRow>
        <FormControl
          type="text"
          value={phoneNumber}
          onChange={handlePhoneNumberFieldChange}
          onBlur={savePhoneNumber}
          onKeyDown={saveOnEnter(savePhoneNumber)}
        />
        <FormText>
          {t(
            "profile.phoneNumber.help",
            "In case we need to reach you via phone.",
          )}
        </FormText>
      </FormGroup>

      <FormGroup className="mb-3" controlId={`${idPrefix}-dingwords`}>
        <LabelRow>
          <FormLabel>
            {t("profile.dingwords.listLabel", "Dingwords (comma-separated)")}
          </FormLabel>
          <SaveStatus state={dingwordsStatus} />
        </LabelRow>
        <FormControl
          type="text"
          value={dingwordsFlat}
          onChange={handleDingwordsChange}
          onBlur={saveDingwords}
          onKeyDown={saveOnEnter(saveDingwords)}
          placeholder={t(
            "profile.dingwords.placeholder",
            "e.g. cryptic, akari, REO Speedwagon lyrics",
          )}
        />
        <FormText>
          {t(
            "profile.dingwords.matchingHelp",
            "If anyone sends a chat message, or adds a tag, that contains one of your dingwords, you'll get a notification. Separate dingwords by commas; spaces are allowed. Matching ignores case and only matches whole words or phrases, unless you pick “Match word starts” below.",
          )}
        </FormText>
      </FormGroup>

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

      <VoiceDingsReceiveSettings />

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

      <AudioConfig>
        <VoiceTranscriptionSettings />
      </AudioConfig>

      <section className="mt-3">
        <h2>{t("profile.advanced", "Advanced")}</h2>
        <BookmarkletSection />
        <APIKeysSection apiKeys={apiKeys} />
      </section>
    </Container>
  );
};

export default OwnProfilePage;
