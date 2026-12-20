import { createContext } from "react";

// Whether HuntApp's subscription to the hunt's puzzles and tags (and the
// user's bookmarks) is still loading. HuntApp holds it while the user is in
// the hunt, so the puzzle list and every puzzle page share it rather than
// publishing the whole hunt again on each open. Outside HuntApp there's no
// such subscription to wait for, as with useTypedSubscribe(undefined).
const HuntPuzzlesLoadingContext = createContext(false);

export default HuntPuzzlesLoadingContext;
