/** Legt Installer, latest.json (für den Updater) und Notizen in release/ ab. */
import { mkdir } from "node:fs/promises";
import { Glob } from "bun";
import { section } from "./changelog";

const REPO = "https://github.com/timachteresch93-tech/BlockForge-AI";
const NAME = "BlockForge-AI-Setup.exe";
const { version } = JSON.parse(await Bun.file("package.json").text());

const dir = "src-tauri/target/release/bundle/nsis";
const [setup] = [...new Glob(`*_${version}_*-setup.exe`).scanSync(dir)];
if (!setup) throw new Error(`Kein Installer für ${version} in ${dir}`);

const notes = section(await Bun.file("CHANGELOG.md").text(), `## ${version}`);
const signature = (await Bun.file(`${dir}/${setup}.sig`).text()).trim();
const url = `${REPO}/releases/download/v${version}/${NAME}`;

await mkdir("release", { recursive: true });
await Bun.write(`release/${NAME}`, Bun.file(`${dir}/${setup}`));
await Bun.write("release/notes.md", notes);
await Bun.write(
  "release/latest.json",
  JSON.stringify(
    {
      version,
      notes,
      pub_date: new Date().toISOString(),
      platforms: { "windows-x86_64": { signature, url } },
    },
    null,
    2,
  ),
);
