import Peers from "../../lib/models/mediasoup/Peers";
import mediasoupMetadataAll from "../../lib/publications/mediasoupMetadataAll";
import { huntMember } from "../access";
import definePublication from "./definePublication";

// Who is on a call anywhere in the hunt, for the puzzle list's solver column.
// Only the fields the column needs: a peer's tab id is what mediasoupJoin
// keys on, so it stays with the per-call publication.
definePublication(mediasoupMetadataAll, {
  access: huntMember,
  run({ huntId }) {
    return Peers.find(
      { hunt: huntId },
      { projection: { hunt: 1, call: 1, createdBy: 1 } },
    );
  },
});
