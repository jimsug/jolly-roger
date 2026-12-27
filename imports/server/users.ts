import { Accounts } from "meteor/accounts-base";
import profileFields from "./profileFields";

// This overrides the default set of fields that are published to the
// `Meteor.user()` object for the logged-in user.
Accounts.setDefaultPublishFields({
  username: 1,
  emails: 1,
  roles: 1,
  hunts: 1,
  huntTermsAcceptedAt: 1,
  // Settings only the user's own client reads (dingword matching and mutes,
  // hunting offsite, board comment notifications, voice dingwords), kept out
  // of the profile fields every hunt-mate receives
  dingwordsOpenMatch: 1,
  isOffsite: 1,
  boardCommentNotifications: 1,
  suppressedDingwords: 1,
  voiceTranscription: 1,
  voiceDingwords: 1,
  voiceTranscriptionNudgeDismissed: 1,
  dingwordAliases: 1,
  ...profileFields,
});
