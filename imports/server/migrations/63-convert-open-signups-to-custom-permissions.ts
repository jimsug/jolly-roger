import Hunts from "../../lib/models/Hunts";
import Migrations from "./Migrations";

// The fork's defaults at the time of this migration: inviting and the
// invitation link are for hunt owners (and admins), not operators.
const DEFAULT_PERMISSION_LEVELS_FOR_MIGRATION = {
  inviteUsers: "hunt_owner",
  bulkInviteUsers: "hunt_owner",
  manageOperators: "operator",
  manageInvitationLink: "hunt_owner",
  editPuzzles: "operator",
  deletePuzzles: "operator",
  operateGuessQueue: "operator",
  sendAnnouncements: "operator",
  purgeHunt: "hunt_owner",
} as const;

Migrations.add({
  version: 63,
  name: "Convert Hunts to custom permissions",
  async up() {
    for await (const hunt of Hunts.findAllowingDeleted({})) {
      if ((hunt as any).openSignups !== undefined) {
        // We wish to unset the deprecated openSignups field on all Hunts.
        // If openSignups was true, we should set up custom permissions where members may invite users, one at a time or in bulk.
        // If openSignups was false, we can use default permissions.
        if ((hunt as any).openSignups) {
          // openSignups true lets members invite, in bulk too (as the fork's openSignups did)
          await Hunts.collection.rawCollection().updateOne(
            { _id: hunt._id },
            {
              $set: {
                customPermissions: {
                  ...DEFAULT_PERMISSION_LEVELS_FOR_MIGRATION,
                  inviteUsers: "member" as const,
                  bulkInviteUsers: "member" as const,
                },
              },
              $unset: { openSignups: "" },
            },
            {
              bypassDocumentValidation: true,
            },
          );
        } else {
          // openSignups false is the default permission set, so we don't need to
          // set any customPermissions, just clear the deprecated openSignups
          await Hunts.collection
            .rawCollection()
            .updateOne(
              { _id: hunt._id },
              { $unset: { openSignups: "" } },
              { bypassDocumentValidation: true },
            );
        }
      }
    }
  },
});
