import { z } from "zod";
import { nonEmptyString } from "../typedModel/customTypes";
import { Url } from "../typedModel/regexes";

// The fork's hunt fields, spread into upstream's schema in ../models/Hunts.
// The Discord channel shape is defined there, so it's passed in.
export default function forkHuntFields<Channel extends z.ZodType>(
  savedDiscordObject: Channel,
) {
  return {
    // This message is displayed (as markdown) at the top of the hunt's More
    // page. It's a good place for links to resources and other static
    // information about the hunt.
    moreInfo: nonEmptyString.optional(),
    // If this is true, puzzles in this hunt may be created in a locked state,
    // with members voting on which to unlock.
    allowUnlockablePuzzles: z.boolean().default(false),
    // If this is true, members who opt in may have their own speech in this
    // hunt's puzzle calls transcribed on their device, so hunt-mates who opt
    // in get dinged when one of their dingwords is said. Unset means off.
    allowVoiceDingwords: z.boolean().optional(),
    // If this is true, the hunt is listed below active hunts on the hunt
    // list. Archived hunts otherwise behave normally.
    isArchived: z.boolean().default(false),
    // If provided, this replaces homepageUrl as the hunt link in the navbar,
    // e.g. when the hunt site has moved to an archive after the event.
    archivedHuntUrl: z.string().regex(Url).optional(),
    // If provided (along with customLinkName), an extra link is shown in the
    // hunt navbar. With customLinkEmbed set, the page is embedded in Jolly
    // Roger rather than opened in a new tab.
    customLinkUrl: z.string().regex(Url).optional(),
    customLinkName: nonEmptyString.optional(),
    customLinkEmbed: z.boolean().default(false),
    // If provided, puzzle creation messages go to this Discord channel
    // instead of puzzleHooksDiscordChannel, which then only gets solves.
    puzzleCreationDiscordChannel: savedDiscordObject.optional(),
  };
}
