import { createHmac, timingSafeEqual } from "node:crypto";
import { Meteor } from "meteor/meteor";
import i18n from "i18next";
import Flags from "../Flags";
import Logger from "../Logger";
import type { BoardDocumentType } from "../lib/models/Documents";
import Documents from "../lib/models/Documents";
import type { HuntType } from "../lib/models/Hunts";
import Puzzles from "../lib/models/Puzzles";
import Settings from "../lib/models/Settings";
import { Url } from "../lib/typedModel/regexes";
import { serverLanguage } from "./lang";
import withLock from "./withLock";

// The board service as a document provider: Jolly Roger asks it to create a
// board for a scope (a hunt, or a puzzle in a hunt) over its HTTP API with
// the shared secret, keeps the board's id and page url as a Document, and
// signs short-lived tokens that say who is looking at the board and what
// they may do. The service verifies the token and applies its own policy
// on top. The board's comments are chat messages here (a hunt board's in its
// hidden whiteboard puzzle, a puzzle's board's in the puzzle's own chat): the
// service reads them over DDP and writes them through the methods in
// boardComments.ts, on behalf of whoever's token it passes along.
//
// A hunt board shows the hunt's puzzles, which the service reads over DDP
// as its own Jolly Roger account (the setting's serviceUserId), a member of
// every hunt (see boardServiceAccount.ts); nothing here touches membership.

export interface BoardScope {
  hunt: string;
  puzzle?: string;
}

export interface BoardClaims {
  v: 1;
  scope: BoardScope;
  user: string;
  name: string;
  // Whether the viewer may edit at all. The service can narrow this (an
  // operators-only board, say) but never widen it.
  mayEdit: boolean;
  // Whether the viewer counts as an operator of the hunt, by assignment or
  // by the hunt's default roles: who may edit under an operators-only policy
  operator: boolean;
  // Whether the viewer is an assigned operator or an admin: who may change
  // the edit policy and lock the layout
  assignedOperator: boolean;
  // Milliseconds since the epoch
  exp: number;
}

export const BOARD_TOKEN_LIFETIME_MS = 5 * 60 * 1000;

export type BoardService = Extract<
  Awaited<ReturnType<typeof Settings.findOneAsync>>,
  { name: "board.service" }
>["value"];

// The configured service, or undefined while the feature is off or unset
export async function boardService(): Promise<BoardService | undefined> {
  if (await Flags.activeAsync("disable.board")) return undefined;
  const setting = await Settings.findOneAsync({ name: "board.service" });
  return setting?.value;
}

export async function requireBoardService(): Promise<BoardService> {
  const service = await boardService();
  if (!service) {
    throw new Meteor.Error(400, "The board service isn't set up");
  }
  return service;
}

const base64url = (bytes: Buffer) => bytes.toString("base64url");

// <base64url(JSON claims)>.<base64url(HMAC-SHA256(that, secret))>, as the
// service verifies it
export function signBoardToken(claims: BoardClaims, secret: string): string {
  const payload = base64url(Buffer.from(JSON.stringify(claims), "utf8"));
  const signature = createHmac("sha256", secret).update(payload).digest();
  return `${payload}.${base64url(signature)}`;
}

// Checks a token this server signed and hasn't expired, allowing the minute
// of grace the service allows a socket past its token's expiry
export const BOARD_TOKEN_GRACE_MS = 60 * 1000;

const badToken = () => new Meteor.Error(401, "Bad board token");

export function verifyBoardToken(
  token: string,
  secret: string,
  now = Date.now(),
): BoardClaims {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) throw badToken();
  const expected = createHmac("sha256", secret).update(payload).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw badToken();
  }
  let claims: BoardClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    throw badToken();
  }
  if (
    claims?.v !== 1 ||
    typeof claims.user !== "string" ||
    typeof claims.scope?.hunt !== "string" ||
    (claims.scope.puzzle !== undefined &&
      typeof claims.scope.puzzle !== "string") ||
    typeof claims.exp !== "number"
  ) {
    throw badToken();
  }
  if (claims.exp + BOARD_TOKEN_GRACE_MS <= now) {
    throw new Meteor.Error(401, "Board token expired");
  }
  return claims;
}

export function boardScope(huntId: string, puzzleId?: string): BoardScope {
  return puzzleId ? { hunt: huntId, puzzle: puzzleId } : { hunt: huntId };
}

// The hunt's board, or the puzzle's when a puzzle is given
export function findBoard(scope: BoardScope) {
  return Documents.findOneAsync({
    hunt: scope.hunt,
    provider: "board",
    puzzle: scope.puzzle ?? { $exists: false },
  });
}

