import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import { assert } from "chai";
import { GLOBAL_SCOPE } from "../../../../imports/lib/isAdmin";
import purgeHunt from "../../../../imports/lib/jobs/purgeHunt";
import ChatMessages from "../../../../imports/lib/models/ChatMessages";
import Documents from "../../../../imports/lib/models/Documents";
import FeatureFlags from "../../../../imports/lib/models/FeatureFlags";
import Hunts from "../../../../imports/lib/models/Hunts";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import Settings from "../../../../imports/lib/models/Settings";
import {
  addUserToRole,
  DEFAULT_PERMISSION_LEVELS,
} from "../../../../imports/lib/permission_stubs";
import boardToken from "../../../../imports/methods/boardToken";
import deleteBoard from "../../../../imports/methods/deleteBoard";
import destroyPuzzle from "../../../../imports/methods/destroyPuzzle";
import ensureBoard from "../../../../imports/methods/ensureBoard";
import undestroyPuzzle from "../../../../imports/methods/undestroyPuzzle";
import {
  BOARD_TOKEN_LIFETIME_MS,
  type BoardClaims,
} from "../../../../imports/server/board";
import asUser from "../../../lib/asUser";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";
import runJob from "../../../lib/runJob";

const SECRET = "a shared secret at least thirty-two characters long";

// The service's side of the token, as hunt-board's server/token.ts has it:
// the signature is checked before the claims are looked at.
function verifyToken(token: string, secret: string, now = Date.now()) {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("Malformed token");
  }
  const [payload, signature] = parts;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new Error("Bad token signature");
  }
  const claims = JSON.parse(
    Buffer.from(payload, "base64url").toString("utf8"),
  ) as BoardClaims;
  if (claims.v !== 1) throw new Error("Unsupported token version");
  if (claims.exp <= now) throw new Error("Token expired");
  if (claims.exp > now + 5 * 60 * 1000) {
    throw new Error("Token expiry too far ahead");
  }
  return claims;
}

interface Request {
  method: string;
  url: string;
  authorization: string | undefined;
  body: unknown;
  // The hunts the service account was in when the request arrived
  serviceHunts: string[];
}

