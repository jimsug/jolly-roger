import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import * as chai from "chai";
import chaiAsPromised from "chai-as-promised";
import { startupHooksComplete } from "../imports/server/runIfLatestBuild";

chai.use(chaiAsPromised);

import "./unit/imports/lib/buildPuzzleList";
import "./unit/imports/lib/calendarTimeFormat";
import "./unit/imports/lib/chatMessagePath";
import "./unit/imports/lib/chatMessagePlainText";
import "./unit/imports/lib/correctedAnswer";
import "./unit/imports/lib/defaultHuntTags";
import "./unit/imports/lib/dingwordLogic";
import "./unit/imports/lib/guessShownInQueue";
import "./unit/imports/lib/guessTitleFromUrl";
import "./unit/imports/lib/isReaction";
import "./unit/imports/lib/matchPuzzles";
import "./unit/imports/lib/permission_stubs";
import "./unit/imports/lib/permissions";
import "./unit/imports/lib/planTagSynonymApply";
import "./unit/imports/lib/presenceStatus";
import "./unit/imports/lib/inferPuzzleTitle";
import "./unit/imports/lib/puzzle-sort-and-group";
import "./unit/imports/lib/puzzleTagStatus";
import "./unit/imports/lib/puzzleUrl";
import "./unit/imports/lib/puzzleViewers";
import "./unit/imports/lib/recentTags";
import "./unit/imports/lib/relativeTimeFormat";
import "./unit/imports/lib/safeHref";
import "./unit/imports/lib/scrubTelemetry";
import "./unit/imports/lib/shareableUrl";
import "./unit/imports/lib/solvedness";
import "./unit/imports/lib/sortUsersByDisplayName";
import "./unit/imports/lib/summarizeUserStatuses";
import "./unit/imports/lib/tagNames";
import "./unit/imports/lib/TypedPublication";
import "./unit/imports/lib/unlinkedServices";
import "./unit/imports/lib/ValidateShape";
import "./unit/imports/Logger";
import "./unit/imports/methods/TypedMethod";

// Disable rate limiting
if (!Meteor.isAppTest) {
  throw new Meteor.Error(500, "This code must not run in production");
}

Accounts.removeDefaultRateLimit();

import "./unit/imports/server/accountForGoogleInvitation";
import "./unit/imports/server/answersUpdatedAt";
import "./unit/imports/server/backfillHuntAdminFields";
import "./unit/imports/server/backfillPuzzleNotifications";
import "./unit/imports/server/BatchedPublisher";
import "./unit/imports/server/board";
import "./unit/imports/server/boardComments";
import "./unit/imports/server/boardDocuments";
import "./unit/imports/server/boardPeopleForHunt";
import "./unit/imports/server/bulkAddHuntUsers";
import "./unit/imports/server/chatMessageEdits";
import "./unit/imports/server/chatMessagePins";
import "./unit/imports/server/chatReactions";
import "./unit/imports/server/configureBoardService";
import "./unit/imports/server/configureListS3Buckets";
import "./unit/imports/server/destroyAPIKey";
import "./unit/imports/server/dingwordSuppression";
import "./unit/imports/server/findDingwordRecipients";
import "./unit/imports/server/DiscordHooks";
import "./unit/imports/server/documentCache";
import "./unit/imports/server/documentImages";
import "./unit/imports/server/dropChatMessageAttachments";
import "./unit/imports/server/dropPuzzleMarkedComplete";

// The mocha driver runs the suite concurrently with Meteor's startup hooks, so
// wait for schema/index/migration setup before any test hits the database.
before(async function () {
  this.timeout(60000);
  await startupHooksComplete;
});

import "./unit/imports/server/attentionLog";
import "./unit/imports/server/attentionReducer";
import "./unit/imports/server/attentionReducerDaemon";
import "./unit/imports/server/Flags";
import "./unit/imports/server/generateTurnConfig";
import "./unit/imports/server/getOrCreateTagByName";
import "./unit/imports/server/health";
import "./unit/imports/server/huntFolderWarnings";
import "./unit/imports/server/imageUploadTypes";
import "./unit/imports/server/lockedPuzzles";
import "./unit/imports/server/MigrationRegistry";
import "./unit/imports/server/Model";
import "./unit/imports/server/NewPuzzleNotificationHooks";
import "./unit/imports/server/publishJoinedQuery";
import "./unit/imports/server/puzzleForPuzzlePage";
import "./unit/imports/server/puzzleHistory";
import "./unit/imports/server/puzzlesForPuzzleList";
import "./unit/imports/server/removeTagAlias";
import "./unit/imports/server/repairLegacyUrls";
import "./unit/imports/server/sendChatMessage";
import "./unit/imports/server/setProfilePreferences";
import "./unit/imports/server/subscriberPresence";
import "./unit/imports/server/tagSynonyms";
import "./unit/imports/server/TagNotificationHooks";
import "./unit/imports/server/voiceDingwordLifecycle";
import "./unit/imports/server/voiceDingwordLoad";
import "./unit/imports/server/voiceDingwords";
import "./unit/imports/server/voiceSamplePassage";
import "./unit/imports/server/voiceModel";
import "./unit/imports/server/updatePuzzleNote";
import "./unit/imports/server/userStatuses";
import "./unit/imports/server/retrieveOAuthCredential";
import "./unit/imports/server/validateSchema";
import "./unit/imports/server/mergeUsers";

import "./acceptance/attentionReporting";
import "./acceptance/authentication";
import "./acceptance/board";
import "./acceptance/callControls";
import "./acceptance/chatEditing";
import "./acceptance/chatHooks";
import "./acceptance/chatMessages";
import "./acceptance/dingwords";
import "./acceptance/documentCache";
import "./acceptance/emails";
import "./acceptance/huntMembershipChecks";
import "./acceptance/huntNav";
import "./acceptance/huntRoles";
import "./acceptance/hunts";
import "./acceptance/presence";
import "./acceptance/profiles";
import "./acceptance/puzzleLookupApi";
import "./acceptance/puzzlePageData";
import "./acceptance/puzzles";
import "./acceptance/typedMethods";
import "./acceptance/smoke";
import "./acceptance/tags";
