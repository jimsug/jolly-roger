import type { Subscription } from "meteor/meteor";
import { Meteor } from "meteor/meteor";

// How long the presence publications hold changes before sending them
export const PRESENCE_BATCH_MS = 1000;

type Fields = Record<string, unknown>;

// What a document needs at the next flush, given what the client has now
type PendingChange =
  // The client doesn't have it: add it whole
  | { op: "added"; fields: Fields }
  // The client has it: these fields changed (undefined clears one)
  | { op: "changed"; fields: Fields }
  // The client has it, and it's gone
  | { op: "removed" }
  // The client has a copy that has since been removed and added again. Which
  // fields that copy has isn't kept here, so it goes out as a remove and an
  // add.
  | { op: "readded"; fields: Fields };

// Folds changed fields into a document that will go out whole, where a field
// changed to undefined is just a field it doesn't have
function mergeInto(target: Fields, fields: Fields) {
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) {
      delete target[key];
    } else {
      target[key] = value;
    }
  }
}

// Sits between a publication and its subscription and holds what the
// publication sends after ready(), passing it on at most once per interval
// with each document's changes folded together. Ten arrivals on a puzzle in a
// second reach a viewer as one changed count, and someone passing through
// (added, then removed) as nothing. The client ends up with what it would
// have had; only the timing changes. Before ready() everything goes straight
// through, so the first snapshot isn't held up.
//
// Fields are kept by reference until the flush, so callers mustn't mutate
// them afterwards (observe callbacks and the presence publications don't).
export default class BatchedPublisher {
  sub: Subscription;

  intervalMs: number;

  pending: Map<string /* collection */, Map<string /* id */, PendingChange>> =
    new Map();

  timer: number | undefined;

  batching = false;

  stopped = false;

  constructor(sub: Subscription, intervalMs = PRESENCE_BATCH_MS) {
    this.sub = sub;
    this.intervalMs = intervalMs;
    sub.onStop(() => {
      this.stopped = true;
      this.pending.clear();
      if (this.timer !== undefined) {
        Meteor.clearTimeout(this.timer);
        this.timer = undefined;
      }
    });
  }

  ready() {
    this.sub.ready();
    this.batching = true;
  }

  added(collection: string, id: string, fields: Fields) {
    if (!this.batching) {
      this.sub.added(collection, id, fields);
      return;
    }
    if (this.stopped) return;

    const docs = this.docs(collection);
    const pending = docs.get(id);
    if (!pending) {
      docs.set(id, { op: "added", fields: { ...fields } });
    } else if (pending.op === "removed") {
      docs.set(id, { op: "readded", fields: { ...fields } });
    } else {
      // Added twice without a remove in between, which a publication
      // shouldn't do; keep the newer fields rather than lose either
      mergeInto(pending.fields, fields);
    }
    this.schedule();
  }

  changed(collection: string, id: string, fields: Fields) {
    if (!this.batching) {
      this.sub.changed(collection, id, fields);
      return;
    }
    if (this.stopped) return;

    const docs = this.docs(collection);
    const pending = docs.get(id);
    if (!pending) {
      docs.set(id, { op: "changed", fields: { ...fields } });
    } else if (pending.op === "changed") {
      Object.assign(pending.fields, fields);
    } else if (pending.op !== "removed") {
      mergeInto(pending.fields, fields);
    }
    this.schedule();
  }

  removed(collection: string, id: string) {
    if (!this.batching) {
      this.sub.removed(collection, id);
      return;
    }
    if (this.stopped) return;

    const docs = this.docs(collection);
    const pending = docs.get(id);
    if (pending?.op === "added") {
      // Never reached the client, so there's nothing to take back
      docs.delete(id);
    } else {
      docs.set(id, { op: "removed" });
    }
    this.schedule();
  }

  private docs(collection: string) {
    let docs = this.pending.get(collection);
    if (!docs) {
      docs = new Map();
      this.pending.set(collection, docs);
    }
    return docs;
  }

  private schedule() {
    this.timer ??= Meteor.setTimeout(() => this.flush(), this.intervalMs);
  }

  private flush() {
    this.timer = undefined;
    const pending = this.pending;
    this.pending = new Map();
    for (const [collection, docs] of pending) {
      for (const [id, change] of docs) {
        switch (change.op) {
          case "added":
            this.sub.added(collection, id, change.fields);
            break;
          case "changed":
            this.sub.changed(collection, id, change.fields);
            break;
          case "removed":
            this.sub.removed(collection, id);
            break;
          case "readded":
            this.sub.removed(collection, id);
            this.sub.added(collection, id, change.fields);
            break;
          default:
            change satisfies never;
        }
      }
    }
  }
}
