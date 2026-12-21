import Logger from "../../Logger";

// Hooks the fork adds beside upstream's Hookset, for events upstream doesn't
// have. Hooksets for upstream's events still go in GlobalHooks; one hookset
// can be in both.
export interface ForkHookset {
  name: string;

  // Triggered when a tag is added to a puzzle through addPuzzleTag (the
  // inline tag editor and the tag manager). Tags set through the puzzle
  // edit form or at creation do not fire this.
  onPuzzleTagAdded?: (
    puzzleId: string,
    tagId: string,
    addingUserId: string,
  ) => void | Promise<void>;
}

// Registered from ./hooks, as upstream's are from ../register-hooks, so this
// file imports nothing that could make a cycle.
class ForkHooksRegistry {
  public registeredHooks: ForkHookset[] = [];

  addHookSet(hookSet: ForkHookset) {
    this.registeredHooks.push(hookSet);
  }

  async runPuzzleTagAddedHooks(
    puzzleId: string,
    tagId: string,
    addingUserId: string,
  ) {
    for (const hook of this.registeredHooks) {
      if (hook.onPuzzleTagAdded) {
        try {
          await hook.onPuzzleTagAdded(puzzleId, tagId, addingUserId);
        } catch (error) {
          Logger.error("Error while running hook", {
            hook: "onPuzzleTagAdded",
            hookSet: hook.name,
            error,
          });
        }
      }
    }
  }
}

const ForkHooks = new ForkHooksRegistry();

export default ForkHooks;
