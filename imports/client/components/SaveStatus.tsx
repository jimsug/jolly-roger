import type { Meteor } from "meteor/meteor";
import { faCheck } from "@fortawesome/free-solid-svg-icons/faCheck";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

// How long "Saved" stays up
const SAVED_MS = 2000;

// The state of one field's save on change, and a way to run one: pass it a
// function that starts the save and calls back when it's done, as a Meteor
// method's call does
export function useSaveStatus(): [
  SaveState,
  (save: (done: (error?: Error | Meteor.Error) => void) => void) => void,
] {
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const track = useCallback(
    (save: (done: (error?: Error | Meteor.Error) => void) => void) => {
      clearTimeout(timer.current);
      setState({ kind: "saving" });
      save((error) => {
        if (error) {
          setState({
            kind: "error",
            message:
              ("reason" in error ? error.reason : undefined) ?? error.message,
          });
          return;
        }
        setState({ kind: "saved" });
        timer.current = setTimeout(() => setState({ kind: "idle" }), SAVED_MS);
      });
    },
    [],
  );
  return [state, track];
}

const Status = styled.output<{ $error: boolean }>`
  font-size: 0.875em;
  color: ${({ $error }) =>
    $error
      ? "var(--bs-danger-text-emphasis)"
      : "var(--bs-success-text-emphasis)"};
`;

// Saving, saved or why not, beside the field it's for. Always there, empty
// when there's nothing to say, so screen readers hear it change.
const SaveStatus = ({ state }: { state: SaveState }) => {
  const { t } = useTranslation();
  let text: React.ReactNode = null;
  switch (state.kind) {
    case "idle":
      break;
    case "saving":
      text = `${t("common.saving", "Saving")}…`;
      break;
    case "saved":
      text = (
        <>
          <FontAwesomeIcon icon={faCheck} className="me-1" />
          {t("profile.saved", "Saved")}
        </>
      );
      break;
    case "error":
      text = `${t("common.saveFailed", "Saving failed")}: ${state.message}`;
      break;
    default:
      state satisfies never;
  }
  return <Status $error={state.kind === "error"}>{text}</Status>;
};

export default SaveStatus;

// A field's label with its save status at the other end
export const LabelRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
`;
