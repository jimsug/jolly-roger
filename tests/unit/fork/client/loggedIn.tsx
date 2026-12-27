import { Meteor } from "meteor/meteor";
import sinon from "sinon";

// Logged-in UI reads the user from AuthenticatedPage's MeteorUserProvider:
// stub the user in a beforeEach (sinon.restore() undoes it), and pass
// LoggedIn as render's or renderHook's wrapper
export function stubMeteorUser(_id = "self") {
  sinon.stub(Meteor, "user").returns({ _id });
}

export { MeteorUserProvider as LoggedIn } from "../../../../imports/client/hooks/useMeteorUser";
