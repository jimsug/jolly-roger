import GlobalHooks from "../GlobalHooks";
import DocumentCacheHooks from "../hooks/DocumentCacheHooks";
import NewPuzzleNotificationHooks from "../hooks/NewPuzzleNotificationHooks";
import TagNotificationHooks from "../hooks/TagNotificationHooks";
import UserStatusHooks from "../hooks/UserStatusHooks";

// The fork's hooksets, added after upstream's (../register-hooks)
GlobalHooks.addHookSet(TagNotificationHooks);
GlobalHooks.addHookSet(DocumentCacheHooks);
GlobalHooks.addHookSet(UserStatusHooks);
GlobalHooks.addHookSet(NewPuzzleNotificationHooks);
