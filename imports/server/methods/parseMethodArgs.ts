import { check, Match } from "meteor/check";
import { Meteor } from "meteor/meteor";
import type { z } from "zod";

// Validates a method's arguments against a zod schema, failing the way a
// `check` does (a 400 that tells the client nothing about the shape). For
// new methods, so moving them onto zod-typed methods later only means
// handing the schema to TypedMethod.
export default function parseMethodArgs<Schema extends z.ZodType>(
  schema: Schema,
  arg: unknown,
): z.infer<Schema> {
  // Tells audit-argument-checks the arguments are being checked (here, by
  // zod), whichever way that goes
  check(arg, Match.Any);
  const result = schema.safeParse(arg);
  if (!result.success) {
    throw new Meteor.Error(400, "Match failed");
  }
  return result.data;
}
