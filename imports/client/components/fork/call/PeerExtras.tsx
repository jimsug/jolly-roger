import type { MouseEvent } from "react";
import type { PeerType } from "../../../../lib/models/mediasoup/Peers";
import {
  PersonActionsOverlay,
  SideBadge,
  useSideWords,
} from "../../PersonActions";
import { usePersonSide } from "../../puzzleSides";

// After a caller's name in their tooltip: which side of the puzzle they're
// on, on a puzzle with a board
export const PeerSideWords = ({ user }: { user: string }) => {
  const side = usePersonSide(user);
  const sideWords = useSideWords();
  return side ? `, ${sideWords(side)}` : null;
};

// The same, as a tile in the top-left corner of their face
export const PeerSideBadge = ({ user }: { user: string }) => {
  const side = usePersonSide(user);
  return side ? <SideBadge side={side} /> : null;
};

// Laid over a caller's face where upstream's mute button sat: a click offers
// their audio (mute for me, mute for everyone) and then going to where they
// are, in place of upstream's "Manage audio" dialog
export const PeerActions = ({
  peer,
  name,
  locallyMuted,
  onToggleLocalMute,
  onMuteForEveryone,
}: {
  peer: PeerType;
  name: string | undefined;
  locallyMuted: boolean;
  onToggleLocalMute: () => void;
  onMuteForEveryone: (e: MouseEvent) => void;
}) => {
  const side = usePersonSide(peer.createdBy);
  return (
    <PersonActionsOverlay
      user={peer.createdBy}
      label={name}
      side={side}
      audio={{
        locallyMuted,
        onToggleLocalMute,
        // Not once they're muted for everyone already
        onMuteForEveryone: peer.muted ? undefined : onMuteForEveryone,
      }}
    />
  );
};
