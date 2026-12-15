import { faSpinner } from "@fortawesome/free-solid-svg-icons/faSpinner";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { TFunction } from "i18next";
import type React from "react";
import Badge from "react-bootstrap/Badge";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import {
  VOICE_SPEAKER_DOWNLOAD_BYTES,
  VOICE_TRANSCRIBER_DOWNLOAD_BYTES,
} from "../../lib/voiceModel";
import { BENCHMARK_MAX_RTF, browserName } from "../voice/capability";
import type { DeviceStatus } from "../voice/useDeviceCheck";

const Box = styled.div`
  border: 1px solid var(--bs-border-color);
  border-radius: var(--bs-border-radius);
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 1rem;
  padding: 0.5rem 0.75rem;

  & + & {
    border-top: 1px solid var(--bs-border-color);
  }
`;

const RowLabel = styled.div`
  font-weight: 600;
  flex: 0 0 9.5rem;
`;

const RowBody = styled.div`
  flex: 1 1 14rem;
`;

// One more line under the device's status, about what's set up on it
export const StatusRow = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <Row>
    <RowLabel>{label}</RowLabel>
    <RowBody>{children}</RowBody>
  </Row>
);

// What the check downloads the first time, and what a voice sample adds
export const megabytes = () =>
  Math.round(VOICE_TRANSCRIBER_DOWNLOAD_BYTES / 1e6);
export const sampleMegabytes = () =>
  Math.round(VOICE_SPEAKER_DOWNLOAD_BYTES / 1e6);

type StatusText = {
  badge?: { label: string; bg: string; text?: "dark" };
  line?: string;
};

// What the profile says about this device, by its status. on is the
// account's transcribe switch, which changes what "not set up" means.
export function deviceStatusText(
  status: DeviceStatus,
  on: boolean,
  t: TFunction,
  userAgent = navigator.userAgent,
): StatusText {
  switch (status.kind) {
    case "notSetUp":
      return on
        ? {
            badge: {
              label: t("profile.voice.status.notSetUp", "Not set up"),
              bg: "warning",
              text: "dark",
            },
            line: t(
              "profile.voice.status.notSetUpOn",
              "On for your account, but not listening on this device yet.",
            ),
          }
        : {
            badge: {
              label: t("profile.voice.status.notSetUp", "Not set up"),
              bg: "secondary",
            },
            line: t(
              "profile.voice.status.notSetUpOff",
              "Turning it on checks this device first (about {{megabytes}} MB the first time).",
              { megabytes: megabytes() },
            ),
          };
    case "checking":
      return {
        line: t(
          "profile.voice.status.checking",
          "Checking… the first time downloads about {{megabytes}} MB.",
          { megabytes: megabytes() },
        ),
      };
    case "ready": {
      const ready = {
        label: t("profile.voice.status.ready", "Ready"),
        bg: "success",
      };
      let line: string;
      if (status.engine === "webspeech" || !status.benchmark) {
        line = t(
          "profile.voice.status.readyWebSpeech",
          "Uses your browser's on-device speech recognition. A voice sample and reading dingwords aloud need a faster device.",
        );
      } else {
        const seconds = (status.benchmark.ms / 1000).toFixed(1);
        line =
          status.benchmark.device === "webgpu"
            ? t(
                "profile.voice.status.readyGpu",
                "{{seconds}} s for 11 s of speech, on the GPU.",
                { seconds },
              )
            : t(
                "profile.voice.status.readyCpu",
                "{{seconds}} s for 11 s of speech.",
                { seconds },
              );
      }
      const then = status.checkedIn && browserName(status.checkedIn);
      if (then && then !== browserName(userAgent)) {
        line = `${line} ${t("profile.voice.status.checkedIn", "Checked on {{browser}}.", { browser: then })}`;
      }
      return { badge: ready, line };
    }
    case "failed":
      return {
        badge: {
          label: t("profile.voice.status.stopped", "Stopped"),
          bg: "danger",
        },
        line: t(
          "profile.voice.status.failed",
          "It stopped working in a call. Check again to turn it back on.",
        ),
      };
    case "unavailable":
      switch (status.why) {
        case "noModel":
          return {
            badge: {
              label: t("profile.voice.status.unavailable", "Unavailable"),
              bg: "secondary",
            },
            line: t(
              "profile.voice.status.noModel",
              "The speech model isn't installed on this server yet. An admin can install it from the Setup page.",
            ),
          };
        case "error":
          return {
            badge: {
              label: t("profile.voice.status.couldNotCheck", "Couldn't check"),
              bg: "secondary",
            },
            line: t(
              "profile.voice.status.checkFailed",
              "The check couldn't run: {{message}}. Check again, or try later.",
              {
                message: status.message,
                interpolation: { escapeValue: false },
              },
            ),
          };
        case "tooSlow":
          return {
            badge: {
              label: t("profile.voice.status.tooSlow", "Too slow"),
              bg: "secondary",
            },
            line: t(
              "profile.voice.status.tooSlowLine",
              "Took {{seconds}} s for 11 s of speech; it needs under {{limit}} s.",
              {
                seconds: (status.benchmark.ms / 1000).toFixed(1),
                limit: (11 * BENCHMARK_MAX_RTF).toFixed(1),
              },
            ),
          };
        case "probablyTooSlow": {
          const { memoryGb, cores } = status.preScreen;
          let line: string;
          if (memoryGb !== undefined) {
            line = t(
              "profile.voice.status.memory",
              "It has {{gb}} GB of memory.",
              { gb: memoryGb },
            );
          } else if (typeof cores === "number") {
            line = t(
              "profile.voice.status.cores",
              "It has {{cores}} cores and no GPU the browser can use.",
              { cores },
            );
          } else {
            line = t(
              "profile.voice.status.noGpu",
              "It has no GPU the browser can use, and doesn't say how many cores.",
            );
          }
          return {
            badge: {
              label: t(
                "profile.voice.status.probablyTooSlow",
                "Probably too slow",
              ),
              bg: "secondary",
            },
            line,
          };
        }
        default:
          return status satisfies never;
      }
    default:
      return status satisfies never;
  }
}

// Where this device stands, in a box that more rows can join
const VoiceDeviceStatus = ({
  status,
  on,
  id,
  children,
}: {
  status: DeviceStatus;
  on: boolean;
  // For the status line, to describe a control by
  id?: string;
  // More StatusRows
  children?: React.ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <Box>
      <StatusRow label={t("profile.voice.thisDevice", "This device")}>
        <DeviceStatusLine status={status} on={on} id={id} />
      </StatusRow>
      {children}
    </Box>
  );
};

// The status itself, in an <output> so the check's progress and result are
// read out as they change
export const DeviceStatusLine = ({
  status,
  on,
  id,
}: {
  status: DeviceStatus;
  on: boolean;
  id?: string;
}) => {
  const { t } = useTranslation();
  const { badge, line } = deviceStatusText(status, on, t);
  return (
    <output className="d-block" id={id}>
      {status.kind === "checking" ? (
        <FontAwesomeIcon icon={faSpinner} spin className="me-2" />
      ) : null}
      {badge ? (
        <Badge bg={badge.bg} text={badge.text} className="me-2">
          {badge.label}
        </Badge>
      ) : null}
      {line}
    </output>
  );
};

export default VoiceDeviceStatus;
