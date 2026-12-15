import z from "zod";
import TypedPublication from "./TypedPublication";

// A hunt's members, as the board service shows them (name and avatar), and
// the hunt's name and whether it has unlockable puzzles. Only for the board
// service's account. Each member is a board_people document keyed by hunt
// and user, so a person in two hunts the service follows comes through once
// per hunt.
export default new TypedPublication(
  "BoardService.publications.peopleForHunt",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
    }),
  ]),
);
