import type { DocumentType } from "../models/Documents";

// Whether a document is a Google spreadsheet. With the fork's board
// provider beside Google's, a document's value only has a type once it's
// known to be Google's.
export const isGoogleSpreadsheet = (document: DocumentType) =>
  document.provider === "google" && document.value.type === "spreadsheet";
