import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useId, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import type { FormControlProps } from "react-bootstrap/FormControl";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import installVoiceModelJob from "../../../../lib/jobs/installVoiceModel";
import Jobs from "../../../../lib/models/Jobs";
import Settings from "../../../../lib/models/Settings";
import jobsAll from "../../../../lib/publications/jobsAll";
import {
  VOICE_MODEL_ID,
  VOICE_MODEL_PREFIX,
  VOICE_SPEAKER_DOWNLOAD_BYTES,
  VOICE_TRANSCRIBER_DOWNLOAD_BYTES,
} from "../../../../lib/voiceModel";
import {
  DEFAULT_VOICE_SAMPLE_PASSAGE,
  MAX_VOICE_SAMPLE_PASSAGE_LENGTH,
} from "../../../../lib/voiceSamplePassage";
import configureVoiceSamplePassage from "../../../../methods/configureVoiceSamplePassage";
import installVoiceModel from "../../../../methods/installVoiceModel";
import voiceModelLocation from "../../../../methods/voiceModelLocation";
import useTypedSubscribe from "../../../hooks/useTypedSubscribe";
import ActionButtonRow from "../../ActionButtonRow";
import type { SetupUi } from "./setupUi";

const VoiceModelSection = ({ ui }: { ui: SetupUi }) => {
  const { Section, SectionHeader, SectionHeaderLabel } = ui;
  useTypedSubscribe(jobsAll);
  const { bucketConfigured, installedPrefix } = useTracker(() => {
    const installed = Settings.findOne({ name: "voice.model" });
    return {
      bucketConfigured: !!Settings.findOne({ name: "s3.image_bucket" })?.value
        .bucketName,
      installedPrefix:
        installed?.name === "voice.model" ? installed.value.prefix : undefined,
    };
  }, []);
  const job = useTracker(
    () =>
      Jobs.findOne(
        { type: installVoiceModelJob.name },
        { sort: { createdAt: -1 } },
      ),
    [],
  );
  const installed = installedPrefix === VOICE_MODEL_PREFIX;
  const installing = job?.status === "pending" || job?.status === "running";

  const [requestError, setRequestError] = useState<string>();
  const install = useCallback(() => {
    setRequestError(undefined);
    installVoiceModel.call((err) => {
      if (err) setRequestError(err.message);
    });
  }, []);

  // Whether this browser can load the files from the bucket, which needs a
  // CORS rule there allowing GET from this site
  const [check, setCheck] = useState<"checking" | "ok" | "failed">();
  const checkFromBrowser = useCallback(() => {
    setCheck("checking");
    void (async () => {
      try {
        const location = await voiceModelLocation.callPromise();
        const response = location
          ? await fetch(`${location.baseUrl}/${VOICE_MODEL_ID}/config.json`)
          : undefined;
        setCheck(response?.ok ? "ok" : "failed");
      } catch {
        setCheck("failed");
      }
    })();
  }, []);

  let badge: [string, string];
  if (installing) badge = ["info", "Installing"];
  else if (installed) badge = ["success", "Installed"];
  else badge = ["warning", "Not installed"];

  const progress = job?.result as
    | { filesCompleted?: number; filesTotal?: number }
    | undefined;
  const megabytes = Math.round(VOICE_TRANSCRIBER_DOWNLOAD_BYTES / 1e6);
  const speakerMegabytes = Math.round(VOICE_SPEAKER_DOWNLOAD_BYTES / 1e6);

  return (
    <Section id="voice-model">
      <SectionHeader>
        <SectionHeaderLabel>Voice dingwords model</SectionHeaderLabel>
        <Badge bg={badge[0]}>{badge[1]}</Badge>
      </SectionHeader>
      <p>
        Voice dingwords transcribe a speaker&apos;s own voice in their own
        browser, using a speech model that browsers load from the image bucket.
        Installing copies the model and the code that runs it into the bucket
        from Hugging Face and jsDelivr, checking each file against a pinned
        hash. A browser downloads about {megabytes} MB the first time its device
        is checked, and about {speakerMegabytes} MB more for a voice sample.
        Hunts still need voice dingwords allowed before anyone can use them.
      </p>
      <p>
        Browsers fetch these files from the bucket directly, so the bucket needs
        a CORS rule allowing <code>GET</code> from this site&apos;s origin. Use
        the check below once it&apos;s installed.
      </p>
      {requestError ? <Alert variant="danger">{requestError}</Alert> : null}
      {job?.status === "failed" && !installing ? (
        <Alert variant="danger">Installing failed: {job.error}</Alert>
      ) : null}
      {installing && progress?.filesTotal ? (
        <Alert variant="info">
          Copied {progress.filesCompleted ?? 0} of {progress.filesTotal} files
        </Alert>
      ) : null}
      {check === "ok" ? (
        <Alert variant="success">This browser can load the model.</Alert>
      ) : null}
      {check === "failed" ? (
        <Alert variant="danger">
          This browser couldn&apos;t load the model. If it&apos;s installed, the
          bucket probably needs a CORS rule allowing <code>GET</code> from{" "}
          <code>{window.location.origin}</code>.
        </Alert>
      ) : null}
      <ActionButtonRow>
        <Button
          variant="primary"
          onClick={install}
          disabled={!bucketConfigured || installing || installed}
        >
          {installed ? "Installed" : "Install"}
        </Button>
        <Button
          variant="secondary"
          onClick={checkFromBrowser}
          disabled={!installed || check === "checking"}
        >
          Check from this browser
        </Button>
      </ActionButtonRow>
      {bucketConfigured ? null : <p>Configure an image bucket above first.</p>}
      <VoiceSamplePassageForm />
    </Section>
  );
};

