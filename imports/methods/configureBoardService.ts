import z from "zod";
import TypedMethod from "./TypedMethod";

// The service account's login, handed back the one time it's made (or its
// password rotated); Jolly Roger keeps only the hash.
export const BoardServiceCredentials = z.object({
  email: z.string(),
  password: z.string(),
});
export type BoardServiceCredentials = z.infer<typeof BoardServiceCredentials>;

// Leave secret out to keep the one already stored. Returns the service
// account's credentials when this save created the account, else nothing.
export default new TypedMethod(
  "Setup.methods.configureBoardService",
  z.tuple([
    z.strictObject({
      url: z.string(),
      secret: z.string().optional(),
    }),
  ]),
  BoardServiceCredentials.optional(),
);
