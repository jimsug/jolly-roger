import { DDP } from "meteor/ddp";
import { Meteor } from "meteor/meteor";
import { Mongo, MongoInternals } from "meteor/mongo";
import { NpmModuleMongodb } from "meteor/npm-mongo";
import { Random } from "meteor/random";
import { z } from "zod";
import type {
  $ZodObjectConfig,
  $ZodShape,
  input,
  output,
  util,
} from "zod/v4/core";
import {
  type AutoPopulate,
  collectSchemaMetadata,
  type IsAutoPopulated,
} from "./autoPopulate";
import { stringId } from "./customTypes";
import {
  type IndexOptions,
  type IndexSpecification,
  type ModelIndexSpecification,
  normalizeIndexOptions,
  normalizeIndexSpecification,
} from "./indexes";
import type ValidateSelector from "./ValidateSelector";
import validateSchema from "./validateSchema";

export type SchemaWithId<
  Schema extends z.ZodType,
  IdSchema extends z.ZodType<string> = typeof stringId,
> =
  Schema extends z.ZodObject<
    infer Shape extends $ZodShape,
    infer Config extends $ZodObjectConfig
  >
    ? z.ZodObject<util.Extend<Shape, { _id: IdSchema }>, Config>
    : z.ZodIntersection<Schema, z.ZodObject<{ _id: IdSchema }>>;

export type ModelType<M extends { _docType: unknown }> = M["_docType"];
// The value a key can take across the members of a (possibly union) input
// type; distributes so that variant-specific keys resolve to whichever
// variant declares them
type InputProp<I, K> = I extends any
  ? K extends keyof I
    ? I[K]
    : never
  : never;

// Keys that are optional at insertion time: auto-populated fields (branded on
// the input side) and fields with a Zod .default() (optional in input but
// required in output). Computed against a single member O of the output type
type OptionalInsertKeys<I, O> = {
  [K in keyof O]: [InputProp<I, K>] extends [never]
    ? never
    : IsAutoPopulated<InputProp<I, K>> extends true
      ? K
      : undefined extends InputProp<I, K>
        ? undefined extends O[K]
          ? never
          : K
        : never;
}[keyof O];

type InsertMember<I, O> = util.Flatten<
  Omit<O, OptionalInsertKeys<I, O>> & Partial<Pick<O, OptionalInsertKeys<I, O>>>
>;

// Distribute over the members of a union output so that variant-specific
// fields survive (Omit over a union would collapse it to its common keys)
export type InsertModelType<S extends z.ZodType> =
  output<S> extends infer O
    ? O extends any
      ? InsertMember<input<S>, O>
      : never
    : never;

export type Selector<T> = Mongo.Selector<T> | string;
// Given a query, attempt to compute what the result of that query must be.
// Primarily intended to be useful for discriminated unions, so it does not
// attempt to fully resolve all cases.
export type SelectorToResultType<T, S extends Selector<T>> = S extends string
  ? T & { _id: S }
  : util.Flatten<
      T & { [K in keyof S & keyof T as S[K] extends T[K] ? K : never]: S[K] }
    >;

// Allow overriding time for testing
let clock: () => Date;
export function setClock(newClock: () => Date) {
  clock = newClock;
}
export function resetClock() {
  clock = () => new Date();
}
resetClock();

// When we get a validation error, stringify the schema error message and tack
// it onto both the message and the first line of the stack trace so it's easier
// to find.
export function formatValidationError(error: unknown) {
  const { MongoError } = NpmModuleMongodb;

  if (!(error instanceof MongoError)) {
    return;
  }

  if (error.code !== 121 /* DocumentValidationFailure */) {
    return;
  }

  if (
    !("errInfo" in error) ||
    !error.errInfo ||
    typeof error.errInfo !== "object" ||
    !("details" in error.errInfo) ||
    !error.errInfo.details ||
    typeof error.errInfo.details !== "object" ||
    !("schemaRulesNotSatisfied" in error.errInfo.details) ||
    !Array.isArray(error.errInfo.details.schemaRulesNotSatisfied)
  ) {
    return;
  }

  error.message += `: ${JSON.stringify(
    error.errInfo.details.schemaRulesNotSatisfied,
  )}`;
  error.stack = error.stack?.replace(/^.*$/m, error.message);
}

export const AllModels = new Set<Model<any, any>>();

