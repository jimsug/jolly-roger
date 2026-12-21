import dropPuzzleMarkedComplete from "../../dropPuzzleMarkedComplete";
import ForkMigrations from "./ForkMigrations";

ForkMigrations.add({
  version: 3,
  name: "Drop markedComplete from puzzles, keeping their solvedness",
  async up() {
    await dropPuzzleMarkedComplete();
  },
});
