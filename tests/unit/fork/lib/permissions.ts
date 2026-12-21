import { assert } from "chai";
import {
  FORK_DEFAULT_PERMISSION_LEVELS,
  notifiesOfGuessesByDefault,
  userMayMakeOperatorForHunt,
  userMayWritePuzzlesForHunt,
} from "../../../../imports/lib/fork/permissions";
import { GLOBAL_SCOPE } from "../../../../imports/lib/isAdmin";
import {
  DEFAULT_PERMISSION_LEVELS,
  userHasPermissionForAction,
} from "../../../../imports/lib/permission_stubs";

const HUNT = "hunt-1";
const plainHunt = { _id: HUNT };
// A hunt that lets every member do what operators do, bar managing them
const everyoneOperatesHunt = {
  _id: HUNT,
  customPermissions: {
    ...DEFAULT_PERMISSION_LEVELS,
    editPuzzles: "member",
    deletePuzzles: "member",
    operateGuessQueue: "member",
    sendAnnouncements: "member",
  },
} as const;

const admin = { hunts: [], roles: { [GLOBAL_SCOPE]: ["admin"] } };
const owner = { hunts: [HUNT], roles: { [HUNT]: ["hunt_owner", "operator"] } };
const operator = { hunts: [HUNT], roles: { [HUNT]: ["operator"] } };
const member = { hunts: [HUNT], roles: {} };

describe("fork permissions", function () {
  describe("default permission levels", function () {
    it("keeps inviting and the invitation link to hunt owners", function () {
      for (const [action, level] of Object.entries(
        FORK_DEFAULT_PERMISSION_LEVELS,
      )) {
        assert.equal(
          DEFAULT_PERMISSION_LEVELS[
            action as keyof typeof DEFAULT_PERMISSION_LEVELS
          ],
          level,
        );
      }
      assert.isFalse(
        userHasPermissionForAction(operator, plainHunt, "inviteUsers"),
      );
      assert.isFalse(
        userHasPermissionForAction(operator, plainHunt, "manageInvitationLink"),
      );
      assert.isTrue(
        userHasPermissionForAction(owner, plainHunt, "inviteUsers"),
      );
    });
  });

  describe("userMayWritePuzzlesForHunt", function () {
    it("follows editPuzzles", function () {
      assert.isTrue(userMayWritePuzzlesForHunt(operator, plainHunt));
      assert.isFalse(userMayWritePuzzlesForHunt(member, plainHunt));
      assert.isTrue(userMayWritePuzzlesForHunt(member, everyoneOperatesHunt));
      assert.isFalse(userMayWritePuzzlesForHunt(undefined, plainHunt));
    });
  });

  describe("userMayMakeOperatorForHunt", function () {
    it("follows manageOperators", function () {
      assert.isTrue(userMayMakeOperatorForHunt(operator, plainHunt));
      assert.isFalse(userMayMakeOperatorForHunt(member, everyoneOperatesHunt));
    });
  });

  describe("notifiesOfGuessesByDefault", function () {
    it("is on for admins and assigned operators", function () {
      assert.isTrue(notifiesOfGuessesByDefault(admin, plainHunt));
      assert.isTrue(notifiesOfGuessesByDefault(owner, plainHunt));
      assert.isTrue(notifiesOfGuessesByDefault(operator, plainHunt));
    });

    it("is off for members, even where the hunt lets them operate the queue", function () {
      assert.isFalse(notifiesOfGuessesByDefault(member, plainHunt));
      assert.isFalse(notifiesOfGuessesByDefault(member, everyoneOperatesHunt));
      assert.isFalse(notifiesOfGuessesByDefault(null, plainHunt));
    });
  });
});