// What people read aloud for a voice sample. Any natural passage works:
// the speaker model listens to the voice, not the words.
const VoiceSamplePassageForm = () => {
  const saved = useTracker(() => {
    const setting = Settings.findOne({ name: "voice.samplePassage" });
    return setting?.name === "voice.samplePassage" ? setting.value.text : "";
  }, []);
  const [text, setText] = useState(saved);
  const [state, setState] = useState<
    "idle" | "saving" | "saved" | { error: string }
  >("idle");
  const onChange: NonNullable<FormControlProps["onChange"]> = useCallback(
    (e) => setText(e.currentTarget.value),
    [],
  );
  const onSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      setState("saving");
      configureVoiceSamplePassage.call({ text }, (err) => {
        setState(err ? { error: err.message } : "saved");
      });
    },
    [text],
  );
  const idPrefix = useId();

  return (
    <form onSubmit={onSubmit} className="mt-4">
      {state === "saved" ? (
        <Alert variant="success" dismissible onClose={() => setState("idle")}>
          Saved.
        </Alert>
      ) : null}
      {typeof state === "object" ? (
        <Alert variant="danger" dismissible onClose={() => setState("idle")}>
          Saving failed: {state.error}
        </Alert>
      ) : null}
      <FormGroup className="mb-3" controlId={`${idPrefix}-sample-passage`}>
        <FormLabel>Voice sample passage</FormLabel>
        <FormControl
          as="textarea"
          rows={5}
          placeholder={DEFAULT_VOICE_SAMPLE_PASSAGE}
          value={text}
          maxLength={MAX_VOICE_SAMPLE_PASSAGE_LENGTH}
          disabled={state === "saving"}
          onChange={onChange}
        />
        <FormText>
          What people read aloud when they record a voice sample, so their
          device only transcribes them. Any natural passage that takes about
          half a minute to read works: the voiceprint comes from the voice, not
          the words, so pick something your hunters can read comfortably. Leave
          it blank for the built-in one, Aesop&apos;s &ldquo;The North Wind and
          the Sun&rdquo;.
        </FormText>
      </FormGroup>
      <ActionButtonRow>
        <Button variant="primary" type="submit" disabled={state === "saving"}>
          Save
        </Button>
      </ActionButtonRow>
    </form>
  );
};

export default VoiceModelSection;
