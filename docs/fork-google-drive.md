---
files:
  - imports/client/components/HuntListPage.tsx
  - imports/client/components/fork/huntList/DocumentCachePurgeButton.tsx
  - imports/client/components/fork/profile/LinkAccountsNudges.tsx
  - imports/client/components/LinkAccountsNudge.tsx
  - imports/lib/imageUploads.ts
  - imports/lib/unlinkedServices.ts
  - imports/server/accountForGoogleInvitation.ts
  - imports/server/addPuzzle.ts
  - imports/server/assertUploadableImageType.ts
  - imports/server/daemons/documentCache.ts
  - imports/server/documentCache.ts
  - imports/server/fork/purgeHunt.ts
  - imports/server/getS3UploadParams.ts
  - imports/server/hooks/DocumentCacheHooks.ts
  - imports/server/jobs/purgeHunt.ts
  - imports/server/jobs/purgeHuntDocumentCache.ts
  - imports/server/methods/createHunt.ts
  - imports/server/methods/purgeHuntDocumentCache.ts
  - imports/server/methods/updatePuzzle.ts
  - imports/server/models/CachedDocuments.ts
  - imports/server/fork/documentCacheSource.ts
  - imports/server/fork/gdrive.ts
  - imports/server/fork/gdriveSeams.ts
  - imports/server/fork/newPuzzleLock.ts
  - imports/server/fork/storedImages.ts
updated: 2026-12-21T07:22:00Z
---

# Google Drive: what the fork adds

This extends [google-drive.md](google-drive.md), which is upstream's and
describes the integration as upstream has it. Each section below adds to, or
replaces a passage of, the upstream section it names.

## Google OAuth

When someone signs in with Google from an invite link and no account is linked
to that Google account yet, `accountForGoogleInvitation`
(`imports/server/accountForGoogleInvitation.ts`) looks for an account with the
Google profile's address. If Google has verified that address
(`verified_email` in the OAuth service data), it takes that account over,
linking the Google account and logging in to it, when the address is verified
there too, or when the account is an unclaimed placeholder: the one
`addUserToHunt` creates when an operator adds someone by email, which nobody
has ever signed in to and which has no password and no Google account. If that
account already has a different Google account linked, the sign-in is refused
with a message saying to sign in with that Google account, or to sign in
another way and link this one from the profile page, rather than replacing the
link. Claiming a placeholder this way also clears its enrolment and password
reset tokens, so the original invite link can't then set a password on it. An
account that has the address unverified and has been signed in to is
left alone, since anyone can add any address to their own account from the
profile page, and so is any account when Google hasn't verified the address.
In those cases the Google sign-in gets a new account instead, without the
address, which Meteor won't let two accounts share.

Until a hunter links Google, and Discord when the server has it set up, the
navbar shows a red count by their name and a dot by "My profile", and the
profile page asks them to link each one (`LinkAccountsNudge.tsx`, and
`fork/profile/LinkAccountsNudges.tsx` on the profile). Drive
activity feeds presence and the document cache, so an unlinked Google account
leaves both incomplete.

## File lifecycle

The fork's version of a passage in this section:

unlike `HuntFolders`, is published to clients). `Documents` is shared with the
board provider (`provider: "board"`, see `docs/board-provider.md`), so every
Drive-side lookup selects `provider: "google"`: the activity fetcher, the
purge job, `destroyPuzzle`/`undestroyPuzzle`, `copySheets` and the Drive
reorganiser all leave board documents alone. If Jolly Roger is configured

