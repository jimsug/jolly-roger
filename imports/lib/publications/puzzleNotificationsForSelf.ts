import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "PuzzleNotifications.publications.forSelf",
  z.tuple([]),
);
