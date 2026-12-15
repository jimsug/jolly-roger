import z from "zod";
import TypedMethod from "./TypedMethod";

// The caller's own fork-only profile preferences, each left alone when
// absent. Separate from updateProfile, like setVoiceDingwordSettings, so each
// can save as it changes, and so the enrolment path never sees them.
export default new TypedMethod(
  "Users.methods.setProfilePreferences",
  z.tuple([
    z.strictObject({
      // Whether dingwords match word starts rather than only whole words
      dingwordsOpenMatch: z.boolean().optional(),
      // Whether the user is hunting remotely
      isOffsite: z.boolean().optional(),
      // Whether new whiteboard comments on the cards of puzzles the user is
      // on notify them
      boardCommentNotifications: z.boolean().optional(),
    }),
  ]),
  z.void(),
);
