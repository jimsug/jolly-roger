import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "MeteorUsers.publications.invitedAll",
  z.tuple([]),
);
