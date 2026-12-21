import { MongoInternals } from "meteor/mongo";
import { logger as defaultLogger } from "../../../Logger";
import type { MigrationControl } from "../../MigrationRegistry";
import Migrations from "../../migrations/Migrations";
import { FORK_MIGRATIONS_COLLECTION } from "./ForkMigrations";

const logger = defaultLogger.child({ label: "migrations" });

// Until December 2026 the fork's migrations shared upstream's numbering: 54 to
// 61 were the fork's own, and upstream's 54 and 55 ran as 62 and 63. Upstream
// had 55 migrations when the numbering was split.
export const UPSTREAM_VERSION_AT_SPLIT = 55;
const FIRST_FORK_VERSION = 54;
const LAST_FORK_VERSION = 61;

// What a shared version means in each registry's own numbering
export function splitVersion(shared: number): {
  upstream: number;
  fork: number;
} {
  if (shared < FIRST_FORK_VERSION) {
    return { upstream: shared, fork: 0 };
  }
  return {
    upstream:
      FIRST_FORK_VERSION -
      1 +
      Math.max(0, Math.min(shared - LAST_FORK_VERSION, 2)),
    fork: Math.min(shared, LAST_FORK_VERSION) - (FIRST_FORK_VERSION - 1),
  };
}

type SplitControl = MigrationControl & { splitFrom?: number };

// Upstream's registry keeps its collection to itself, so both control records
// are read and written through the driver
const controls = (name: string) =>
  MongoInternals.defaultRemoteCollectionDriver().mongo.db.collection<SplitControl>(
    name,
  );
const upstreamControls = () => controls("migrations");
const forkControls = () => controls(FORK_MIGRATIONS_COLLECTION);

const forkControl = () => forkControls().findOne({ _id: "control" });

// A database from before the split has no fork control record and an upstream
// version past anything upstream had then. This splits it, once: the fork's
// record starts at however many of its migrations had run, and upstream's
// drops back to upstream's own count. It has to run before upstream's
// migrations do (see ./index), since afterwards a fresh database looks the
// same. The fork's record is written first and remembers the shared version,
// so if the server stops between the two writes the next start finishes the
// job rather than rerunning the fork's migrations.
export default async function splitSharedNumbering(): Promise<void> {
  const existing = await forkControl();
  if (existing && existing.splitFrom === undefined) {
    return;
  }

  const shared = await Migrations.getVersion();
  if (existing) {
    if (shared === existing.splitFrom) {
      await setUpstreamVersion(shared, splitVersion(shared).upstream);
    } else {
      await clearSplitMarker();
    }
    return;
  }
  if (shared <= UPSTREAM_VERSION_AT_SPLIT) {
    return;
  }

  const { upstream, fork } = splitVersion(shared);
  logger.info("Splitting the fork's migrations from upstream's", {
    shared,
    upstream,
    fork,
  });
  await forkControls().insertOne({
    _id: "control",
    version: fork,
    locked: false,
    splitFrom: shared,
  });
  await setUpstreamVersion(shared, upstream);
}

async function setUpstreamVersion(from: number, to: number) {
  const control = await Migrations.lock();
  if (!control) {
    throw new Error("Couldn't lock migrations to split the fork's numbering");
  }
  try {
    await upstreamControls().updateOne(
      { _id: "control", locked: true, version: from },
      { $set: { version: to } },
    );
  } finally {
    await Migrations.unlock();
  }
  await clearSplitMarker();
}

async function clearSplitMarker() {
  await forkControls().updateOne(
    { _id: "control" },
    { $unset: { splitFrom: "" } },
  );
}
