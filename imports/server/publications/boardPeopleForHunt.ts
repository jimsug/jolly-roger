import { check } from "meteor/check";
import Hunts from "../../lib/models/Hunts";
import MeteorUsers from "../../lib/models/MeteorUsers";
import boardPeopleForHunt from "../../lib/publications/boardPeopleForHunt";
import definePublication from "./definePublication";

const PERSON_FIELDS = {
  displayName: 1,
  discordAccount: 1,
  customAvatar: 1,
} as const;

// The hunt fields the board reads: Hunts adds deleted to every projection
const huntFields = ({
  name,
  allowUnlockablePuzzles,
}: Partial<{ name: string; allowUnlockablePuzzles: boolean }>) =>
  Object.fromEntries(
    Object.entries({ name, allowUnlockablePuzzles }).filter(
      ([, value]) => value !== undefined,
    ),
  );

definePublication(boardPeopleForHunt, {
  validate(arg) {
    check(arg, { huntId: String });
    return arg;
  },

  async run({ huntId }) {
    if (!this.userId) {
      return [];
    }
    // Only the board service, and only for a hunt it's in. Membership is read
    // once, as the other member publications do; the service is in every hunt
    // before it subscribes.
    const self = await MeteorUsers.findOneAsync(this.userId, {
      projection: { serviceAccount: 1, hunts: 1 },
    });
    if (!self?.serviceAccount || !self.hunts?.includes(huntId)) {
      return [];
    }

    const key = (userId: string) => `${huntId}:${userId}`;
    const people = await MeteorUsers.find(
      { hunts: huntId, serviceAccount: { $ne: true } },
      { projection: PERSON_FIELDS },
    ).observeChangesAsync({
      added: (userId, fields) => {
        this.added("board_people", key(userId), {
          hunt: huntId,
          user: userId,
          ...fields,
        });
      },
      changed: (userId, fields) => {
        this.changed("board_people", key(userId), fields);
      },
      removed: (userId) => {
        this.removed("board_people", key(userId));
      },
    });
    const hunt = await Hunts.find(huntId, {
      projection: { name: 1, allowUnlockablePuzzles: 1 },
    }).observeChangesAsync({
      added: (id, fields) => this.added("board_hunts", id, huntFields(fields)),
      changed: (id, fields) => {
        const changed = huntFields(fields);
        if (Object.keys(changed).length > 0) {
          this.changed("board_hunts", id, changed);
        }
      },
      removed: (id) => this.removed("board_hunts", id),
    });
    this.onStop(() => {
      people.stop();
      hunt.stop();
    });
    this.ready();
    return undefined;
  },
});
