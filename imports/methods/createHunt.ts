import z from "zod";
import { EditableHunt } from "../lib/models/Hunts";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "Hunts.methods.create",
  z.tuple([
    EditableHunt.extend({
      // Tag names to create alongside the hunt. When omitted the server creates
      // its default set; an empty list creates none.
      initialTags: z.string().array().optional(),
    }),
  ]),
  z.string(),
);