type FenceWriteTargets = {
  _csTargetTsByCollection?: Record<string, NpmModuleMongodb.Timestamp>;
};

// What mongo@2.6.1's _annotateFenceWithWriteTs does after each write: keep
// the latest cluster time written to each (connection, collection) on the
// current write fence, so a change stream observer holds the fence until its
// stream has caught up to the write. ddp-server is only on the server, as
// insertManyAsync is, so it's looked up rather than imported.
function recordWriteOnFence(
  mongo: MongoInternals.MongoConnection,
  collectionName: string,
  writeTs: NpmModuleMongodb.Timestamp | undefined,
) {
  const ddpServer = (
    (globalThis as { Package?: Record<string, unknown> }).Package?.[
      "ddp-server"
    ] as
      | { DDPServer: { _getCurrentFence(): FenceWriteTargets | undefined } }
      | undefined
  )?.DDPServer;
  const fence = ddpServer?._getCurrentFence();
  if (!fence || !writeTs || mongo._csConnectionId === undefined) return;
  const targets = (fence._csTargetTsByCollection ??= {});
  // As fenceWriteTsKey builds it: NUL can't appear in a collection name
  const key = `${mongo._csConnectionId}\u0000${collectionName}`;
  const previous = targets[key];
  if (
    !previous ||
    new NpmModuleMongodb.Timestamp(writeTs).compare(
      new NpmModuleMongodb.Timestamp(previous),
    ) > 0
  ) {
    targets[key] = writeTs;
  }
}

class Model<
  Schema extends z.ZodType,
  IdSchema extends z.ZodType<string> = typeof stringId,
