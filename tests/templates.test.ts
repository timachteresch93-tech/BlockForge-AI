import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import type { Files } from "@/domain/project";
import { javaFor, SOFTWARE, SOFTWARE_IDS, type SoftwareId } from "@/domain/software";
import { addFeature, buildScripts, createFiles, type FeatureId } from "@/domain/templates";
import golden from "./fixtures/templates.json";

/** Die Hashes stammen aus dem Original (Version 0.4) und sichern zeichengleiche Vorlagen ab. */
const hash = (files: Files) =>
  createHash("sha256")
    .update(JSON.stringify(Object.entries(files)))
    .digest("hex")
    .slice(0, 12);
const options = { author: 'Tim "X"', pkg: "de.test" };

test.each(SOFTWARE_IDS)("Grundgerüst %s entspricht dem Original", (sw) => {
  const actual = Object.fromEntries(
    SOFTWARE[sw].versions.map((ver) => [ver, hash(createFiles("Mein Plugin", sw, ver, options))]),
  );
  expect(actual).toEqual(golden.create[sw]);
});

test.each(Object.entries(golden.names))("Projektname %s", (name, expected) => {
  expect(hash(createFiles(name, "Paper", "26.3"))).toBe(expected);
});

const cases = Object.entries(golden.feature).flatMap(([sw, features]) =>
  Object.entries(features).map(([keys, expected]) => [sw as SoftwareId, keys, expected] as const),
);
test.each(cases)("%s mit %s", (sw, keys, expected) => {
  let files = createFiles("Mein Plugin", sw, "1.21.4", options);
  for (const key of keys.split(" ")) {
    const wanted = key.startsWith("/") ? { command: key.slice(1) } : { feature: key as FeatureId };
    files = addFeature({ name: "Mein Plugin", sw, files }, wanted).files;
  }
  expect(hash(files)).toBe(expected);
});

test("addFeature verändert die Eingabe nicht", () => {
  const files = createFiles("A", "Paper", "26.3");
  const before = { ...files };
  const result = addFeature({ name: "A", sw: "Paper", files }, { feature: "shop" });
  expect(files).toEqual(before);
  expect(result.changed.some((f) => f.endsWith("Economy.java"))).toBe(true);
});

test("Namen, die mit Java oder Importen kollidieren, bleiben baubar", () => {
  expect(Object.keys(createFiles("New", "Paper", "26.3")).join()).toContain("newprojekt/New.java");
  expect(Object.keys(createFiles("Plugin", "BungeeCord", "1.21")).join()).toContain(
    "PluginProjekt.java",
  );
});

test("Build-Skripte werden unabhängig von Groß-/Kleinschreibung erkannt", () => {
  expect(buildScripts({ "Settings.GRADLE": "x", "buildsrc/A.java": "y", "a.txt": "z" })).toBe(
    "Settings.GRADLE\nx\nbuildsrc/A.java\ny",
  );
});

test("Java-Version je Plattform", () => {
  expect(javaFor("Paper", "26.3")).toBe(25);
  expect(javaFor("Paper", "1.20.4")).toBe(17);
  expect(javaFor("Velocity", "3.5.1")).toBe(21);
  expect(javaFor("Vanilla", "26.3")).toBeNull();
});
