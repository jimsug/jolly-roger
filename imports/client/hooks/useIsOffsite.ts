import { useMeteorUser } from "./useMeteorUser";

// Whether the signed-in user is hunting remotely, so that puzzles needing
// someone on site can sink for them
export default function useIsOffsite() {
  return useMeteorUser().isOffsite ?? false;
}
