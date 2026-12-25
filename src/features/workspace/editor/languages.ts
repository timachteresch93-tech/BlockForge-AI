import { java } from "@codemirror/lang-java";
import { json } from "@codemirror/lang-json";
import { php } from "@codemirror/lang-php";
import { yaml } from "@codemirror/lang-yaml";
import { StreamLanguage } from "@codemirror/language";
import { groovy } from "@codemirror/legacy-modes/mode/groovy";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import type { Extension } from "@codemirror/state";

const LANGUAGES: [RegExp, () => Extension][] = [
  [/\.java$/i, java],
  [/\.(json|mcmeta)$/i, json],
  [/\.ya?ml$/i, yaml],
  [/\.php$/i, php],
  [/\.lua$/i, () => StreamLanguage.define(lua)],
  [/\.toml$/i, () => StreamLanguage.define(toml)],
  [/\.(properties|cfg)$/i, () => StreamLanguage.define(properties)],
  [/\.gradle$/i, () => StreamLanguage.define(groovy)],
];

export const languageFor = (path: string): Extension =>
  LANGUAGES.find(([pattern]) => pattern.test(path))?.[1]() ?? [];

/** YAML und JSON sind immer mit zwei Leerzeichen eingerückt. */
export const indentFor = (path: string, tab: number) =>
  " ".repeat(/\.(ya?ml|json|mcmeta)$/i.test(path) ? 2 : tab);
