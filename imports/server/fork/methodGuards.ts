import type { Meteor } from "meteor/meteor";
import type z from "zod";
import type TypedMethod from "../../methods/TypedMethod";

// Checks the fork runs before some of upstream's methods, and steps it runs
// after them, so those methods' files can stay as upstream has them. A guard
// throws to refuse the call. Guards run once the arguments are validated,
// before the method itself; after-steps run once it has returned (see
// ../methods/defineMethod).
type MethodGuard = (
  this: Meteor.MethodThisType,
  ...args: unknown[]
) => void | Promise<void>;

const guards = new Map<string, MethodGuard[]>();

export function registerMethodGuard<
  Args extends z.ZodTuple,
  Return extends z.ZodType,
>(
  method: TypedMethod<Args, Return>,
  guard: (
    this: Meteor.MethodThisType,
    ...args: z.output<Args>
  ) => void | Promise<void>,
) {
  guards.set(method.name, [
    ...(guards.get(method.name) ?? []),
    guard as MethodGuard,
  ]);
}

export async function runMethodGuards(
  name: string,
  context: Meteor.MethodThisType,
  args: unknown[],
) {
  for (const guard of guards.get(name) ?? []) {
    await guard.apply(context, args);
  }
}

type MethodAfterStep = (
  this: Meteor.MethodThisType,
  args: unknown,
  result: unknown,
) => void | Promise<void>;

const afterSteps = new Map<string, MethodAfterStep[]>();

export function registerMethodAfterStep<
  Args extends z.ZodTuple,
  Return extends z.ZodType,
>(
  method: TypedMethod<Args, Return>,
  step: (
    this: Meteor.MethodThisType,
    args: z.output<Args>,
    result: z.output<Return>,
  ) => void | Promise<void>,
) {
  afterSteps.set(method.name, [
    ...(afterSteps.get(method.name) ?? []),
    step as MethodAfterStep,
  ]);
}

export async function runMethodAfterSteps(
  name: string,
  context: Meteor.MethodThisType,
  args: unknown,
  result: unknown,
) {
  for (const step of afterSteps.get(name) ?? []) {
    await step.call(context, args, result);
  }
}
