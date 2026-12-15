import z from "zod";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "Users.methods.updateProfile",
  z.tuple([
    z.strictObject({
      displayName: z.string(),
      phoneNumber: z.string().optional(),
      dingwords: z.string().array(),
      // Whether dingwords match word starts rather than only whole words. Only
      // accepted from a logged-in user editing their own profile.
      dingwordsOpenMatch: z.boolean().optional(),
      // Whether the user is hunting remotely. Only accepted from a logged-in
      // user editing their own profile.
      isOffsite: z.boolean().optional(),
      // Whether new whiteboard comments on the cards of puzzles the user is on
      // notify them. Only accepted from a logged-in user editing their own
      // profile.
      boardCommentNotifications: z.boolean().optional(),
      // If provided, identifies the user by enrollment token instead of
      // requiring a logged-in session. This allows updateProfile to be called
      // before Accounts.resetPassword consumes the token, making the
      // enrollment flow resilient to method retries on connection drops.
      enrollmentToken: z.string().optional(),
    }),
  ]),
  z.void(),
);
