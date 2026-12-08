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
import { findDingwordRecipientsForEach } from "../findDingwordRecipients";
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

    // Only someone audibly in the call. Whether they're transcribing is
    // their own business: it only ever concerns their own speech, so nobody
    // else is told
    const peers = await Peers.find(
      { hunt: huntId, call: puzzleId },
      {
        projection: {
          createdBy: 1,
          muted: 1,
          deafened: 1,
        },
      },
    ).fetchAsync();
    const speaking = peers.some(
      (p) => p.createdBy === speaker && !p.muted && !p.deafened,
    );
    if (!speaking) {
      throw new Meteor.Error(403, "Not speaking in this call");
    }
    // Anyone in the call heard it themselves
    const inCall = new Set(peers.map((p) => p.createdBy));

    // One pass over the hunt's members for every window, then one ding per
    // recipient: the words from every window that matched them, and the
    // last such window as its text
    const texts = windows.map((window) =>
      window.trim().replaceAll(/\s+/g, " "),
    );
    const perWindow = await findDingwordRecipientsForEach({
      hunt: huntId,
      puzzle: puzzleId,
      normalizedTexts: texts.map(foldDingwordText),
      folded: true,
      exclude: [speaker, ...inCall],
      extraFilter: { voiceDingwords: true },
    });
    const dings = new Map<string, { text: string; dingwords: Set<string> }>();
    perWindow.forEach((recipients, i) => {
      recipients.forEach((words, recipient) => {
        const ding = dings.get(recipient) ?? {
          text: "",
          dingwords: new Set<string>(),
        };
        ding.text = texts[i]!;
        words.forEach((word) => ding.dingwords.add(word));
        dings.set(recipient, ding);
      });
    });

    // Each recipient's ding is its own, so write them side by side
    const now = new Date();
    await Promise.all(
      [...dings].map(async ([recipient, ding]) => {
        const content: ChatMessageContentType = {
          type: "message",
          children: [{ text: ding.text }],
        };
        const dingwords = [...ding.dingwords];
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
            $inc: { count: 1 },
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
            count: 1,
          });
        }
      }),
    );
  },
});
