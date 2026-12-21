import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { faPuzzlePiece } from "@fortawesome/free-solid-svg-icons/faPuzzlePiece";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useCallback, useState } from "react";
import DropdownItem from "react-bootstrap/DropdownItem";
import Toast from "react-bootstrap/Toast";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SUPPRESS_ALL_DINGWORDS } from "../../../../lib/fork/dingwordMatch";
import type { HuntType } from "../../../../lib/models/Hunts";
import type { PuzzleNotificationType } from "../../../../lib/models/PuzzleNotifications";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import dismissPuzzleNotification from "../../../../methods/dismissPuzzleNotification";
import suppressDingwordsForPuzzle from "../../../../methods/suppressDingwordsForPuzzle";
import CalendarTime from "../../CalendarTime";
import SpinnerTimer from "../../SpinnerTimer";
import {
  CappedToastBody,
  MAX_MUTE_ITEMS,
  MuteDingwordItem,
  ToastSettings,
  ToastTimestamp,
} from "./toastChrome";

// How long an ephemeral puzzle notification stays up before dismissing itself.
const EPHEMERAL_LINGER_PERIOD = 5000;

// A notification about a puzzle rather than a chat message: a new puzzle, or
// a tag added that matches the user's dingwords
const PuzzleNotificationToast = ({
  pn,
  hunt,
  puzzle,
}: {
  pn: PuzzleNotificationType;
  hunt: HuntType;
  puzzle: PuzzleType;
}) => {
  const id = pn._id;
  const dismiss = useCallback(
    () => dismissPuzzleNotification.call({ puzzleNotificationId: id }),
    [id],
  );

  const { t } = useTranslation();

  const ephemeral = pn.ephemeral ?? false;
  const [shownAt] = useState(() => Date.now());

  // A tag that matched dingwords can mute them here, as a chat ding can
  const suppressed = useTracker(
    () => Meteor.user()?.suppressedDingwords?.[pn.hunt]?.[pn.puzzle] ?? [],
    [pn.hunt, pn.puzzle],
  );
  const muteableWords = suppressed.includes(SUPPRESS_ALL_DINGWORDS)
    ? []
    : (pn.dingwords ?? [])
        .filter((word) => !suppressed.includes(word))
        .slice(0, MAX_MUTE_ITEMS);
  const [muting, setMuting] = useState(false);
  const muteForPuzzle = useCallback(
    (dingword?: string) => {
      setMuting(true);
      suppressDingwordsForPuzzle.call(
        {
          hunt: pn.hunt,
          puzzle: pn.puzzle,
          ...(dingword === undefined ? {} : { dingword }),
          dismissUntil: pn.createdAt,
        },
        (error) => {
          setMuting(false);
          if (!error) dismiss();
        },
      );
    },
    [pn.hunt, pn.puzzle, pn.createdAt, dismiss],
  );
  const muteAllForPuzzle = useCallback(() => {
    muteForPuzzle();
  }, [muteForPuzzle]);

  return (
    <Toast
      onClose={dismiss}
      className={`text-bg-${pn.background}`}
      delay={EPHEMERAL_LINGER_PERIOD}
      autohide={ephemeral}
    >
      <Toast.Header>
        <FontAwesomeIcon icon={faPuzzlePiece} className="me-2" />
        <strong className="me-auto">
          <Link
            to={`/hunts/${hunt._id}/puzzles/${puzzle._id}`}
            onClick={dismiss}
          >
            {puzzle.title}
          </Link>
        </strong>
        <ToastTimestamp>
          <CalendarTime date={pn.createdAt} />
        </ToastTimestamp>
        {ephemeral && (
          <SpinnerTimer
            className="ms-3"
            width={16}
            height={16}
            startTime={shownAt}
            endTime={shownAt + EPHEMERAL_LINGER_PERIOD}
          />
        )}
        {muteableWords.length > 0 && (
          <ToastSettings id={`puzzle-settings-${pn._id}`}>
            <DropdownItem disabled={muting} onClick={muteAllForPuzzle}>
              <Trans
                i18nKey="notification.chat.muteAllForPuzzle"
                t={t}
                defaults="Mute <strong>all</strong> dingwords for this puzzle"
                components={{ strong: <strong /> }}
              />
            </DropdownItem>
            {muteableWords.map((word) => (
              <MuteDingwordItem
                key={word}
                word={word}
                disabled={muting}
                onMute={muteForPuzzle}
              />
            ))}
          </ToastSettings>
        )}
      </Toast.Header>
      <CappedToastBody>{pn.content}</CappedToastBody>
    </Toast>
  );
};

export default PuzzleNotificationToast;
