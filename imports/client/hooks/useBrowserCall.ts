import {
  createContext,
  useCallback,
  useContext,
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

  return { call, setMuted, setDeafened, leave };
}
