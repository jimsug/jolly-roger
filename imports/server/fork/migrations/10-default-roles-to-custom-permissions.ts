import Hunts from "../../../lib/models/Hunts";
import type {
  ConfigurableAction,
  ConfiguredPermissionLevel,
  CustomPermissionsType,
} from "../../../lib/permissions";
import { permissionLevelsAllowedForAction } from "../../../lib/permissions";
import ForkMigrations from "./ForkMigrations";

// The permission levels hunts without their own had when this migration was
// written: upstream's, with inviting and the invitation link for hunt owners
export const PERMISSIONS_AT_MIGRATION: CustomPermissionsType = {
  inviteUsers: "hunt_owner",
  bulkInviteUsers: "hunt_owner",
  manageOperators: "operator",
  manageInvitationLink: "hunt_owner",
  editPuzzles: "operator",
  deletePuzzles: "operator",
  operateGuessQueue: "operator",
  sendAnnouncements: "operator",
  purgeHunt: "hunt_owner",
};

// A hunt that made every member an operator by default let members do
// anything an operator could, except manage operators. Its permissions now
// say that directly, as far as they can: members can never be allowed to
// manage operators or purge the hunt.
export function permissionsForEveryoneOperates(
  permissions: CustomPermissionsType,
): CustomPermissionsType {
  const result: Record<string, ConfiguredPermissionLevel> = {
    ...permissions,
  };
  for (const [action, level] of Object.entries(permissions)) {
    if (
      level === "operator" &&
      permissionLevelsAllowedForAction(action as ConfigurableAction).includes(
        "member",
      )
    ) {
      result[action] = "member";
    }
  }
  return result as CustomPermissionsType;
}

// Hunts could make every member an operator (defaultRoles). Upstream's
// per-hunt permissions do the same job, so a hunt that did gets permissions
// saying so, and the field goes from every hunt, deleted ones too.
export async function convertDefaultRoles() {
  const hunts = Hunts.collection.rawCollection();
  for await (const hunt of hunts.find(
    { defaultRoles: { $exists: true } },
    { projection: { defaultRoles: 1, customPermissions: 1 } },
  )) {
    const { defaultRoles, customPermissions } = hunt as {
      defaultRoles?: string[];
      customPermissions?: CustomPermissionsType;
    };
    await hunts.updateOne(
      { _id: hunt._id },
      {
        ...(defaultRoles?.includes("operator")
          ? {
              $set: {
                customPermissions: permissionsForEveryoneOperates(
                  customPermissions ?? PERMISSIONS_AT_MIGRATION,
                ),
              },
            }
          : {}),
        $unset: { defaultRoles: "" },
      },
      { bypassDocumentValidation: true },
    );
  }
}

ForkMigrations.add({
  version: 10,
  name: "Turn hunts' default roles into custom permissions",
  up: convertDefaultRoles,
});
