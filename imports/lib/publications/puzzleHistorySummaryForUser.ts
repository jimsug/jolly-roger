import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "PuzzleHistorySummary.publications.forUser",
  z.tuple([]),
);
