import type { Meteor } from "meteor/meteor";
import type React from "react";
import { useCallback, useRef } from "react";
import FormControl from "react-bootstrap/FormControl";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import updateProfile from "../../../../methods/updateProfile";
import SaveStatus, { type SaveState, useSaveStatus } from "../../SaveStatus";

// Sits at the right-hand end of the label's line, as LabelRow would put it,
// without wrapping upstream's label
const StatusBesideLabel = styled.span`
  float: right;
  line-height: ${1.5 / 0.875};
`;

const FieldStatus = ({ state }: { state: SaveState }) => (
  <StatusBesideLabel>
    <SaveStatus state={state} />
  </StatusBesideLabel>
);

// The fork saves each of OwnProfilePage's text fields when it loses focus
// (or on Enter) instead of with a Save button. The page spreads inputProps
// onto each field and puts status after its label (and the display name's
// feedback after its input). Upstream's draft #2773 autosaves on blur itself,
// so this goes once that lands.
const useProfileAutosave = (
  initialUser: Meteor.User,
  displayName: string,
  phoneNumber: string,
  dingwordsFlat: string,
) => {
  const { t } = useTranslation();
  const [displayNameStatus, trackDisplayName] = useSaveStatus();
  const [phoneNumberStatus, trackPhoneNumber] = useSaveStatus();
  const [dingwordsStatus, trackDingwords] = useSaveStatus();

  // updateProfile takes all three text fields at once, so each save sends
  // what was last saved for the other two
  const saved = useRef({
    displayName: initialUser.displayName ?? "",
    phoneNumber: initialUser.phoneNumber ?? "",
    dingwords: initialUser.dingwords ?? [],
  });
  const saveProfileField = useCallback(
    (
      field: "displayName" | "phoneNumber" | "dingwords",
      track: ReturnType<typeof useSaveStatus>[1],
    ) => {
      const next = {
        ...saved.current,
        displayName:
          field === "displayName"
            ? displayName.trim()
            : saved.current.displayName,
        phoneNumber:
          field === "phoneNumber"
            ? phoneNumber.trim()
            : saved.current.phoneNumber,
        dingwords:
          field === "dingwords"
            ? dingwordsFlat
                .split(",")
                .map((x) => x.trim().toLowerCase())
                .filter((x) => x.length > 0)
            : saved.current.dingwords,
      };
      if (JSON.stringify(next) === JSON.stringify(saved.current)) return;
      if (next.displayName === "") return;
      track((done) => {
        updateProfile.call(
          {
            displayName: next.displayName,
            phoneNumber: next.phoneNumber !== "" ? next.phoneNumber : undefined,
            dingwords: next.dingwords,
          },
          (error) => {
            if (!error) saved.current = next;
            done(error);
          },
        );
      });
    },
    [displayName, phoneNumber, dingwordsFlat],
  );
  const saveOnEnter = useCallback(
    (save: () => void) => (e: React.KeyboardEvent) => {
      if (e.key === "Enter") save();
    },
    [],
  );
  const saveDisplayName = useCallback(
    () => saveProfileField("displayName", trackDisplayName),
    [saveProfileField, trackDisplayName],
  );
  const savePhoneNumber = useCallback(
    () => saveProfileField("phoneNumber", trackPhoneNumber),
    [saveProfileField, trackPhoneNumber],
  );
  const saveDingwords = useCallback(
    () => saveProfileField("dingwords", trackDingwords),
    [saveProfileField, trackDingwords],
  );

  // Spread after upstream's own placeholder, so this one wins
  const dingwordsPlaceholder: { placeholder?: string } = {
    placeholder: t(
      "profile.dingwords.placeholder",
      "e.g. cryptic, akari, REO Speedwagon lyrics",
    ),
  };

  return {
    displayName: {
      status: <FieldStatus state={displayNameStatus} />,
      inputProps: {
        isInvalid: displayName.trim() === "",
        onBlur: saveDisplayName,
        onKeyDown: saveOnEnter(saveDisplayName),
      },
      feedback: (
        <FormControl.Feedback type="invalid">
          {t("profile.displayName.empty", "Display name must not be empty")}
        </FormControl.Feedback>
      ),
    },
    phoneNumber: {
      status: <FieldStatus state={phoneNumberStatus} />,
      inputProps: {
        onBlur: savePhoneNumber,
        onKeyDown: saveOnEnter(savePhoneNumber),
      },
    },
    dingwords: {
      status: <FieldStatus state={dingwordsStatus} />,
      inputProps: {
        onBlur: saveDingwords,
        onKeyDown: saveOnEnter(saveDingwords),
        ...dingwordsPlaceholder,
      },
    },
  };
};

export default useProfileAutosave;
