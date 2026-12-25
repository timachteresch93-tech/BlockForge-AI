import type { Feature } from "../feature";
import { economy } from "./economy";
import { essentials } from "./essentials";
import { homes } from "./homes";
import { minigame } from "./minigame";
import { shop } from "./shop";
import { spawn } from "./spawn";
import { welcome } from "./welcome";

export type FeatureId =
  "homes" | "spawn" | "essentials" | "welcome" | "economy" | "shop" | "minigame";

export const FEATURES: Record<FeatureId, Feature> = {
  homes,
  spawn,
  essentials,
  welcome,
  economy,
  shop,
  minigame,
};
export const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];
