import { z } from "zod";
import TypedMethod from "./TypedMethod";

export const MediasoupSetPeerTranscribingArgs = z.strictObject({
  peerId: z.string(),
  transcribing: z.boolean(),
});

export default new TypedMethod<
  z.infer<typeof MediasoupSetPeerTranscribingArgs>,
  void
>("Mediasoup.Peers.methods.setTranscribing");
