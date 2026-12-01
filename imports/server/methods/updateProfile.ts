import { check, Match } from "meteor/check";
import { Meteor } from "meteor/meteor";
import Logger from "../../Logger";
import MeteorUsers from "../../lib/models/MeteorUsers";
import updateProfile from "../../methods/updateProfile";
import defineMethod from "./defineMethod";

defineMethod(updateProfile, {
  validate(arg) {
    check(arg, {
      displayName: String,
      phoneNumber: Match.Optional(String),
      dingwords: [String],
      dingwordsOpenMatch: Match.Optional(Boolean),
      isOffsite: Match.Optional(Boolean),
      boardCommentNotifications: Match.Optional(Boolean),
      enrollmentToken: Match.Optional(String),
    });

    return arg;
  },

  async run({
    displayName,
    phoneNumber,
    dingwords,
    dingwordsOpenMatch,
    isOffsite,
    boardCommentNotifications,
    enrollmentToken,
  }) {
    let userId: string;
    if (enrollmentToken) {
      // enrollmentToken is only for the unauthenticated enrollment path.
      // A logged-in user must not be able to use a token to target a
      // different user's profile.
      if (this.userId) {
        throw new Meteor.Error(
          400,
          "Cannot use enrollment token while logged in",
        );
      }
      // The enrollment form only collects the basics; the rest of the
      // profile is edited once logged in.
      if (isOffsite !== undefined) {
        throw new Meteor.Error(
          400,
          "Cannot set hunting location while enrolling",
        );
      }
      if (dingwordsOpenMatch !== undefined) {
        throw new Meteor.Error(
          400,
          "Cannot set dingword matching mode while enrolling",
        );
      }
      if (boardCommentNotifications !== undefined) {
        throw new Meteor.Error(
          400,
          "Cannot set board comment notifications while enrolling",
        );
      }

      // Look up the user by their enrollment token. This supports calling
      // updateProfile before Accounts.resetPassword consumes the token,
      // making enrollment resilient to method retries on connection drops.
      const user = await MeteorUsers.findOneAsync(
        { "services.password.enroll.token": enrollmentToken },
        { projection: { _id: 1 } },
      );
      if (!user) {
        throw new Meteor.Error(403, "Token expired");
      }
      userId = user._id;
    } else {
      check(this.userId, String);
      userId = this.userId;
    }

    if (!displayName || /^\s/.test(displayName)) {
      throw new Meteor.Error(
        400,
        "Display name is required and cannot begin with whitespace",
      );
    }

    const unset = { phoneNumber: phoneNumber ? undefined : 1 } as const;

    Logger.info("Updating profile for user", { displayName });
    await MeteorUsers.updateAsync(userId, {
      $set: {
        displayName,
        phoneNumber,
        dingwords,
        ...(dingwordsOpenMatch === undefined ? {} : { dingwordsOpenMatch }),
        ...(isOffsite === undefined ? {} : { isOffsite }),
        ...(boardCommentNotifications === undefined
          ? {}
          : { boardCommentNotifications }),
      },
      $unset: unset,
    });
  },
});
