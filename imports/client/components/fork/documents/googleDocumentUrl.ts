import type { Meteor } from "meteor/meteor";
import type { GoogleDocumentType } from "../../../../lib/models/Documents";

// The URL a Google document opens at, as DocumentDisplay builds it, for fork
// code that links to the document itself (the puzzle page's copy-link
// button); undefined for a type we can't link to.
export const googleDocumentUrl = (
  document: GoogleDocumentType,
  user: Meteor.User,
) => {
  // If the user has linked their Google account, try to force usage of that specific account.
  // Otherwise, they may open the document anonymously. If the user isn't signed in, they will be
  // redirected to the default account in their browser session anyway.
  const authUserParam = user.googleAccount
    ? `authuser=${user.googleAccount}&`
    : "";
  switch (document.value.type) {
    case "spreadsheet":
      return `https://docs.google.com/spreadsheets/d/${document.value.id}/edit?${authUserParam}ui=2&rm=embedded&gid=0#gid=0`;
    case "document":
      return `https://docs.google.com/document/d/${document.value.id}/edit?${authUserParam}ui=2&rm=embedded#gid=0`;
    default:
      return undefined;
  }
};
