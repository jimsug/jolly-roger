import { assert } from "chai";
import { GLOBAL_SCOPE } from "../../../../imports/lib/isAdmin";
import type { HuntType } from "../../../../imports/lib/models/Hunts";
import {
  DEFAULT_PERMISSION_LEVELS,
  huntGrantsRoleByDefault,
  huntRolesUserMayAssign,
  huntsUserIsOperatorFor,
  listAllRolesForHunt,
  listAssignedRolesForHunt,
  userHasAssignedRoleForHunt,
  userHasEffectiveRoleForHunt,
  userHasPermissionForAction,
  userMayMakeOperatorForHunt,
  userMayWritePuzzlesForAnyHunt,
  userMayWritePuzzlesForHunt,
} from "../../../../imports/lib/permission_stubs";

type TestHunt = Pick<
  HuntType,
  "_id" | "customPermissions" | "defaultRoles" | "isArchived"
>;

describe("permission_stubs", function () {
  const plainHunt: TestHunt = {
    _id: "hunt1",
    defaultRoles: [],
    isArchived: false,
  };
  const operatorByDefaultHunt: TestHunt = {
    _id: "hunt2",
    defaultRoles: ["operator"],
    isArchived: false,
  };
  // What the fork's old migration 63 made of a hunt that had open signups
  const openHunt: TestHunt = {
    _id: "hunt3",
    customPermissions: {
      ...DEFAULT_PERMISSION_LEVELS,
      inviteUsers: "member",
      bulkInviteUsers: "member",
    },
    defaultRoles: [],
    isArchived: false,
  };

  const admin = { roles: { [GLOBAL_SCOPE]: ["admin"] }, hunts: [] };
  const huntOwner = {
    _id: "owner",
    roles: { [plainHunt._id]: ["hunt_owner", "operator"] },
    hunts: [plainHunt._id],
  };
  const explicitOperator = {
    _id: "operator",
    roles: { [plainHunt._id]: ["operator"] },
    hunts: [plainHunt._id],
  };
  const member = {
    _id: "member",
    roles: {},
    hunts: [plainHunt._id, operatorByDefaultHunt._id],
  };
  const nonMember = { _id: "nonMember", roles: {}, hunts: [openHunt._id] };

  describe("default roles", function () {
    it("treats members as having the hunt's default roles", function () {
      assert.isTrue(
        userHasEffectiveRoleForHunt(member, operatorByDefaultHunt, "operator"),
      );
      assert.isTrue(userMayWritePuzzlesForHunt(member, operatorByDefaultHunt));
      assert.isTrue(
        userHasPermissionForAction(
          member,
          operatorByDefaultHunt,
          "operateGuessQueue",
        ),
      );
      assert.sameMembers(listAllRolesForHunt(member, operatorByDefaultHunt), [
        "operator",
      ]);
    });

    it("does not grant default roles to non-members", function () {
      assert.isFalse(
        userHasEffectiveRoleForHunt(
          nonMember,
          operatorByDefaultHunt,
          "operator",
        ),
      );
      assert.isFalse(
        userMayWritePuzzlesForHunt(nonMember, operatorByDefaultHunt),
      );
      assert.deepEqual(
        listAllRolesForHunt(nonMember, operatorByDefaultHunt),
        [],
      );
    });

    it("does not grant roles the hunt doesn't default to", function () {
      assert.isFalse(
        userHasEffectiveRoleForHunt(member, plainHunt, "operator"),
      );
      assert.deepEqual(listAllRolesForHunt(member, plainHunt), []);
    });

    it("leaves default roles out where only assigned roles count", function () {
      assert.isFalse(
        userHasAssignedRoleForHunt(
          member,
          operatorByDefaultHunt._id,
          "operator",
        ),
      );
      assert.deepEqual(
        listAssignedRolesForHunt(member, operatorByDefaultHunt),
        [],
      );
      assert.isFalse(
        huntsUserIsOperatorFor(member).has(operatorByDefaultHunt._id),
      );
      assert.isFalse(
        userHasPermissionForAction(
          member,
          operatorByDefaultHunt,
          "operateGuessQueue",
          { includeDefaultRoles: false },
        ),
      );
    });

    it("never makes anyone a hunt owner", function () {
      assert.isFalse(
        userHasEffectiveRoleForHunt(
          member,
          operatorByDefaultHunt,
          "hunt_owner",
        ),
      );
    });

    it("knows which roles a hunt grants by default", function () {
      assert.isTrue(huntGrantsRoleByDefault(operatorByDefaultHunt, "operator"));
      assert.isFalse(huntGrantsRoleByDefault(plainHunt, "operator"));
    });

    it("still honours explicit roles", function () {
      assert.isTrue(
        userHasEffectiveRoleForHunt(explicitOperator, plainHunt, "operator"),
      );
      assert.sameMembers(listAllRolesForHunt(explicitOperator, plainHunt), [
        "operator",
      ]);
    });

    it("lists each role once when it is both explicit and default", function () {
      const user = {
        roles: { [operatorByDefaultHunt._id]: ["operator"] },
        hunts: [operatorByDefaultHunt._id],
      };
      assert.deepEqual(listAllRolesForHunt(user, operatorByDefaultHunt), [
        "operator",
      ]);
    });

    it("handles missing users and hunts", function () {
      assert.isFalse(
        userHasEffectiveRoleForHunt(undefined, plainHunt, "operator"),
      );
      assert.isFalse(userHasEffectiveRoleForHunt(member, null, "operator"));
      assert.deepEqual(listAllRolesForHunt(null, plainHunt), []);
    });
  });

  describe("inviting users", function () {
    it("allows admins and hunt owners", function () {
      assert.isTrue(
        userHasPermissionForAction(admin, plainHunt, "inviteUsers"),
      );
      assert.isTrue(
        userHasPermissionForAction(huntOwner, plainHunt, "inviteUsers"),
      );
      assert.isTrue(
        userHasPermissionForAction(huntOwner, plainHunt, "bulkInviteUsers"),
      );
    });

    it("allows members of hunts that let members invite", function () {
      assert.isTrue(
        userHasPermissionForAction(nonMember, openHunt, "inviteUsers"),
      );
      assert.isTrue(
        userHasPermissionForAction(nonMember, openHunt, "bulkInviteUsers"),
      );
      assert.isFalse(
        userHasPermissionForAction(member, plainHunt, "inviteUsers"),
      );
    });

    it("does not allow operators by default", function () {
      assert.isFalse(
        userHasPermissionForAction(explicitOperator, plainHunt, "inviteUsers"),
      );
      assert.isFalse(
        userHasPermissionForAction(
          explicitOperator,
          plainHunt,
          "bulkInviteUsers",
        ),
      );
      assert.isFalse(
        userHasPermissionForAction(
          member,
          operatorByDefaultHunt,
          "inviteUsers",
        ),
      );
    });

    it("does not allow non-members", function () {
      assert.isFalse(
        userHasPermissionForAction(nonMember, plainHunt, "inviteUsers"),
      );
    });

    it("handles missing users and hunts", function () {
      assert.isFalse(
        userHasPermissionForAction(undefined, plainHunt, "inviteUsers"),
      );
      assert.isFalse(userHasPermissionForAction(admin, null, "inviteUsers"));
    });
  });

  describe("invitation links", function () {
    it("only allows hunt owners and admins by default", function () {
      assert.isTrue(
        userHasPermissionForAction(admin, plainHunt, "manageInvitationLink"),
      );
      assert.isTrue(
        userHasPermissionForAction(
          huntOwner,
          plainHunt,
          "manageInvitationLink",
        ),
      );
      assert.isFalse(
        userHasPermissionForAction(
          explicitOperator,
          plainHunt,
          "manageInvitationLink",
        ),
      );
      assert.isFalse(
        userHasPermissionForAction(
          member,
          operatorByDefaultHunt,
          "manageInvitationLink",
        ),
      );
      assert.isFalse(
        userHasPermissionForAction(nonMember, openHunt, "manageInvitationLink"),
      );
      assert.isFalse(
        userHasPermissionForAction(
          undefined,
          plainHunt,
          "manageInvitationLink",
        ),
      );
    });
  });

  describe("promoting and demoting operators", function () {
    it("requires an explicit operator role", function () {
      assert.isTrue(userMayMakeOperatorForHunt(admin, plainHunt));
      assert.isTrue(userMayMakeOperatorForHunt(explicitOperator, plainHunt));
      assert.isFalse(userMayMakeOperatorForHunt(member, plainHunt));
      assert.isFalse(userMayMakeOperatorForHunt(member, operatorByDefaultHunt));
      assert.isFalse(userMayMakeOperatorForHunt(undefined, plainHunt));
    });

    it("gives operators made by default roles no roles to assign", function () {
      const otherMember = {
        _id: "otherMember",
        roles: {},
        hunts: [operatorByDefaultHunt._id],
      };
      assert.deepEqual(
        huntRolesUserMayAssign(member, operatorByDefaultHunt, otherMember),
        [],
      );
    });

    it("lets operators assign operator and member, and hunt owners anything", function () {
      assert.deepEqual(
        huntRolesUserMayAssign(explicitOperator, plainHunt, member),
        ["operator", "member"],
      );
      assert.deepEqual(
        huntRolesUserMayAssign(explicitOperator, plainHunt, huntOwner),
        [],
      );
      assert.deepEqual(huntRolesUserMayAssign(huntOwner, plainHunt, member), [
        "hunt_owner",
        "operator",
        "member",
      ]);
    });
  });

  describe("userMayWritePuzzlesForAnyHunt", function () {
    const defaultHunts = [
      { _id: "hunt-1", defaultRoles: [] },
      { _id: "hunt-2", defaultRoles: [] },
    ];

    it("returns false for null or undefined user", function () {
      assert.isFalse(userMayWritePuzzlesForAnyHunt(null, defaultHunts));
      assert.isFalse(userMayWritePuzzlesForAnyHunt(undefined, defaultHunts));
    });

    it("returns false when user has no roles or only non-operator roles", function () {
      assert.isFalse(
        userMayWritePuzzlesForAnyHunt({ roles: {} }, defaultHunts),
      );
      assert.isFalse(
        userMayWritePuzzlesForAnyHunt(
          {
            hunts: ["hunt-1", "hunt-2"],
            roles: {
              "hunt-1": ["hunter"],
              "hunt-2": ["member"],
            },
          },
          defaultHunts,
        ),
      );
    });

    it("returns true for global admin", function () {
      assert.isTrue(
        userMayWritePuzzlesForAnyHunt(
          {
            roles: {
              [GLOBAL_SCOPE]: ["admin"],
            },
          },
          [],
        ),
      );
    });

    it("returns true when user is an operator for at least one hunt", function () {
      assert.isTrue(
        userMayWritePuzzlesForAnyHunt(
          {
            hunts: ["hunt-1"],
            roles: {
              "hunt-1": ["operator"],
            },
          },
          defaultHunts,
        ),
      );
      assert.isTrue(
        userMayWritePuzzlesForAnyHunt(
          {
            hunts: ["hunt-1", "hunt-2"],
            roles: {
              "hunt-1": ["hunter"],
              "hunt-2": ["operator"],
            },
          },
          defaultHunts,
        ),
      );
    });

    it("returns true when the hunt makes every member an operator", function () {
      assert.isTrue(
        userMayWritePuzzlesForAnyHunt({ hunts: ["hunt-1"], roles: {} }, [
          { _id: "hunt-1", defaultRoles: ["operator"] },
        ]),
      );
    });

    it("returns true when user is a hunt owner for at least one hunt", function () {
      assert.isTrue(
        userMayWritePuzzlesForAnyHunt(
          {
            hunts: ["hunt-1"],
            roles: {
              "hunt-1": ["hunt_owner"],
            },
          },
          defaultHunts,
        ),
      );
    });

    it("ignores roles in hunts the user isn't a member of", function () {
      assert.isFalse(
        userMayWritePuzzlesForAnyHunt(
          {
            hunts: [],
            roles: {
              "hunt-1": ["hunt_owner", "operator"],
            },
          },
          defaultHunts,
        ),
      );
    });

    it("respects hunts' custom permissions", function () {
      const membersMayEdit = {
        _id: "hunt-1",
        customPermissions: {
          ...DEFAULT_PERMISSION_LEVELS,
          editPuzzles: "member" as const,
        },
        defaultRoles: [],
      };
      const ownersMayEdit = {
        _id: "hunt-2",
        customPermissions: {
          ...DEFAULT_PERMISSION_LEVELS,
          editPuzzles: "hunt_owner" as const,
        },
        defaultRoles: [],
      };

      assert.isTrue(
        userMayWritePuzzlesForAnyHunt({ hunts: ["hunt-1"], roles: {} }, [
          membersMayEdit,
        ]),
      );
      assert.isFalse(
        userMayWritePuzzlesForAnyHunt({ hunts: ["hunt-2"], roles: {} }, [
          membersMayEdit,
          ownersMayEdit,
        ]),
      );
      assert.isFalse(
        userMayWritePuzzlesForAnyHunt(
          {
            hunts: ["hunt-2"],
            roles: { "hunt-2": ["operator"] },
          },
          [ownersMayEdit],
        ),
      );
    });
  });
});
