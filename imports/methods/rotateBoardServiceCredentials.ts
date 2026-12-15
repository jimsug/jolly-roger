import z from "zod";
import { BoardServiceCredentials } from "./configureBoardService";
import TypedMethod from "./TypedMethod";

// Gives the board service's account a new password and hands it back once
export default new TypedMethod(
  "Setup.methods.rotateBoardServiceCredentials",
  z.tuple([]),
  BoardServiceCredentials,
);
