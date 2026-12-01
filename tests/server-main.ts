import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import * as chai from "chai";
import chaiAsPromised from "chai-as-promised";
import { startupHooksComplete } from "../imports/server/runIfLatestBuild";

chai.use(chaiAsPromised);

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
import "./unit/imports/lib/unlinkedServices";
import "./unit/imports/lib/ValidateShape";
import "./unit/imports/lib/whiteboard-arrange";
import "./unit/imports/lib/whiteboard-clipboard";
import "./unit/imports/lib/whiteboard-collapse";
import "./unit/imports/lib/whiteboard-comments";
import "./unit/imports/lib/whiteboard-connectors";
import "./unit/imports/lib/whiteboard-contributors";
import "./unit/imports/lib/whiteboard-exportFiles";
import "./unit/imports/lib/whiteboard-feederFocus";
import "./unit/imports/lib/whiteboard-feeders";
import "./unit/imports/lib/whiteboard-follow";
import "./unit/imports/lib/whiteboard-frameTools";
import "./unit/imports/lib/whiteboard-ink";
import "./unit/imports/lib/whiteboard-layout";
import "./unit/imports/lib/whiteboard-links";
import "./unit/imports/lib/whiteboard-liveDrags";
import "./unit/imports/lib/whiteboard-minimap";
import "./unit/imports/lib/whiteboard-notOnBoard";
import "./unit/imports/lib/whiteboard-outline";
import "./unit/imports/lib/whiteboard-remoteActivity";
import "./unit/imports/lib/whiteboard-lineStyle";
import "./unit/imports/lib/whiteboard-reset";
import "./unit/imports/lib/whiteboard-rounds";
import "./unit/imports/lib/whiteboard-search";
import "./unit/imports/lib/whiteboard-undo";
import "./unit/imports/lib/whiteboard-versions";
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
import "./unit/imports/server/board";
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
import "./unit/imports/server/puzzleHistory";
import "./unit/imports/server/puzzlesForPuzzleList";
import "./unit/imports/server/removeTagAlias";
import "./unit/imports/server/repairLegacyUrls";
import "./unit/imports/server/sendChatMessage";
import "./unit/imports/server/subscriberPresence";
import "./unit/imports/server/tagSynonyms";
import "./unit/imports/server/TagNotificationHooks";
import "./unit/imports/server/updateProfile";
import "./unit/imports/server/updatePuzzleNote";
import "./unit/imports/server/userStatuses";
import "./unit/imports/server/retrieveOAuthCredential";
import "./unit/imports/server/validateSchema";
import "./unit/imports/server/whiteboard";
import "./unit/imports/server/whiteboardGuards";
import "./unit/imports/server/whiteboardLocks";
import "./unit/imports/server/whiteboardVersions";
import "./unit/imports/server/mergeUsers";

import "./acceptance/authentication";
import "./acceptance/board";
import "./acceptance/callControls";
import "./acceptance/chatEditing";
import "./acceptance/chatHooks";
import "./acceptance/chatMessages";
import "./acceptance/dingwords";
import "./acceptance/documentCache";
import "./acceptance/emails";
import "./acceptance/huntNav";
import "./acceptance/hunts";
import "./acceptance/presence";
import "./acceptance/profiles";
import "./acceptance/puzzleLookupApi";
import "./acceptance/puzzles";
import "./acceptance/smoke";
import "./acceptance/tags";
import "./acceptance/whiteboard";
import "./acceptance/whiteboardScale";
