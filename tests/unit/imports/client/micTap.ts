import { assert } from "chai";
import micTap from "../../../../imports/client/audio/micTap";
import {
  CallJoinState,
  INITIAL_STATE,
  reducer,
} from "../../../../imports/client/hooks/useCallState";

describe("micTap", function () {
  it("is only there while in the call, with both halves", function () {
    const audioContext = {} as AudioContext;
    const mediaSource = {} as MediaStream;
    assert.isUndefined(micTap(INITIAL_STATE));

    const joined = reducer(INITIAL_STATE, {
      type: "join-call",
      audioState: { audioContext, mediaSource },
    });
    assert.equal(joined.callState, CallJoinState.IN_CALL);
    assert.deepEqual(micTap(joined), {
      audioContext,
      localStream: mediaSource,
    });

    const halfJoined = reducer(INITIAL_STATE, {
      type: "join-call",
      // Upstream types both as always there; micTap still checks
      audioState: {
        audioContext,
        mediaSource: undefined as unknown as MediaStream,
      },
    });
    assert.isUndefined(micTap(halfJoined));

    assert.isUndefined(micTap(reducer(joined, { type: "leave-call" })));
  });
});
