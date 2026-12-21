import { check, Match } from "meteor/check";
import { Meteor } from "meteor/meteor";
import bodyParser from "body-parser";
import express from "express";
import Hunts from "../../../lib/models/Hunts";
import MeteorUsers from "../../../lib/models/MeteorUsers";
import Puzzles from "../../../lib/models/Puzzles";
import expressAsyncWrapper from "../../expressAsyncWrapper";

// The fork's API routes for hunts, used by the browser extension. Mounted
// under /hunts after the API key check (see ../../api).
const forkHunts = express.Router();
forkHunts.use(bodyParser.json());

// Returns the hunt if it exists and the API key's user is a member of it;
// otherwise answers the request itself and returns undefined.
const huntForMember = async (huntId: string, res: express.Response) => {
  const hunt = await Hunts.findOneAsync(huntId);
  if (!hunt) {
    res.sendStatus(404);
    return undefined;
  }

  const userId = Meteor.userId();
  check(userId, String);
  const user = await MeteorUsers.findOneAsync({ _id: userId });
  if (!user) {
    // Should never happen if the API key passed authentication.
    res.sendStatus(500);
    return undefined;
  }
  if (!user.hunts?.includes(huntId)) {
    res.sendStatus(403);
    return undefined;
  }

  return hunt;
};

const puzzlePageUrl = (huntId: string, puzzleId: string) =>
  Meteor.absoluteUrl(`hunts/${huntId}/puzzles/${puzzleId}`);

// GET /hunts/:huntId/puzzles?url=... - find the hunt's puzzles with this URL
forkHunts.get(
  "/:huntId/puzzles",
  expressAsyncWrapper(async (req, res) => {
    check(req.params.huntId, String);
    const { url } = req.query;
    if (typeof url !== "string" || url === "") {
      res.sendStatus(400);
      return;
    }

    const hunt = await huntForMember(req.params.huntId, res);
    if (!hunt) {
      return;
    }

    const puzzles = await Puzzles.find(
      { hunt: hunt._id, url },
      { projection: { hunt: 1 } },
    ).mapAsync((puzzle) => ({
      _id: puzzle._id,
      jollyRogerUrl: puzzlePageUrl(puzzle.hunt, puzzle._id),
    }));
    res.json({
      puzzles,
    });
  }),
);

// POST /hunts/:huntId/puzzles/bulk-check - map each of the given URLs that
// already has a puzzle in the hunt to that puzzle's page
forkHunts.post(
  "/:huntId/puzzles/bulk-check",
  expressAsyncWrapper(async (req, res) => {
    check(req.params.huntId, String);
    if (!Match.test(req.body, { urls: [String] })) {
      res.sendStatus(400);
      return;
    }
    const { urls } = req.body;

    const hunt = await huntForMember(req.params.huntId, res);
    if (!hunt) {
      return;
    }

    const existing = new Map<string, string>();
    await Puzzles.find(
      { hunt: hunt._id, url: { $in: urls } },
      { projection: { url: 1 } },
    ).forEachAsync((puzzle) => {
      if (puzzle.url) {
        existing.set(puzzle.url, puzzlePageUrl(hunt._id, puzzle._id));
      }
    });
    res.json({
      existing: Object.fromEntries(existing),
    });
  }),
);

export default forkHunts;
