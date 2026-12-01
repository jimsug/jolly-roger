/* @ts-expect-error I don't understand why, but this fixes the weird
   MongoInternals export in @types/mongo */
import { MongoInternals } from "meteor/mongo";

declare module "meteor/mongo" {
  namespace Mongo {
    interface Collection<T> {
      _makeNewID(): T extends { _id: infer ID } ? ID : string;
      // We can get this property from tableName on our models, but we need this
      // for models that don't descend from Base, like Meteor.users
      _name: string;
    }

    // Redeclared as deprecated so that typescript/no-deprecated flags them
    // outside of client code (see the client override in .oxlintrc.json)
    interface Collection<T> {
      /** @deprecated Use createCappedCollectionAsync on the server */
      _createCappedCollection(byteSize?: number, maxDocuments?: number): void;
    }

    interface Cursor<T, U = T> {
      /** @deprecated Use countAsync on the server */
      count(applySkipLimit?: boolean): number;
      /** @deprecated Use fetchAsync on the server */
      fetch(): U[];
      /** @deprecated Use forEachAsync on the server */
      forEach(
        callback: (doc: U, index: number, cursor: Cursor<T, U>) => void,
        thisArg?: any,
      ): void;
      /** @deprecated Use mapAsync on the server */
      map<M>(
        callback: (doc: U, index: number, cursor: Cursor<T, U>) => M,
        thisArg?: any,
      ): M[];
    }
  }

  namespace MongoInternals {
    interface MongoConnection {
      // Starts a write on the current DDP write fence, if there is one, the
      // way every write made through a Mongo.Collection does. Call committed()
      // once the write is done and observers have been told about it.
      // Model.insertManyAsync uses it to mirror MongoConnection's insertAsync
      // in mongo@2.6.1 (Meteor 3.6.1); it's internal, so re-check this on
      // Meteor upgrades.
      _maybeBeginWrite(): { committed(): Promise<void> | void };
      // Tells this connection's writes apart on a write fence, which keys the
      // cluster time change stream observers wait for by connection and
      // collection. Internal, as above.
      _csConnectionId?: number;
    }
  }
}
