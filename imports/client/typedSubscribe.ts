import { Meteor } from "meteor/meteor";
import type z from "zod";
import type TypedPublication from "../lib/publications/TypedPublication";
import type { ExactCallArgs } from "../lib/ValidateShape";

const typedSubscribe = <Args extends z.ZodTuple, T extends z.input<Args>>(
  publication: TypedPublication<Args>,
  ...args: ExactCallArgs<T, z.input<Args>>
) => {
  return Meteor.subscribe(publication.name, ...args);
};

typedSubscribe.async = <Args extends z.ZodTuple, T extends z.input<Args>>(
  publication: TypedPublication<Args>,
  ...args: ExactCallArgs<T, z.input<Args>>
) => {
  return new Promise<Meteor.SubscriptionHandle>((resolve, reject) => {
    // Meteor calls onReady before subscribe returns when it reuses a
    // subscription that's already ready, so resolving waits until the
    // handle has been assigned.
    const handle = Meteor.subscribe(publication.name, ...args, {
      onStop: (reason?: Meteor.Error) => {
        if (reason) {
          reject(reason);
        }
      },
      onReady: () => {
        queueMicrotask(() => resolve(handle));
      },
    });
  });
};

export default typedSubscribe;
