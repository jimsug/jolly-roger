import z from "zod";
import { GuessStates } from "../lib/models/Guesses";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "Guesses.methods.setState",
  z.tuple([
    z.strictObject({
      guessId: z.string(),
      state: GuessStates,
      additionalNotes: z.string().optional(),
      // Only with state "correct": the answer as HQ actually accepted it, when
      // it differs from what was submitted.
      correctAnswer: z.string().optional(),
    }),
  ]),
  z.void(),
);
