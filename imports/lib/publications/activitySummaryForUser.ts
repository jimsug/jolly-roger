import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "ActivitySummary.publications.forUser",
  z.tuple([]),
);
