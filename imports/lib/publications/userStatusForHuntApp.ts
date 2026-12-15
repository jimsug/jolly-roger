import z from "zod";
import { PRESENCE_STATUSES } from "../models/UserStatuses";
import TypedPublication from "./TypedPublication";

// Publishes nothing. While it's subscribed, the subscriber's connection counts
// as present in the hunt with the status given (online or away); when it
// stops, the connection is marked offline. HuntApp holds it open for members,
// re-subscribing with the new status as the tab is shown or hidden.
export default new TypedPublication(
  "UserStatuses.publications.forHuntApp",
  z.tuple([
    z.strictObject({
      hunt: z.string(),
      status: z.enum(PRESENCE_STATUSES),
    }),
  ]),
);
