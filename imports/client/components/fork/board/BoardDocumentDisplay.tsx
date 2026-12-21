import type { Meteor } from "meteor/meteor";
import { faDiagramProject } from "@fortawesome/free-solid-svg-icons/faDiagramProject";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import styled from "styled-components";
import type {
  BoardDocumentType,
  DocumentType,
} from "../../../../lib/models/Documents";
import boardToken from "../../../../methods/boardToken";
import { setBoardFrame } from "../../../boardFrame";

type DisplayMode = "link" | "embed";

// DocumentDisplay's own pieces, handed over by it (import/no-cycle)
type DocumentUi = {
  StyledIframe: ComponentType<ComponentProps<"iframe">>;
  DocumentMessage: ComponentType<{ children?: ReactNode }>;
};

const StyledBoardLink = styled(Link)`
  display: inline-block;
  font-weight: bold;
  white-space: nowrap;
`;

// What a link into the board page may ask it to show, passed on to the
// board as-is
const BOARD_PASSTHROUGH_PARAMS = ["comment", "puzzle", "node", "v"];

// The board's page with the viewer's token and whatever the page's own URL
// asks the board to show
const boardDocumentUrl = (
  document: BoardDocumentType,
  token: string,
  params: URLSearchParams,
) => {
  const url = new URL(document.value.url);
  url.searchParams.set("token", token);
  for (const name of BOARD_PASSTHROUGH_PARAMS) {
    const value = params.get(name);
    if (value !== null) url.searchParams.set(name, value);
  }
  return url.toString();
};

const BoardDocumentDisplay = ({
  document,
  displayMode,
  ui,
}: {
  document: BoardDocumentType;
  displayMode: DisplayMode;
  ui: DocumentUi;
}) => {
  const { StyledIframe, DocumentMessage } = ui;
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { hunt, puzzle } = document;
  const mintToken = useCallback(
    () =>
      boardToken.callPromise({
        huntId: hunt,
        ...(puzzle ? { puzzleId: puzzle } : {}),
      }),
    [hunt, puzzle],
  );

  // The token the iframe is opened with. Renewals go to the iframe by
  // message instead, so its src (and so the board) never reloads.
  const [initialToken, setInitialToken] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (displayMode !== "embed") return undefined;
    let cancelled = false;
    void mintToken().then(
      (token) => {
        if (!cancelled) setInitialToken(token);
      },
      (err: Meteor.Error) => {
        if (!cancelled) setError(err.reason ?? err.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [displayMode, mintToken]);

  // The board asks for a fresh token before its one runs out. Only the
  // board's own origin is answered, and the answer goes back to whoever
  // asked, at that origin.
  const boardOrigin = useMemo(
    () => new URL(document.value.url).origin,
    [document.value.url],
  );
  useEffect(() => {
    if (displayMode !== "embed") return undefined;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== boardOrigin) return;
      const data = event.data as { t?: unknown } | null;
      if (data?.t !== "token" || !event.source) return;
      // A cross-origin frame's window only lets us post to it
      const source = event.source as WindowProxy;
      void mintToken().then(
        (token) => {
          source.postMessage({ t: "token", token }, event.origin);
        },
        () => {
          // The board shows its own "reload" notice once the token runs out
        },
      );
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
    };
  }, [displayMode, boardOrigin, mintToken]);

  const url = useMemo(
    () =>
      initialToken
        ? boardDocumentUrl(document, initialToken, searchParams)
        : undefined,
    [document, initialToken, searchParams],
  );

  // Kept so the page around it can ask the board to show a comment
  const registerFrame = useCallback(
    (element: HTMLIFrameElement | null) => {
      setBoardFrame(element, boardOrigin);
      return () => setBoardFrame(null, boardOrigin);
    },
    [boardOrigin],
  );

  const title = t("board.title", "Board");
  switch (displayMode) {
    case "link":
      return (
        <StyledBoardLink to={`/hunts/${hunt}/board`}>
          <FontAwesomeIcon icon={faDiagramProject} /> <span>{title}</span>
        </StyledBoardLink>
      );
    case "embed":
      if (error) {
        return (
          <DocumentMessage>
            {t("board.openFailed", "Couldn't open the board")}: {error}
          </DocumentMessage>
        );
      }
      if (!url) {
        return (
          <DocumentMessage>
            {t("board.opening", "Opening the board")}...
          </DocumentMessage>
        );
      }
      return <StyledIframe title={title} src={url} ref={registerFrame} />;
    default:
      return (
        <DocumentMessage>Unknown displayMode {displayMode}</DocumentMessage>
      );
  }
};

// DocumentDisplay's case for the fork's board documents: the board's page
// embedded with a token, or a link to the hunt's board page. Anything else
// is left to DocumentDisplay.
export const forkDocumentDisplay = (
  document: DocumentType,
  displayMode: DisplayMode,
  ui: DocumentUi,
) =>
  document.provider === "board" ? (
    <BoardDocumentDisplay
      document={document}
      displayMode={displayMode}
      ui={ui}
    />
  ) : undefined;
