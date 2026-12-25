import { toast } from "sonner";
import { create } from "zustand";
import {
  checkSetting,
  DEFAULT_SETTINGS,
  type LegalData,
  type Settings,
  withValidVersion,
} from "@/domain/settings";

export const useSettings = create<Settings>()(() => DEFAULT_SETTINGS);
export const getSettings = useSettings.getState;

/** Prüft und übernimmt einen Wert. Ungültige Werte werden gemeldet und verworfen (false). */
export function setSetting<K extends keyof Settings>(key: K, input: Settings[K]): boolean {
  const result = checkSetting(key, input);
  if (!result.ok) {
    toast.error(result.error);
    return false;
  }
  useSettings.setState((settings) => withValidVersion({ ...settings, [key]: result.value }), true);
  return true;
}

export const setLegalField = (field: keyof LegalData, value: string) =>
  setSetting("legal", { ...getSettings().legal, [field]: value });

/** Anbieterdaten bleiben erhalten. */
export const resetSettings = () =>
  useSettings.setState({ ...DEFAULT_SETTINGS, legal: getSettings().legal }, true);