Files are named after their puzzle with a `↔️` prefix (`forkPuzzleDocumentName`,
which upstream's `puzzleDocumentName` defers to),
which keeps them recognisable in Drive's recents list; the same name is applied
when a puzzle is renamed.

The hidden puzzle behind a hunt's whiteboard (`kind: "whiteboard"`) never gets a
document: it's created without one, the methods that would make one refuse it,
and the cache sweep doesn't count it as puzzle activity.

### Document cache

Creating a file costs a few Drive round trips (the create or copy, the Sheets
property update and the permission grant), and that is what someone adding a
puzzle waits on. To take it off the critical path, each hunt keeps a stock of
cached documents, tracked in the server-only `CachedDocuments` model
(`jr_cached_documents`) and managed by `imports/server/documentCache.ts`.
Cached documents are created through the same `createDocument` as any other
document (so they get the template, the external URL setting and the sharing
permission) in the hunt's folder, named `[CACHED] SPREADSHEET - DO NOT DELETE`
and so on.

`ensureDocument` asks the fork's document sources first (`insertSourcedDocument`
in `imports/server/fork/gdriveSeams.ts`), and the document cache is one
(`imports/server/fork/documentCacheSource.ts`). It claims the oldest available
cached document of the requested
type by deleting its cache row in one atomic operation, then renames the file to
the puzzle's title and attaches it to the puzzle. The rename doubles as a check
that the file still exists: if Drive reports it gone (someone deleted it
despite the name), the puzzle gets a freshly created file instead, since nothing
would repair a puzzle attached to a dead file later. Only when the document
cache has nothing of that type does it create a file on the spot. If the puzzle
then fails to save, `deleteUnusedDocument` (`imports/server/fork/gdrive.ts`)
takes the file back out of Drive. In
the same spirit, `createDocument` deletes a file whose follow-up calls (the
Sheets property update or the sharing permission) fail, so a misconfigured
install doesn't strand a shared file on every attempt.

The cache aims to hold 15 spreadsheets and 1 document per hunt, and a type is
topped up only once it has fallen more than 3 below its target (or is nearly
empty), so a trickle of puzzle creations doesn't cost a Drive round trip each.
Refills run when a puzzle is created or solved (`DocumentCacheHooks`), when a
hunt is created, and from a background sweep
(`imports/server/daemons/documentCache.ts`) at startup and every 13 minutes
thereafter (a prime, so the sweep doesn't keep lining up with other periodic
work). The sweep only tops up hunts with a puzzle created or changed in
the last 30 days: a hunt without any puzzles is either brand new (hunt creation
pre-fills it) or has been purged, and the sweep shouldn't undo a purge, while a
hunt that has gone quiet is over whether or not it has been archived. The
puzzle hooks still refill any hunt as soon as a puzzle is created or solved
there. A refill holds a per-hunt lock, renewed on a timer for as long as it
runs, so that multiple servers don't double up even when Drive is slow; it
pauses between creations to stay under Drive's rate limits, skips archived and
deleted hunts, and does nothing at all when the Drive client isn't configured
or the `disable.google` feature flag is set.

A failed creation ends that type's refill and starts a backoff for that hunt
and type (`documentCacheBackoffMs`): no refill, from the sweep or the hooks,
tries it again for one sweep interval, then twice that after the next failure,
doubling up to four hours. Failing to make the hunt's Drive folder counts as a
failed creation for every type that was due. The first failure is logged as an
error and the repeats as warnings, and the next successful creation clears the
backoff. The backoff lives in each server's memory, so a restart forgets it, and new puzzles
still get a file created on the spot while their hunt's cache is empty.

The `disable.gdrive_document_cache` circuit breaker switches off the document
cache alone: refills stop, and new puzzles get a file created on the spot
instead of claiming a cached document. Cached documents stay in place, ready
for when the cache is enabled again, and purging them still works.

Purging a hunt deletes its cached documents from Drive along with its
documents (and its boards from the board service, in between). The purge job does this as its last step, under the same per-hunt
lock, so a refill can't land between the files being deleted and the rows
being removed; with `disable.google` set the rows are removed and the files
left behind, as for the hunt's documents. Admins can also clear just the
document cache from the hunt list (the broom,
`fork/huntList/DocumentCachePurgeButton.tsx`). The `purgeHuntDocumentCache` method checks
that Drive is available and queues the `hunt.purgeDocumentCache` job
(`imports/server/jobs/purgeHuntDocumentCache.ts`), which deletes the unclaimed
cached documents from Drive and removes the rows. While the hunt has had puzzle
activity in the last 30 days and isn't archived, the cache refills on the next
pass, so this is mostly for archived hunts. Archiving a hunt stops refills but
leaves whatever is already cached in place.

