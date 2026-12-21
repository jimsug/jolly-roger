import type {
  ComponentProps,
  ComponentType,
  MouseEventHandler,
  ReactNode,
} from "react";
import type { FlagNames } from "../../../../lib/models/FeatureFlags";

// SetupPage's own layout pieces, handed over by SetupPage so the fork's
// sections look like upstream's. import/no-cycle rules out importing them.
export type SetupUi = {
  Section: ComponentType<ComponentProps<"section">>;
  SectionHeader: ComponentType<ComponentProps<"h1">>;
  SectionHeaderLabel: ComponentType<ComponentProps<"span">>;
  SectionHeaderButtons: ComponentType<ComponentProps<"span">>;
  Subsection: ComponentType<ComponentProps<"div">>;
  SubsectionHeader: ComponentType<ComponentProps<"h2">>;
  FeatureToggle: ComponentType<{
    enabled: boolean;
    onToggleEnabled: MouseEventHandler<HTMLElement>;
  }>;
};

// SetupPage's CircuitBreakerControl
export type CircuitBreakerControlType = ComponentType<{
  title: string;
  flagName: (typeof FlagNames)[number];
  children: ReactNode;
}>;

// Same values as SetupPage's. Each form keeps its own, so a copy will do.
export enum SubmitState {
  IDLE = "idle",
  SUBMITTING = "submitting",
  SUCCESS = "success",
  ERROR = "error",
}
