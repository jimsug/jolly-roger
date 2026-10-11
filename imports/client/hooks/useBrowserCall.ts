import {
  createContext,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";
import type { BrowserCallTab, BrowserCallView } from "../browserCall";
import { getBrowserCallTab } from "../browserCall";

// The tab's end of the call channel. Only the test harness provides one,
// to stand a second rendered app in for another tab.
export const BrowserCallTabContext = createContext<BrowserCallTab | undefined>(
  undefined,
);

export const useBrowserCallTab = () =>
  useContext(BrowserCallTabContext) ?? getBrowserCallTab();

// Whether Go to the call can work here: it needs a notification the owning
// tab raises, which this browser may not offer or the user may have refused
export type FindMeAvailability = "unsupported" | "denied" | "available";

const findMeAvailability = (): FindMeAvailability => {
  if (typeof Notification === "undefined") {
    return "unsupported";
  }
  return Notification.permission === "denied" ? "denied" : "available";
};

// The call this browser is in, from any tab, and the controls for it. In
// the owning tab the controls act directly; in a mirror they go over the
// channel and the view updates when the owner's next state arrives.
export default function useBrowserCall() {
  const tab = useBrowserCallTab();
  const call: BrowserCallView = useSyncExternalStore(
    tab.subscribe,
    tab.getSnapshot,
  );

  const setMuted = useCallback(
    (muted: boolean) => tab.send({ command: "set-muted", muted }),
    [tab],
  );
  const setDeafened = useCallback(
    (deafened: boolean) => tab.send({ command: "set-deafened", deafened }),
    [tab],
  );
  const leave = useCallback(() => tab.send({ command: "leave" }), [tab]);

  const [findMe, setFindMe] = useState<FindMeAvailability>(findMeAvailability);
  // Asks for notification permission the first time, at the press rather
  // than at login, then has the owning tab raise its notification
  const goToCall = useCallback(async () => {
    if (typeof Notification === "undefined") {
      return;
    }
    let { permission } = Notification;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }
    setFindMe(permission === "denied" ? "denied" : "available");
    if (permission === "granted") {
      tab.send({ command: "find-me" });
    }
  }, [tab]);

  return { call, setMuted, setDeafened, leave, goToCall, findMe };
}
