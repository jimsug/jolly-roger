import Flags from "../Flags";
import Hunts from "../lib/models/Hunts";

// Whether voice dingwords are on for a hunt at all: the hunt allows them and
// neither kill switch is thrown. Each user's own opt-ins are separate.
export default async function voiceDingwordsAllowed(
  huntId: string,
): Promise<boolean> {
  if (
    (await Flags.activeAsync("disable.voice_dingwords")) ||
    (await Flags.activeAsync("disable.dingwords"))
  ) {
    return false;
  }
  const hunt = await Hunts.findOneAsync(huntId, {
    projection: { allowVoiceDingwords: 1 },
  });
  return hunt?.allowVoiceDingwords === true;
}
