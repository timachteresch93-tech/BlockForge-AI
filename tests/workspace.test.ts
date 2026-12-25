import { expect, test } from "bun:test";
import { lineBreakOf, textChange } from "@/features/workspace/editor/text-change";
import { treeRows } from "@/features/workspace/files/tree";

const PATHS = [
  "build.gradle",
  "src/main/java/de/blockforge/shop/Shop.java",
  "src/main/java/de/blockforge/shop/gui/Menu.java",
  "src/main/resources/plugin.yml",
];
const show = (collapsed: string[] = []) =>
  treeRows(PATHS, new Set(collapsed)).map((row) => `${"  ".repeat(row.depth)}${row.label}`);

test("Dateibaum fasst Einzelordner zusammen und zeigt Ordner zuerst", () => {
  expect(show()).toEqual([
    "src/main",
    "  java/de/blockforge/shop",
    "    gui",
    "      Menu.java",
    "    Shop.java",
    "  resources",
    "    plugin.yml",
    "build.gradle",
  ]);
});

test("Eingeklappte Ordner verbergen ihren Inhalt", () => {
  expect(show(["src/main/java/de/blockforge/shop"])).toEqual([
    "src/main",
    "  java/de/blockforge/shop",
    "  resources",
    "    plugin.yml",
    "build.gradle",
  ]);
});

test("textChange liefert die kleinste Änderung", () => {
  const cases: [string, string][] = [
    ["", "neu"],
    ["alt", ""],
    ["aaa", "aa"],
    ["aa", "aaa"],
    ["eins\nzwei\ndrei", "eins\n2\ndrei"],
    ["gleich", "gleich"],
  ];
  for (const [before, after] of cases) {
    const { from, to, insert } = textChange(before, after);
    expect(before.slice(0, from) + insert + before.slice(to)).toBe(after);
  }
  expect(textChange("eins\nzwei\ndrei", "eins\n2\ndrei")).toEqual({ from: 5, to: 9, insert: "2" });
});

test("Nur durchgehende Windows-Zeilenenden bleiben erhalten", () => {
  expect(lineBreakOf("a\r\nb\r\n")).toBe("\r\n");
  expect(lineBreakOf("a\r\nb\n")).toBe("\n");
  expect(lineBreakOf("a")).toBe("\n");
});
