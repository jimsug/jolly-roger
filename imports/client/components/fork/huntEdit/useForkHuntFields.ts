import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useMemo, useState } from "react";
import type { FormControlProps } from "react-bootstrap/FormControl";
import {
  DEFAULT_HUNT_TAGS,
  parseInitialTags,
} from "../../../../lib/defaultHuntTags";
import type {
  EditableHuntType,
  HuntType,
  SavedDiscordObjectType,
} from "../../../../lib/models/Hunts";
import Settings from "../../../../lib/models/Settings";
import settingsByName from "../../../../lib/publications/settingsByName";
import useTypedSubscribe from "../../../hooks/useTypedSubscribe";

const emptyToUndefined = (value: string): string | undefined =>
  value === "" ? undefined : value;

// The fork's hunt fields on HuntEditPage: their state, and what they add to
// the saved hunt (values) and to a new hunt's create call (createExtras).
const useForkHuntFields = (
  huntId: string | undefined,
  hunt: HuntType | null | undefined,
) => {
  // New hunts start with the admin-configured default tags, falling back to
  // the built-in list. Until the field is edited we send nothing and let the
  // server apply the same default, so the two can't disagree.
  useTypedSubscribe(huntId ? undefined : settingsByName, {
    name: "server.settings",
  });
  const defaultInitialTags = useTracker(() => {
    const setting = Settings.findOne({ name: "server.settings" });
    return setting?.value.defaultHuntTags ?? DEFAULT_HUNT_TAGS.join(", ");
  }, []);

  const [initialTags, setInitialTags] = useState<string | undefined>(undefined);
  const [moreInfo, setMoreInfo] = useState(hunt?.moreInfo ?? "");
  const [allowUnlockablePuzzles, setAllowUnlockablePuzzles] = useState(
    hunt?.allowUnlockablePuzzles ?? false,
  );
  const [allowVoiceDingwords, setAllowVoiceDingwords] = useState(
    hunt?.allowVoiceDingwords ?? false,
  );
  const [isArchived, setIsArchived] = useState(hunt?.isArchived ?? false);
  const [archivedHuntUrl, setArchivedHuntUrl] = useState(
    hunt?.archivedHuntUrl ?? "",
  );
  const [customLinkName, setCustomLinkName] = useState(
    hunt?.customLinkName ?? "",
  );
  const [customLinkUrl, setCustomLinkUrl] = useState(hunt?.customLinkUrl ?? "");
  const [customLinkEmbed, setCustomLinkEmbed] = useState(
    hunt?.customLinkEmbed ?? false,
  );
  const [puzzleCreationDiscordChannel, setPuzzleCreationDiscordChannel] =
    useState(hunt?.puzzleCreationDiscordChannel);

  const onInitialTagsChanged = useCallback<
    NonNullable<FormControlProps["onChange"]>
  >((e) => {
    setInitialTags(e.currentTarget.value);
  }, []);

  const onMoreInfoChanged = useCallback<
    NonNullable<FormControlProps["onChange"]>
  >((e) => {
    setMoreInfo(e.currentTarget.value);
  }, []);

  const onAllowUnlockablePuzzlesChanged = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setAllowUnlockablePuzzles(e.currentTarget.checked);
    },
    [],
  );

  const onAllowVoiceDingwordsChanged = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setAllowVoiceDingwords(e.currentTarget.checked);
    },
    [],
  );

  const onIsArchivedChanged = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setIsArchived(e.currentTarget.checked);
    },
    [],
  );

  const onArchivedHuntUrlChanged = useCallback<
    NonNullable<FormControlProps["onChange"]>
  >((e) => {
    setArchivedHuntUrl(e.currentTarget.value);
  }, []);

  const onCustomLinkNameChanged = useCallback<
    NonNullable<FormControlProps["onChange"]>
  >((e) => {
    setCustomLinkName(e.currentTarget.value);
  }, []);

  const onCustomLinkUrlChanged = useCallback<
    NonNullable<FormControlProps["onChange"]>
  >((e) => {
    setCustomLinkUrl(e.currentTarget.value);
  }, []);

  const onCustomLinkEmbedChanged = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setCustomLinkEmbed(e.currentTarget.checked);
    },
    [],
  );

  const onPuzzleCreationDiscordChannelChanged = useCallback(
    (next: SavedDiscordObjectType | undefined) => {
      setPuzzleCreationDiscordChannel(next);
    },
    [],
  );

  // Spread into the hunt the form saves
  const values = useMemo(
    () =>
      ({
        moreInfo: emptyToUndefined(moreInfo),
        allowUnlockablePuzzles,
        allowVoiceDingwords,
        isArchived,
        archivedHuntUrl: emptyToUndefined(archivedHuntUrl),
        customLinkName: emptyToUndefined(customLinkName),
        customLinkUrl: emptyToUndefined(customLinkUrl),
        customLinkEmbed,
        puzzleCreationDiscordChannel,
      }) satisfies Partial<EditableHuntType>,
    [
      moreInfo,
      allowUnlockablePuzzles,
      allowVoiceDingwords,
      isArchived,
      archivedHuntUrl,
      customLinkName,
      customLinkUrl,
      customLinkEmbed,
      puzzleCreationDiscordChannel,
    ],
  );

  // Spread into createHunt's argument only
  const createExtras = useMemo(
    () => ({
      initialTags:
        initialTags === undefined ? undefined : parseInitialTags(initialTags),
    }),
    [initialTags],
  );

  const fields = {
    isNew: !huntId,
    initialTags,
    defaultInitialTags,
    onInitialTagsChanged,
    moreInfo,
    onMoreInfoChanged,
    allowUnlockablePuzzles,
    onAllowUnlockablePuzzlesChanged,
    allowVoiceDingwords,
    onAllowVoiceDingwordsChanged,
    isArchived,
    onIsArchivedChanged,
    archivedHuntUrl,
    onArchivedHuntUrlChanged,
    customLinkName,
    onCustomLinkNameChanged,
    customLinkUrl,
    onCustomLinkUrlChanged,
    customLinkEmbed,
    onCustomLinkEmbedChanged,
    puzzleCreationDiscordChannel,
    onPuzzleCreationDiscordChannelChanged,
  };

  return { values, createExtras, fields };
};

export type ForkHuntFieldsState = ReturnType<typeof useForkHuntFields>;

export default useForkHuntFields;