async function serviceRequest(
  service: BoardService,
  method: "POST" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${service.url}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${service.secret}`,
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    Logger.warn("Board service unreachable", { method, path, error });
    throw new Meteor.Error(502, "The board service couldn't be reached");
  }
  return response;
}

// Asks the service for the scope's board. The service hands back the same
// board for the same scope, so asking twice is harmless.
async function createBoard(
  service: BoardService,
  scope: BoardScope,
  chatPuzzle?: string,
): Promise<BoardDocumentType["value"]> {
  const response = await serviceRequest(service, "POST", "/boards", {
    scope,
    ...(chatPuzzle ? { chatPuzzle } : {}),
  });
  if (!response.ok) {
    Logger.warn("Board service refused to create a board", {
      scope,
      status: response.status,
    });
    throw new Meteor.Error(502, "The board service couldn't create the board");
  }
  const answer = (await response.json()) as { id?: unknown; url?: unknown };
  if (
    typeof answer.id !== "string" ||
    answer.id.length === 0 ||
    typeof answer.url !== "string" ||
    !Url.test(answer.url)
  ) {
    throw new Meteor.Error(502, "The board service gave an unusable answer");
  }
  return { id: answer.id, url: answer.url };
}

const whiteboardTitle = () =>
  i18n.t("whiteboard.title", "Whiteboard", { lng: serverLanguage });

// A hunt board's hidden puzzle, for its chat (where its comments live) and
// its call. Inserted directly rather than through addPuzzle, so no document,
// Discord post or "new puzzle" notification comes with it.
function createChatPuzzle(huntId: string, createdBy: string) {
  return Puzzles.insertAsync({
    hunt: huntId,
    title: whiteboardTitle(),
    tags: [],
    answers: [],
    expectedAnswerCount: 0,
    kind: "whiteboard",
    createdBy,
  });
}

// The scope's board document, creating the board (and a hunt board's
// whiteboard puzzle) when there isn't one yet. Returns the document's id.
export async function ensureBoard(
  hunt: Pick<HuntType, "_id">,
  puzzleId: string | undefined,
  createdBy: string,
): Promise<string> {
  const service = await requireBoardService();
  const scope = boardScope(hunt._id, puzzleId);
  const existing = await findBoard(scope);
  if (existing && (puzzleId || existing.value.chatPuzzle)) {
    return existing._id;
  }

  return withLock(`board:${hunt._id}:${puzzleId ?? "hunt"}`, async () => {
    const raced = await findBoard(scope);
    if (raced && (puzzleId || raced.value.chatPuzzle)) return raced._id;
    const chatPuzzle = puzzleId
      ? undefined
      : await createChatPuzzle(hunt._id, createdBy);
    let value: BoardDocumentType["value"];
    try {
      Logger.info(raced ? "Giving a board its chat" : "Creating board", {
        scope,
      });
      // The service hands back the same board for the same scope, taking the
      // chat puzzle onto one made before boards had one
      value = await createBoard(service, scope, chatPuzzle);
    } catch (error) {
      if (chatPuzzle) await Puzzles.removeAsync(chatPuzzle);
      throw error;
    }
    const full = { ...value, ...(chatPuzzle ? { chatPuzzle } : {}) };
    if (raced) {
      await Documents.updateAsync(raced._id, { $set: { value: full } });
      return raced._id;
    }
    return Documents.insertAsync({
      hunt: hunt._id,
      ...(puzzleId ? { puzzle: puzzleId } : {}),
      provider: "board",
      value: full,
    });
  });
}

// The puzzle whose chat holds a board's comments: a puzzle's own, or a hunt
// board's whiteboard puzzle. Undefined for a hunt board without one yet.
export async function boardChatPuzzle(
  scope: BoardScope,
): Promise<string | undefined> {
  if (scope.puzzle) return scope.puzzle;
  return (await findBoard(scope))?.value.chatPuzzle;
}

// Whether a puzzle's chat holds a service board's comments (it's a hunt
// board's whiteboard puzzle, or a puzzle with a board of its own)
export async function isServiceBoardChat(
  huntId: string,
  puzzleId: string,
): Promise<boolean> {
  const board = await Documents.findOneAsync({
    hunt: huntId,
    provider: "board",
    $or: [{ puzzle: puzzleId }, { "value.chatPuzzle": puzzleId }],
  });
  return !!board;
}

// Deletes the board on the service. One the service no longer has counts
// as deleted.
async function deleteBoard(service: BoardService, id: string) {
  const response = await serviceRequest(
    service,
    "DELETE",
    `/boards/${encodeURIComponent(id)}`,
  );
  if (!response.ok && response.status !== 404) {
    Logger.warn("Board service refused to delete a board", {
      id,
      status: response.status,
    });
    throw new Meteor.Error(502, "The board service couldn't delete the board");
  }
}

// Removes the scope's board from the service and from Documents
export async function removeBoard(
  hunt: Pick<HuntType, "_id">,
  puzzleId?: string,
): Promise<void> {
  const service = await requireBoardService();
  const scope = boardScope(hunt._id, puzzleId);
  await withLock(`board:${hunt._id}:${puzzleId ?? "hunt"}`, async () => {
    const board = await findBoard(scope);
    if (!board) return;
    Logger.info("Deleting board", { scope, id: board.value.id });
    await deleteBoard(service, board.value.id);
    await Documents.removeAsync(board._id);
    // The whiteboard puzzle's chat was the board's comments, which go with it
    if (board.value.chatPuzzle) {
      await Puzzles.destroyAsync(board.value.chatPuzzle);
    }
  });
}

// Purging a hunt: every board of the hunt goes from the service. Without a
// service to ask (unset, or the feature off) the rows still go, with the
// purge's collection sweep.
export async function purgeBoards(huntId: string): Promise<void> {
  const service = await boardService();
  if (!service) {
    Logger.info("Skipping board deletion: no board service", { huntId });
    return;
  }
  const boards = await Documents.findAllowingDeleted({
    hunt: huntId,
    provider: "board",
  }).fetchAsync();
  for (const board of boards) {
    Logger.info("Deleting board", { hunt: huntId, id: board.value.id });
    await deleteBoard(service, board.value.id);
    await Documents.removeAsync(board._id);
  }
}