describe("boards", function () {
  this.timeout(30000);

  let operator: string;
  let member: string;
  let outsider: string;
  let admin: string;
  let serviceUser: string;
  let huntId: string;
  let puzzleId: string;
  // Stands in for the board service, answering POST /boards with a board
  // named after the scope and recording every request
  let server: Server;
  let requests: Request[];
  let base: string;
  // What the stub answers a DELETE with
  let deleteStatus: number;

  before(async function () {
    server = createServer((req: IncomingMessage, res: ServerResponse) => {
      let raw = "";
      req.on("data", (chunk: Buffer) => {
        raw += chunk.toString("utf8");
      });
      req.on("end", () => {
        void MeteorUsers.findOneAsync(serviceUser).then((account) => {
          requests.push({
            method: req.method ?? "",
            url: req.url ?? "",
            authorization: req.headers.authorization,
            body: raw ? JSON.parse(raw) : undefined,
            serviceHunts: account?.hunts ?? [],
          });
          if (req.headers.authorization !== `Bearer ${SECRET}`) {
            res.statusCode = 401;
            res.end(JSON.stringify({ error: "Unauthorized" }));
            return;
          }
          if (req.method === "POST" && req.url === "/boards") {
            const { scope } = JSON.parse(raw) as {
              scope: { hunt: string; puzzle?: string };
            };
            const id = scope.puzzle ? `p${scope.puzzle}` : `h${scope.hunt}`;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ id, url: `${base}/boards/${id}` }));
            return;
          }
          if (req.method === "DELETE" && req.url?.startsWith("/boards/")) {
            res.statusCode = deleteStatus;
            res.end();
            return;
          }
          res.statusCode = 404;
          res.end(JSON.stringify({ error: "Not found" }));
        });
      });
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async function () {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  });

  beforeEach(async function () {
    await resetDatabase("boards");
    requests = [];
    deleteStatus = 204;
    const user = (email: string) =>
      Accounts.createUserAsync({ email, password: "password" });
    operator = await user("operator@example.com");
    member = await user("member@example.com");
    outsider = await user("outsider@example.com");
    admin = await user("admin@example.com");
    serviceUser = await user("board@example.com");
    await MeteorUsers.updateAsync(admin, {
      $set: { roles: { [GLOBAL_SCOPE]: ["admin"] } },
    });
    await MeteorUsers.updateAsync(member, { $set: { displayName: "Member" } });
    huntId = await createTestHunt(admin);
    // The service account is in the hunt as saving the setting would have
    // put it; nothing in here is expected to change that
    await MeteorUsers.updateAsync(
      { _id: { $in: [operator, member, serviceUser] } },
      { $set: { hunts: [huntId] } },
      { multi: true },
    );
    await addUserToRole(operator, huntId, "operator");
    puzzleId = await asUser(operator, () =>
      Puzzles.insertAsync({
        hunt: huntId,
        title: "A puzzle",
        tags: [],
        answers: [],
        expectedAnswerCount: 1,
      }),
    );
    await asUser(admin, () =>
      Settings.insertAsync({
        name: "board.service",
        value: { url: base, secret: SECRET, serviceUserId: serviceUser },
      }),
    );
  });

  // A board document's whiteboard puzzle (only board documents have one)
  const chatPuzzleOf = async (id: string) =>
    (
      (await Documents.findOneAsync(id))?.value as
        | { chatPuzzle?: string }
        | undefined
    )?.chatPuzzle;
  const ensure = (userId: string, puzzle?: string) =>
    asUser(userId, () =>
      ensureBoard.callPromise({
        huntId,
        ...(puzzle ? { puzzleId: puzzle } : {}),
      }),
    );
  const token = (userId: string, puzzle?: string) =>
    asUser(userId, () =>
      boardToken.callPromise({
        huntId,
        ...(puzzle ? { puzzleId: puzzle } : {}),
      }),
    );

  describe("ensureBoard", function () {
    it("creates the hunt's board once and hands back the same document after that", async function () {
      const first = await ensure(operator);
      const doc = await Documents.findOneAsync(first);
      assert.equal(doc?.provider, "board");
      assert.equal(doc?.hunt, huntId);
      assert.isUndefined(doc?.puzzle);
      const chatPuzzle = (doc?.value as { chatPuzzle?: string } | undefined)
        ?.chatPuzzle;
      assert.isString(chatPuzzle);
      assert.deepEqual(doc?.value, {
        id: `h${huntId}`,
        url: `${base}/boards/h${huntId}`,
        chatPuzzle,
      });
      // The board's whiteboard puzzle: hidden, for its chat and call
      const puzzle = await Puzzles.findOneAsync(chatPuzzle);
      assert.equal(puzzle?.kind, "whiteboard");
      assert.equal(puzzle?.hunt, huntId);

      const again = await ensure(admin);
      assert.equal(again, first);
      assert.lengthOf(requests, 1);
      assert.deepEqual(requests[0], {
        method: "POST",
        url: "/boards",
        authorization: `Bearer ${SECRET}`,
        body: { scope: { hunt: huntId }, chatPuzzle },
        serviceHunts: [huntId],
      });
    });

    it("gives a board made before boards had chat a whiteboard puzzle when it's next opened", async function () {
      const id = await asUser(admin, () =>
        Documents.insertAsync({
          hunt: huntId,
          provider: "board",
          value: { id: `h${huntId}`, url: `${base}/boards/h${huntId}` },
        }),
      );
      await token(member);
      const chatPuzzle = await chatPuzzleOf(id);
      assert.isString(chatPuzzle);
      assert.equal(
        (await Puzzles.findOneAsync(chatPuzzle))?.kind,
        "whiteboard",
      );
      assert.deepEqual(requests.at(-1)?.body, {
        scope: { hunt: huntId },
        chatPuzzle,
      });
      // Only once
      await token(member);
      assert.lengthOf(requests, 1);
    });

    it("doesn't give a puzzle's board a whiteboard puzzle", async function () {
      const id = await ensure(operator, puzzleId);
      assert.isUndefined(await chatPuzzleOf(id));
    });

    it("leaves the service account's membership and roles alone", async function () {
      const account = async () =>
        (await MeteorUsers.findOneAsync(serviceUser))!;
      await ensure(operator);
      await ensure(operator, puzzleId);
      await Settings.updateAsync(
        { name: "board.service" },
        { $set: { "value.url": `${base}/nowhere` } },
      );
      // A refusal has nothing to undo either
      const other = await createTestHunt(admin);
      await assert.isRejected(
        asUser(admin, () => ensureBoard.callPromise({ huntId: other })),
        Meteor.Error,
      );
      assert.deepEqual((await account()).hunts, [huntId]);
      assert.isUndefined((await account()).roles);
    });

    it("gives a puzzle its own board", async function () {
      const huntBoard = await ensure(operator);
      const puzzleBoard = await ensure(operator, puzzleId);
      assert.notEqual(puzzleBoard, huntBoard);
      const doc = await Documents.findOneAsync(puzzleBoard);
      assert.equal(doc?.puzzle, puzzleId);
      assert.deepEqual(requests[1]?.body, {
        scope: { hunt: huntId, puzzle: puzzleId },
      });
      // A puzzle board doesn't stand in for the hunt's
      assert.equal(await ensure(operator), huntBoard);
      assert.lengthOf(requests, 2);
    });

    it("tells the puzzle's chat when a puzzle gets a board, once", async function () {
      await MeteorUsers.updateAsync(operator, {
        $set: { displayName: "Olive" },
      });
      await ensure(operator, puzzleId);
      await ensure(admin, puzzleId);
      const said = await ChatMessages.find({ puzzle: puzzleId }).fetchAsync();
      assert.lengthOf(said, 1);
      assert.isUndefined(said[0]?.sender);
      assert.match(
        JSON.stringify(said[0]?.content),
        /Olive added a board to this puzzle/,
      );
      // The hunt's board says nothing in any puzzle's chat
      await ensure(operator);
      assert.lengthOf(
        await ChatMessages.find({ puzzle: puzzleId }).fetchAsync(),
        1,
      );
    });

    it("won't give the hunt board's whiteboard puzzle a board of its own", async function () {
      const id = await ensure(operator);
      const chatPuzzle = (await chatPuzzleOf(id))!;
      await assert.isRejected(ensure(operator, chatPuzzle), /isn't a puzzle/);
      assert.lengthOf(requests, 1);
    });

    it("is for operators and admins, not members or outsiders", async function () {
      await assert.isRejected(ensure(member), /operator/);
      await assert.isRejected(ensure(outsider), /operator/);
      assert.lengthOf(requests, 0);
      assert.isUndefined(
        await Documents.findOneAsync({ hunt: huntId, provider: "board" }),
      );
    });

    it("refuses an archived hunt, a puzzle from another hunt, and an unknown hunt", async function () {
      await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
      await assert.isRejected(ensure(operator), /archived/);
      await Hunts.updateAsync(huntId, { $set: { isArchived: false } });
      await assert.isRejected(ensure(operator, "elsewhere"), /puzzle/);
      await assert.isRejected(
        asUser(admin, () => ensureBoard.callPromise({ huntId: "nowhere" })),
        /hunt/,
      );
      assert.lengthOf(requests, 0);
    });

    it("needs the service to be set up and the feature on", async function () {
      await asUser(admin, () =>
        FeatureFlags.insertAsync({ name: "disable.board", type: "on" }),
      );
      await assert.isRejected(ensure(operator), /set up/);
      await FeatureFlags.removeAsync({ name: "disable.board" });
      await Settings.removeAsync({ name: "board.service" });
      await assert.isRejected(ensure(operator), /set up/);
      assert.lengthOf(requests, 0);
    });

    it("passes on a refusal or an unusable answer from the service without storing anything", async function () {
      await Settings.updateAsync(
        { name: "board.service" },
        { $set: { "value.secret": "a different secret, so the stub refuses" } },
      );
      await assert.isRejected(ensure(operator), Meteor.Error);
      await Settings.updateAsync(
        { name: "board.service" },
        { $set: { "value.url": `${base}/nowhere` } },
      );
      await assert.isRejected(ensure(operator), Meteor.Error);
      assert.isUndefined(
        await Documents.findOneAsync({ hunt: huntId, provider: "board" }),
      );
    });
  });

  describe("deleteBoard", function () {
    const remove = (userId: string, puzzle?: string) =>
      asUser(userId, () =>
        deleteBoard.callPromise({
          huntId,
          ...(puzzle ? { puzzleId: puzzle } : {}),
        }),
      );
    const serviceHunts = async () =>
      (await MeteorUsers.findOneAsync(serviceUser))?.hunts ?? [];

    it("deletes the board on the service and drops the document, leaving the service account in the hunt", async function () {
      const id = await ensure(operator);
      const chatPuzzle = await chatPuzzleOf(id);
      const puzzleBoard = await ensure(operator, puzzleId);
      await remove(operator);
      assert.isUndefined(await Documents.findOneAsync(id));
      // Its comments were in its whiteboard puzzle's chat, which goes too
      assert.isUndefined(await Puzzles.findOneAsync(chatPuzzle));
      assert.deepEqual(requests[2], {
        method: "DELETE",
        url: `/boards/h${huntId}`,
        authorization: `Bearer ${SECRET}`,
        body: undefined,
        serviceHunts: [huntId],
      });
      // A puzzle's board only goes with its puzzle
      await assert.isRejected(
        remove(operator, puzzleId),
        /deleted with the puzzle/,
      );
      assert.isDefined(await Documents.findOneAsync(puzzleBoard));
      assert.deepEqual(await serviceHunts(), [huntId]);
      // Nothing left to delete is fine
      await remove(operator);
      assert.lengthOf(requests, 3);
    });

    it("takes a puzzle's board away with the puzzle, and brings it back with it", async function () {
      const puzzleBoard = await ensure(operator, puzzleId);
      await asUser(operator, () =>
        destroyPuzzle.callPromise({ puzzleId, copySheetsToReplacement: false }),
      );
      assert.isUndefined(await Documents.findOneAsync(puzzleBoard));
      assert.isDefined(await Documents.findOneDeletedAsync(puzzleBoard));
      await asUser(operator, () => undestroyPuzzle.callPromise({ puzzleId }));
      assert.isDefined(await Documents.findOneAsync(puzzleBoard));
      // Nothing was asked of the service: the board was there all along
      assert.lengthOf(requests, 1);
    });

    it("keeps the document when the service won't delete", async function () {
      const id = await ensure(operator);
      deleteStatus = 500;
      await assert.isRejected(remove(operator), /delete/);
      assert.isDefined(await Documents.findOneAsync(id));
      // A board the service has already lost is gone as far as we're
      // concerned
      deleteStatus = 404;
      await remove(operator);
      assert.isUndefined(await Documents.findOneAsync(id));
      assert.deepEqual(await serviceHunts(), [huntId]);
    });

    it("is for operators and admins, and not on an archived hunt", async function () {
      const id = await ensure(operator);
      await assert.isRejected(remove(member), /operator/);
      await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
      await assert.isRejected(remove(admin), /archived/);
      assert.isDefined(await Documents.findOneAsync(id));
      assert.lengthOf(requests, 1);
    });
  });

  describe("purging the hunt", function () {
    it("deletes every board on the service", async function () {
      await ensure(operator);
      await ensure(operator, puzzleId);
      await runJob(purgeHunt, { huntId }, { userId: admin });
      const deletes = requests.filter((r) => r.method === "DELETE");
      assert.sameMembers(
        deletes.map((r) => r.url),
        [`/boards/h${huntId}`, `/boards/p${puzzleId}`],
      );
      assert.isEmpty(
        await Documents.findAllowingDeleted({ hunt: huntId }).fetchAsync(),
      );
      // Purging leaves users as they are, the service account included
      assert.deepEqual((await MeteorUsers.findOneAsync(serviceUser))?.hunts, [
        huntId,
      ]);
    });

    it("still clears the rows when there's no service to ask", async function () {
      await ensure(operator);
      await Settings.removeAsync({ name: "board.service" });
      await runJob(purgeHunt, { huntId }, { userId: admin });
      assert.isEmpty(
        await Documents.findAllowingDeleted({ hunt: huntId }).fetchAsync(),
      );
      assert.lengthOf(requests, 1);
    });
  });

  describe("boardToken", function () {
    it("signs the member's claims the way the service checks them", async function () {
      const before = Date.now();
      const claims = verifyToken(await token(member), SECRET);
      assert.deepEqual(claims, {
        v: 1,
        scope: { hunt: huntId },
        user: member,
        name: "Member",
        mayEdit: true,
        operator: false,
        assignedOperator: false,
        exp: claims.exp,
      });
      assert.isAtLeast(claims.exp, before + BOARD_TOKEN_LIFETIME_MS);
      assert.isAtMost(claims.exp, Date.now() + BOARD_TOKEN_LIFETIME_MS);
    });

    it("marks operators, names a puzzle's scope, and falls back to the email for a name", async function () {
      const claims = verifyToken(await token(operator, puzzleId), SECRET);
      assert.isTrue(claims.operator);
      assert.isTrue(claims.assignedOperator);
      assert.deepEqual(claims.scope, { hunt: huntId, puzzle: puzzleId });
      assert.equal(claims.name, "operator@example.com");
    });

    it("counts a member the hunt lets edit puzzles as an operator but not an assigned one", async function () {
      await Hunts.updateAsync(huntId, {
        $set: {
          customPermissions: {
            ...DEFAULT_PERMISSION_LEVELS,
            editPuzzles: "member",
          },
        },
      });
      const claims = verifyToken(await token(member), SECRET);
      assert.isTrue(claims.operator);
      assert.isFalse(claims.assignedOperator);
    });

    it("counts an admin member as both", async function () {
      await MeteorUsers.updateAsync(admin, { $set: { hunts: [huntId] } });
      const claims = verifyToken(await token(admin), SECRET);
      assert.isTrue(claims.operator);
      assert.isTrue(claims.assignedOperator);
    });

    it("has the token expire, and refuse another secret", async function () {
      const minted = await token(member);
      assert.throws(
        () => verifyToken(minted, SECRET, Date.now() + BOARD_TOKEN_LIFETIME_MS),
        /expired/,
      );
      assert.throws(() => verifyToken(minted, "not the secret"), /signature/);
      const [payload, signature] = minted.split(".");
      const tampered = Buffer.from(
        JSON.stringify({
          ...(JSON.parse(
            Buffer.from(payload!, "base64url").toString("utf8"),
          ) as BoardClaims),
          operator: true,
        }),
      ).toString("base64url");
      assert.throws(
        () => verifyToken(`${tampered}.${signature}`, SECRET),
        /signature/,
      );
    });

    it("takes editing away once the hunt is archived", async function () {
      await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
      const claims = verifyToken(await token(operator), SECRET);
      assert.isFalse(claims.mayEdit);
      assert.isTrue(claims.operator);
    });

    it("is for members only, admins included", async function () {
      await assert.isRejected(token(outsider), /member/);
      await assert.isRejected(token(admin), /member/);
      await assert.isRejected(token(member, "elsewhere"), /puzzle/);
    });

    it("needs the service to be set up and the feature on", async function () {
      await asUser(admin, () =>
        FeatureFlags.insertAsync({ name: "disable.board", type: "on" }),
      );
      await assert.isRejected(token(member), /set up/);
      await FeatureFlags.removeAsync({ name: "disable.board" });
      await Settings.removeAsync({ name: "board.service" });
      await assert.isRejected(token(member), /set up/);
    });
  });
});
