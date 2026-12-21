// Everything the fork adds to the server, imported once at the end of
// server/main.ts so upstream's registration files stay as upstream has them.
// Hooksets, methods and the rest are added after upstream's own.
import "../../lib/fork/permissions";
import "./i18n";
import "./indexes";
import "./hooks";
import "./methods";
import "./whiteboardGuards";
import "./puzzleLocks";
import "./documentCacheSource";
import "./publications";
import "./daemons";
import "./jobs";
import "../tagSynonyms";
import "../userStatuses";
