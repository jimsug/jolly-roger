import { check } from "meteor/check";
import PuzzleNotifications from "../../lib/models/PuzzleNotifications";
import dismissPuzzleNotification from "../../methods/dismissPuzzleNotification";
import { loggedIn } from "../access";
import defineMethod from "./defineMethod";

defineMethod(dismissPuzzleNotification, {
  access: loggedIn,
  async run({ puzzleNotificationId }) {
    check(this.userId, String);

    await PuzzleNotifications.removeAsync({
      _id: puzzleNotificationId,
      user: this.userId,
    });
  },
});
