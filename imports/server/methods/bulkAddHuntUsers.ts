import { Meteor } from "meteor/meteor";
import Logger from "../../Logger";
import bulkAddHuntUsers from "../../methods/bulkAddHuntUsers";
import { huntAction } from "../access";
import addUserToHunt from "../addUserToHunt";
import defineMethod from "./defineMethod";

defineMethod(bulkAddHuntUsers, {
  access: huntAction("bulkInviteUsers"),
  async run({ emails }, { user, hunt }) {
    const errors: { email: string; error: any }[] = [];
    for (const email of emails) {
      try {
        await addUserToHunt({ hunt, email, invitedBy: user._id });
      } catch (error) {
        errors.push({ email, error });
      }
    }

    if (errors.length > 0) {
      const message = errors
        .map(({ email, error }) => {
          const err = error.sanitizedError ?? error;
          // A Meteor.Error is written for whoever made the call. Anything
          // else (a mail server's reply, say) stays in the server's logs.
          if (err instanceof Meteor.Error) {
            return `${email}: ${err}`;
          }
          Logger.warn("Failed to invite a user to a hunt", {
            hunt: hunt._id,
            email,
            error,
          });
          return `${email}: couldn't send the invite`;
        })
        .join("\n");
      throw new Meteor.Error(
        500,
        `Failed to send invites for some emails:\n${message}`,
      );
    }
  },
});
