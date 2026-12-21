// The fork's history pages read call activity on the client, so the model
// lives in imports/lib/models; upstream's server code still imports it from
// here.

export type { CallActivityType } from "../../lib/models/CallActivities";
export { default } from "../../lib/models/CallActivities";
