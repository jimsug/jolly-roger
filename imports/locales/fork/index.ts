import type { i18n as I18n } from "i18next";
import en from "./en.json" with { type: "json" };
import zh from "./zh.json" with { type: "json" };

// The fork's strings, laid over upstream's once i18next has started, so
// upstream's en.json and zh.json stay as upstream has them. Same keys, so
// components look them up as usual; where the fork rewords one of upstream's
// strings, the fork's wins.
export default function addForkLocales(i18n: I18n) {
  i18n.addResourceBundle("en", "translation", en, true, true);
  i18n.addResourceBundle("zh", "translation", zh, true, true);
}