Changing or clearing the spreadsheet or document template on the Setup page
(`configureGdriveTemplates`) drops every hunt's unclaimed cached documents of
that type, since they were copied from the old template and new puzzles should
get the new one (`dropCachedDocumentsOfType`). The rows go under each hunt's
cache lock, so a refill already running on that server finishes first and its
copies go too; the server logs how many were dropped. The change also clears
that server's backoffs for the type, since a broken template is the likeliest
reason for them (other servers wait theirs out). The templates are saved
before anything is dropped, so a failed drop is logged and the save still
stands. The files are then deleted from Drive in
the background (left behind with `disable.google` set), and the caches refill
from the new template on the next sweep or puzzle. Saving the same templates
again drops nothing.

## File permissions

The fork's version of a passage in this section:

`imports/server/gdrive.ts`. When a user is added to a new hunt
(`addUserToHunt`), links a new Google account (`linkUserGoogleAccount`), or
opens a puzzle page (`ensurePuzzleDocument`), it goes through
`queueHuntFolderPermission` (`imports/server/fork/gdrive.ts`), which starts the
grant without waiting for it, so
none of those wait on Drive. Grants already under way for the same user and
folder aren't started again, and a failed one is logged and tried again the
next time the user opens a puzzle.

## Activity tracking

When an edit can be attributed to a Jolly Roger user, the fetcher also records
it as that user's most recent puzzle interaction in the `UserStatuses` model
(`imports/server/recordPuzzleStatus.ts`), which feeds the hunter list's "last
active on" button, the puzzle list's viewers column and the board's puzzle
cards. That happens once per activity bucket, when the `DocumentActivities`
record is first inserted: every poll re-reads the same trailing window, and
each status write is published to everyone with those lists or a board open. Edits more than a few minutes old (a backfill
after an outage) and edits that can't be matched to a user don't get a status
row.

## Image uploads

The fork's version of a passage in this section:

methods to front the API methods of our Google Apps Script project. Both
methods refuse anyone who isn't a member of the document's hunt. For an image
inserted by URL, `insertDocumentImage` checks its type with a `HEAD` request
only when the URL is an object in our own image bucket (as an upload's is);
any other address someone types in is passed to the script as it is, and the
server never requests it, so the method can't be used to reach addresses only
the server can.

The fork's version of a passage in this section:

uploaded image files in S3. AWS credentials must be provided via the
environment (or some other ambient configuration, such as the EC2 instance
metadata service), and the bucket to use is configured by
`configureS3ImageBucket`. Assuming that's configured, the
`createDocumentImageUpload` Meteor method generates a pre-signed AWS URL that
can be used to upload images, which are then inserted by URL. Every upload
policy (`getS3UploadParams`, chat's included) takes a file of at most 10 MB
(`MAX_UPLOAD_BYTES`) and expires five minutes after it's handed out. The
upload is a `no-cors` POST, which can't see the bucket refuse a file, so
`InsertImage` (like chat's uploads) refuses one over 10 MB, as it would be
uploaded after any conversion, before posting it: the file field says "Images
can be at most 10 MB." Upstream's own check (`validateImageSize`, 20 MiB)
runs before either path, so a file over 20 MiB gets its message instead. The
object's key keeps only letters, digits, `.`, `_`
and `-` from the uploaded file's name (anything else becomes `_`), so a name
can't change the policy or break the image's address. The `InsertImage`
client-side flow still has fallback logic to upload directly in the event that
S3 is not configured. Additionally, Google Apps Script only supports PNG,
JPEG, and GIF images; the `InsertImage` flow automatically converts other
browser-renderable image formats (such as WebP, AVIF, or SVG) to PNG via
`<canvas>` prior to upload. The bucket only takes those three types:
`createDocumentImageUpload` (and `createChatImageUpload`, for chat images)
refuses any other `mimeType` through `assertUploadableImageType`, so an SVG,
which would run any script in it if its bucket address were opened, never gets
an upload.
