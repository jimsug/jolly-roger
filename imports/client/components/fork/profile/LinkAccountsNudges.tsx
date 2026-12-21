import Alert from "react-bootstrap/Alert";
import { useTranslation } from "react-i18next";
import { useUnlinkedServices } from "../../LinkAccountsNudge";

// Asks for Google and Discord to be linked, above the rest of the profile
const LinkAccountsNudges = () => {
  const { t } = useTranslation();
  const unlinked = useUnlinkedServices();
  return (
    <>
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
    </>
  );
};

export default LinkAccountsNudges;
