import { create } from "zustand";

export type RightTab = "editor" | "changes" | "preview";
type Jump = { path: string; line: number };

/** Reiter rechts und gewünschte Editor-Zeile. Bleibt beim Seitenwechsel erhalten. */
export const useWorkspaceView = create<{ tab: RightTab; jump: Jump | null }>()(() => ({
  tab: "editor",
  jump: null,
}));

export const setTab = (tab: RightTab) => useWorkspaceView.setState({ tab });
export const setJump = (jump: Jump | null) => useWorkspaceView.setState({ jump });
