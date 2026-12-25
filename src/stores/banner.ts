import { create } from "zustand";
import { useProjects } from "./projects";

/** setup, server, debug: Seite öffnen. artifact: `openArtifact()`. restart-ai: `startEngine()`. */
export type BannerAction = "setup" | "server" | "debug" | "artifact" | "restart-ai";
export type Banner = {
  type: "ok" | "warn" | "error";
  text: string;
  action?: { id: BannerAction; label: string };
  /** Nur bei diesem Projekt anzeigen, null = immer */
  projectId: string | null;
};

const useBannerStore = create<{ banner: Banner | null }>()(() => ({ banner: null }));

export const showBanner = (banner: Omit<Banner, "projectId"> & { projectId?: string }) =>
  useBannerStore.setState({ banner: { ...banner, projectId: banner.projectId ?? null } });
export const hideBanner = () => useBannerStore.setState({ banner: null });
export const getBanner = () => useBannerStore.getState().banner;

/** Banner, der zum geöffneten Projekt passt. */
export function useBanner(): Banner | null {
  const banner = useBannerStore((s) => s.banner);
  const currentId = useProjects((s) => s.currentId);
  return banner && (banner.projectId === null || banner.projectId === currentId) ? banner : null;
}