> {
  declare _docType: output<SchemaWithId<Schema, IdSchema>>;
  schema: SchemaWithId<Schema, IdSchema>;
  collection: Mongo.Collection<output<SchemaWithId<Schema, IdSchema>>>;
  autoPopulated: Record<string, AutoPopulate>;
  defaults: Record<string, () => unknown>;
  indexes: ModelIndexSpecification[] = [];

  constructor(
    public name: string,
    inputSchema: Schema,
    idSchema?: IdSchema,
  ) {
    const id = idSchema ?? stringId;
    const merged =
      inputSchema instanceof z.ZodObject
        ? inputSchema.extend({ _id: id })
        : inputSchema.and(z.object({ _id: id }));
    this.schema = merged as any;
    validateSchema(this.schema);
    this.collection = new Mongo.Collection(name);
    const metadata = collectSchemaMetadata(this.schema);
    this.autoPopulated = metadata.autoPopulated;
    this.defaults = metadata.defaults;
    AllModels.add(this);
  }

  autoPopulatedFields(): Record<AutoPopulate["when"], Record<string, unknown>> {
    const now = clock();

    const result: Record<AutoPopulate["when"], Record<string, unknown>> = {
      insert: {},
      update: {},
      always: {},
    };

    for (const [key, auto] of Object.entries(this.autoPopulated)) {
      switch (auto.value) {
        case "timestamp":
          result[auto.when][key] = now;
          break;
        case "id":
          // We don't generate a value here because Meteor already generates
          // _id itself at insert time, and generating one in a modifier's
          // $setOnInsert conflicts with upserts whose selector pins _id. Any
          // other id-typed field is the caller's responsibility (and Mongo's
          // schema enforcement will verify it's present).
          break;
        case "userId":
          // Calling Meteor.userId outside of a method or publication is an
          // error, so make sure we're inside one. (And trust Mongo's
          // enforcement to catch if we needed a value here)
          if (
            DDP._CurrentMethodInvocation.get() ||
            DDP._CurrentPublicationInvocation.get()
          ) {
            result[auto.when][key] = Meteor.userId();
          }
          break;
        default:
          auto.value satisfies never;
      }
    }

    return result;
  }

  defaultFields(): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(this.defaults).map(([key, value]) => [key, value()]),
    );
  }

  async insertAsync(
    doc: InsertModelType<SchemaWithId<Schema, IdSchema>>,
  ): Promise<output<IdSchema>> {
    const autoPopulated = this.autoPopulatedFields();
    const finalDoc = {
      ...this.defaultFields(),
      ...autoPopulated.insert,
      ...autoPopulated.always,
      ...doc,
    } as any;

    try {
      return (await this.collection.insertAsync(finalDoc)) as output<IdSchema>;
    } catch (error) {
      formatValidationError(error);
      throw error;
    }
  }

  // Inserts several documents in one round trip, filling in defaults and
  // auto-populated fields the same way insertAsync does. A new puzzle, for
  // one, writes a notification row for every member of its hunt. Ids are
  // generated here, since the raw driver would otherwise assign ObjectIds.
  async insertManyAsync(
    docs: InsertModelType<SchemaWithId<Schema, IdSchema>>[],
  ): Promise<output<IdSchema>[]> {
    if (docs.length === 0) {
      return [];
    }
    const autoPopulated = this.autoPopulatedFields();
    const finalDocs: any[] = [];
    for (const doc of docs) {
      finalDocs.push({
        _id: Random.id(),
        ...this.defaultFields(),
        ...autoPopulated.insert,
        ...autoPopulated.always,
        ...doc,
      });
    }

    // The raw driver skips Meteor's write bookkeeping, so do it here the way
    // MongoConnection's insertAsync does in mongo@2.6.1 (Meteor 3.6.1): count
    // the write against the current write fence (so a method's result waits
    // for observers to see the rows), record the write's cluster time on the
    // fence (which change stream observers wait to see), and tell the
    // invalidation crossbar (which polling observers go by). All of it is
    // Meteor internals, so re-check this on Meteor upgrades.
    const mongo = MongoInternals.defaultRemoteCollectionDriver().mongo;
    const write = mongo._maybeBeginWrite();
    const session = mongo.client.startSession();
    try {
      await this.collection.rawCollection().insertMany(finalDocs, { session });
      recordWriteOnFence(mongo, this.name, session.operationTime);
      await Meteor.refresh({ collection: this.name });
    } catch (error) {
      formatValidationError(error);
      throw error;
    } finally {
      await session.endSession();
      await write.committed();
    }
    return finalDocs.map((doc) => doc._id as output<IdSchema>);
  }

  autoPopulateModifier(
    mod: Mongo.Modifier<output<SchemaWithId<Schema, IdSchema>>>,
  ): any {
    // An empty modifier is a (no-op) modifier, not a replacement, so we only
    // treat mod as a replacement if it has at least one non-operator key
    const keys = Object.keys(mod);
    const isReplacement =
      keys.length > 0 && !keys.some((key) => key.startsWith("$"));
    const autoPopulated = this.autoPopulatedFields();

    let finalMod: any;

    if (isReplacement) {
      // We *don't* populate "insert" fields on replacements (since that's not
      // an insert), so the caller is responsible for making sure those fields
      // are populated (Mongo will verify). We will set "update" and "always"
      // fields, though (though they can be overridden by the caller)
      finalMod = {
        ...autoPopulated.update,
        ...autoPopulated.always,
        ...mod,
      };
    } else {
      // For non-replacements, we put insert fields into $setOnInsert, and
      // update and always fields into $set. (If this isn't an upsert, Mongo
      // ignores $setOnInsert.)
      finalMod = {
        ...mod,
        $setOnInsert: {
          ...this.defaultFields(),
          ...autoPopulated.insert,
          ...mod.$setOnInsert,
        },
        $set: {
          ...autoPopulated.update,
          ...autoPopulated.always,
          ...mod.$set,
        },
      };

      // We also need to scrub any $setOnInsert fields that show up on other
      // operators
      for (const operator of Object.keys(finalMod)) {
        if (operator === "$setOnInsert") continue;
        if (typeof finalMod[operator] !== "object") continue;

        for (const key of Object.keys(finalMod[operator])) {
          delete finalMod.$setOnInsert[key];
        }
      }

      // Drop any operators we left empty, since Mongo rejects empty atomic
      // operations
      for (const operator of ["$set", "$setOnInsert"]) {
        if (
          finalMod[operator] &&
          Object.keys(finalMod[operator]).length === 0
        ) {
          delete finalMod[operator];
        }
      }
    }

    return finalMod;
  }

  async updateAsync<
    const S extends Selector<output<SchemaWithId<Schema, IdSchema>>>,
  >(
    selector: S & ValidateSelector<output<SchemaWithId<Schema, IdSchema>>, S>,
    mod: Mongo.Modifier<output<SchemaWithId<Schema, IdSchema>>>,
    options: {
      multi?: boolean | undefined;
      upsert?: boolean | undefined;
      arrayFilters?: { [identifier: string]: any }[] | undefined;
    } = {},
  ): Promise<number> {
    try {
      return await this.collection.updateAsync(
        selector,
        this.autoPopulateModifier(mod),
        options,
      );
    } catch (error) {
      formatValidationError(error);
      throw error;
    }
  }

  async upsertAsync<
    const S extends Selector<output<SchemaWithId<Schema, IdSchema>>>,
  >(
    selector: S & ValidateSelector<output<SchemaWithId<Schema, IdSchema>>, S>,
    mod: Mongo.Modifier<output<SchemaWithId<Schema, IdSchema>>>,
    options: {
      multi?: boolean | undefined;
      arrayFilters?: { [identifier: string]: any }[] | undefined;
    } = {},
  ): Promise<{ numberAffected?: number; insertedId?: output<IdSchema> }> {
    try {
      return (await this.collection.upsertAsync(
        selector,
        this.autoPopulateModifier(mod),
        options,
      )) as { numberAffected?: number; insertedId?: output<IdSchema> };
    } catch (error) {
      formatValidationError(error);
      throw error;
    }
  }

  async removeAsync<
    const S extends Selector<output<SchemaWithId<Schema, IdSchema>>>,
  >(
    selector: S & ValidateSelector<output<SchemaWithId<Schema, IdSchema>>, S>,
  ): Promise<number> {
    const result = await this.collection.removeAsync(selector);
    return result;
  }

  // Subclasses can override these to restrict what the find methods match,
  // without having to redeclare each method's types
  protected scopeSelector(selector: Selector<any> | undefined): Selector<any> {
    return selector ?? {};
  }

  protected scopeOptions(
    options: Mongo.Options<any> | undefined,
  ): Mongo.Options<any> | undefined {
    return options;
  }

  find<const S extends Selector<output<SchemaWithId<Schema, IdSchema>>>>(
    selector?: S & ValidateSelector<output<SchemaWithId<Schema, IdSchema>>, S>,
    options?: Omit<Mongo.Options<any>, "transform">,
  ): Mongo.Cursor<
    SelectorToResultType<output<SchemaWithId<Schema, IdSchema>>, S>
  > {
    return this.collection.find(
      this.scopeSelector(selector),
      this.scopeOptions(options),
    ) as Mongo.Cursor<
      SelectorToResultType<output<SchemaWithId<Schema, IdSchema>>, S>
    >;
  }

  /** @deprecated Use findOneAsync on the server */
  findOne<const S extends Selector<output<SchemaWithId<Schema, IdSchema>>>>(
    selector?: S & ValidateSelector<output<SchemaWithId<Schema, IdSchema>>, S>,
    options?: Omit<Mongo.Options<any>, "transform">,
  ):
    | SelectorToResultType<output<SchemaWithId<Schema, IdSchema>>, S>
    | undefined {
    // oxlint-disable-next-line typescript/no-deprecated -- the sync variant is for client code
    return this.collection.findOne(
      this.scopeSelector(selector),
      this.scopeOptions(options),
    ) as
      | SelectorToResultType<output<SchemaWithId<Schema, IdSchema>>, S>
      | undefined;
  }

  findOneAsync<
    const S extends Selector<output<SchemaWithId<Schema, IdSchema>>>,
  >(
    selector?: S & ValidateSelector<output<SchemaWithId<Schema, IdSchema>>, S>,
    options?: Omit<Mongo.Options<any>, "transform">,
  ): Promise<
    SelectorToResultType<output<SchemaWithId<Schema, IdSchema>>, S> | undefined
  > {
    return this.collection.findOneAsync(
      this.scopeSelector(selector),
      this.scopeOptions(options),
    ) as Promise<
      | SelectorToResultType<output<SchemaWithId<Schema, IdSchema>>, S>
      | undefined
    >;
  }

  addIndex(specification: IndexSpecification, options: IndexOptions = {}) {
    const normalizedIndex = normalizeIndexSpecification(specification);
    const normalizedOptions = normalizeIndexOptions(options);
    const stringified = JSON.stringify([normalizedIndex, normalizedOptions]);
    this.indexes.push({
      // We currently generate name here in the same way Mongo would implicitly,
      // but we will explicitly use this field's value for the index name when
      // actually creating the index, so if we want to support index name
      // overrides, we could.
      name: normalizedIndex.map(([k, v]) => `${k}_${v}`).join("_"),
      index: normalizedIndex,
      options: normalizedOptions,
      stringified,
    });
  }
}

export default Model;
