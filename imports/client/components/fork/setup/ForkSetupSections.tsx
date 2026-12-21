import BoardServiceSection from "./BoardServiceSection";
import HuntDefaultsSection from "./HuntDefaultsSection";
import type { SetupUi } from "./setupUi";
import TagSynonymsSection from "./TagSynonymsSection";
import VoiceModelSection from "./VoiceModelSection";

// The fork's Setup page sections, each rendered after the upstream section
// it sits beside.
const ForkSetupSections = ({
  after,
  ui,
}: {
  after: "google" | "aws" | "language";
  ui: SetupUi;
}) => {
  switch (after) {
    case "google":
      return <BoardServiceSection ui={ui} />;
    case "aws":
      return <VoiceModelSection ui={ui} />;
    case "language":
      return (
        <>
          <HuntDefaultsSection ui={ui} />
          <TagSynonymsSection ui={ui} />
        </>
      );
    default:
      return null;
  }
};

export default ForkSetupSections;
