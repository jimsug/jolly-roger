import { DDPRateLimiter } from "meteor/ddp-rate-limiter";
import { Meteor } from "meteor/meteor";
import { foldDingwordText } from "../../lib/dingwordLogic";
import type { ChatMessageContentType } from "../../lib/models/ChatMessages";
import ChatNotifications from "../../lib/models/ChatNotifications";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Peers from "../../lib/models/mediasoup/Peers";
import Puzzles from "../../lib/models/Puzzles";
import reportCallSpeech, {
  ReportCallSpeechArgs,
} from "../../methods/reportCallSpeech";
import findDingwordRecipients from "../findDingwordRecipients";
import voiceDingwordsAllowed from "../voiceDingwordsAllowed";
import defineMethod from "./defineMethod";
import parseMethodArgs from "./parseMethodArgs";

// A repeat from the same speaker on the same puzzle within this long updates
// the recipient's last voice ding instead of adding another
export const VOICE_DING_COALESCE_MS = 2 * 60 * 1000;

// The client batches what it has transcribed, so a few reports in quick
// succession is plenty
const REPORTS_PER_INTERVAL = 3;
const INTERVAL_MS = 6000;
DDPRateLimiter.addRule(
  {
    type: "method",
    name: reportCallSpeech.name,
    userId: () => true,
  },
  REPORTS_PER_INTERVAL,
  INTERVAL_MS,
);

defineMethod(reportCallSpeech, {
  validate(arg) {
    return parseMethodArgs(ReportCallSpeechArgs, arg);
  },

  // Errors here say nothing about the words, since error reports go places
  // the words mustn't
  async run({ huntId, puzzleId, windows }) {
    const speaker = this.userId;
    if (!speaker) {
      throw new Meteor.Error(401, "Not logged in");
    }

    if (!(await voiceDingwordsAllowed(huntId))) {
      throw new Meteor.Error(403, "Voice dingwords are off");
    }
    const user = await MeteorUsers.findOneAsync(speaker, {
      projection: { voiceTranscription: 1, hunts: 1 },
    });
    if (!user?.voiceTranscription || !user.hunts?.includes(huntId)) {
      throw new Meteor.Error(403, "Voice dingwords are off");
    }
    const puzzle = await Puzzles.findOneAsync(
      { _id: puzzleId, hunt: huntId },
      { projection: { _id: 1 } },
    );
    if (!puzzle) {
      throw new Meteor.Error(404, "Unknown puzzle");
    }

    // Only someone audibly in the call, with the badge up that tells the
    // others they're being transcribed
    const peers = await Peers.find(
      { hunt: huntId, call: puzzleId },
      {
        projection: {
          createdBy: 1,
          muted: 1,
          deafened: 1,
          transcribing: 1,
        },
      },
    ).fetchAsync();
    const speaking = peers.some(
      (p) =>
        p.createdBy === speaker && !p.muted && !p.deafened && p.transcribing,
    );
    if (!speaking) {
      throw new Meteor.Error(403, "Not transcribing in this call");
    }
    // Anyone in the call heard it themselves
    const inCall = new Set(peers.map((p) => p.createdBy));

    for (const window of windows) {
      const text = window.trim().replaceAll(/\s+/g, " ");
      const recipients = await findDingwordRecipients({
        hunt: huntId,
        puzzle: puzzleId,
        normalizedText: foldDingwordText(text),
        folded: true,
        exclude: [speaker, ...inCall],
        extraFilter: { voiceDingwords: true },
      });

      const content: ChatMessageContentType = {
        type: "message",
        children: [{ text }],
      };
      const now = new Date();
      for (const [recipient, dingwords] of recipients) {
        const recent = await ChatNotifications.findOneAsync(
          {
            user: recipient,
            sender: speaker,
            puzzle: puzzleId,
            reason: "voice",
            timestamp: {
              $gt: new Date(now.getTime() - VOICE_DING_COALESCE_MS),
            },
          },
          { sort: { timestamp: -1 }, projection: { _id: 1 } },
        );
        if (recent) {
          await ChatNotifications.updateAsync(recent._id, {
            $set: { content, timestamp: now },
            $addToSet: { dingwords: { $each: dingwords } },
          });
        } else {
          await ChatNotifications.insertAsync({
            user: recipient,
            sender: speaker,
            puzzle: puzzleId,
            hunt: huntId,
            content,
            timestamp: now,
            dingwords,
            mentioned: false,
            reason: "voice",
          });
        }
      }
    }
  },
});
