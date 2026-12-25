import { create } from "zustand";

/** Log auf der Seite „Fehlerbehebung“. Die Auswertung liefert `analyzeLog(log, files)`. */
export const useDebug = create<{ log: string }>()(() => ({ log: "" }));
export const setDebugLog = (log: string) => useDebug.setState({ log });
