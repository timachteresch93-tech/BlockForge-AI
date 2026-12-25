export const SETTINGS_TABS = {
  allgemein: "Allgemein",
  darstellung: "Darstellung",
  editor: "Editor",
  ki: "KI",
  build: "Projekte & Build",
  server: "Testserver",
  datenschutz: "Datenschutz",
  tasten: "Tastenkürzel",
  recht: "Rechtliches",
  info: "Über",
} as const;

export type SettingsTab = keyof typeof SETTINGS_TABS;
export const SETTINGS_TAB_IDS = Object.keys(SETTINGS_TABS) as [SettingsTab, ...SettingsTab[]];
