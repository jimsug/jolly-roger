import type { Meteor } from "meteor/meteor";
import isAdmin from "../isAdmin";
import type { HuntType } from "../models/Hunts";
import {
  DEFAULT_PERMISSION_LEVELS,
  userHasAssignedRoleForHunt,
  userHasPermissionForAction,
} from "../permission_stubs";
import type { CustomPermissionsType } from "../permissions";

type UserWithRoles = Pick<Meteor.User, "hunts" | "roles">;
type HuntForPermissions = Pick<HuntType, "_id" | "customPermissions">;

// The fork's defaults for hunts without permissions of their own: inviting
// people, one at a time or in bulk, and the invitation link are for hunt
// owners (and admins), not operators. They're laid over upstream's defaults
// when this module loads (the client and server fork entries import it), so
// the hunt form's "Default" means these too.
export const FORK_DEFAULT_PERMISSION_LEVELS = {
  inviteUsers: "hunt_owner",
  bulkInviteUsers: "hunt_owner",
  manageInvitationLink: "hunt_owner",
} as const satisfies Partial<CustomPermissionsType>;

Object.assign(DEFAULT_PERMISSION_LEVELS, FORK_DEFAULT_PERMISSION_LEVELS);

// The fork's operator tools (boards, locked puzzles, comment threads) follow
// whoever may edit the hunt's puzzles.
export function userMayWritePuzzlesForHunt(
  user: UserWithRoles | null | undefined,
  hunt: HuntForPermissions | null | undefined,
): boolean {
  return userHasPermissionForAction(user, hunt, "editPuzzles");
}

// Whether the user may promote and demote operators
export function userMayMakeOperatorForHunt(
  user: UserWithRoles | null | undefined,
  hunt: HuntForPermissions | null | undefined,
): boolean {
  return userHasPermissionForAction(user, hunt, "manageOperators");
}

// Whether guess alerts are on for this user in this hunt until they choose.
// Upstream turns them on for anyone who may operate the guess queue; the fork
// keeps that to admins and assigned operators, so a hunt that lets every
// member operate the queue doesn't send every member every guess.
export function notifiesOfGuessesByDefault(
  user: UserWithRoles | null | undefined,
  hunt: HuntForPermissions | null | undefined,
): boolean {
  if (!user || !hunt) {
    return false;
  }
  return (
    userHasPermissionForAction(user, hunt, "operateGuessQueue") &&
    (isAdmin(user) || userHasAssignedRoleForHunt(user, hunt._id, "operator"))
  );
}

export function userMayConfigureBoard(
  user: Pick<Meteor.User, "roles"> | null | undefined,
): boolean {
  return isAdmin(user);
}

export function userMayConfigureDefaultHuntTags(
  user: Pick<Meteor.User, "roles"> | null | undefined,
): boolean {
  return isAdmin(user);
}

export function userMayConfigureTagSynonyms(
  user: Pick<Meteor.User, "roles"> | null | undefined,
): boolean {
  return isAdmin(user);
}
