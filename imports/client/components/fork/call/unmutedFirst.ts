import type { PeerType } from "../../../../lib/models/mediasoup/Peers";

// Unmuted callers first; each group keeps its subscription order
export default function unmutedFirst(peers: PeerType[]) {
  return peers.toSorted((a, b) => Number(a.muted) - Number(b.muted));
}
