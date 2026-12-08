import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import { normalizeDingwordText } from "../../lib/dingwordLogic";
import MeteorUsers from "../../lib/models/MeteorUsers";
import setDingwordAliases, {
  SetDingwordAliasesArgs,
} from "../../methods/setDingwordAliases";
import defineMethod from "./defineMethod";
import parseMethodArgs from "./parseMethodArgs";

defineMethod(setDingwordAliases, {
  validate(arg) {
    return parseMethodArgs(SetDingwordAliasesArgs, arg);
  },

  async run({ dingword, aliases }) {
    check(this.userId, String);
    const user = await MeteorUsers.findOneAsync(this.userId, {
      projection: { dingwords: 1, dingwordAliases: 1 },
    });
    const key = normalizeDingwordText(dingword);
    const own = user?.dingwords?.find((w) => normalizeDingwordText(w) === key);
    if (!own) {
      throw new Meteor.Error(400, "That isn't one of your dingwords");
    }

    // Lower case and once each, and never the dingword itself
    const cleaned = [
      ...new Set(aliases.map(normalizeDingwordText).filter((a) => a !== key)),
    ];
    // Aliases for dingwords the user has since removed go too
    const current = new Set((user?.dingwords ?? []).map(normalizeDingwordText));
    const others = (user?.dingwordAliases ?? []).filter(
      (a) =>
        normalizeDingwordText(a.dingword) !== key &&
        current.has(normalizeDingwordText(a.dingword)),
    );
    const next = [
      ...others,
      ...(cleaned.length > 0 ? [{ dingword: own, aliases: cleaned }] : []),
    ];
    await MeteorUsers.updateAsync(
      this.userId,
      next.length > 0
        ? { $set: { dingwordAliases: next } }
        : { $unset: { dingwordAliases: 1 } },
    );
  },
});
