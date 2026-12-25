/**
 * Startet ein Release: bun run release [patch|minor|major]
 * Erhöht die Version auf development, pusht und öffnet den PR nach main.
 * Ab da läuft alles auf GitHub: prüfen, mergen, bauen, signieren, veröffentlichen.
 */
import { $ } from "bun";
import { bump, section, UNRELEASED } from "./changelog";

const kind = process.argv[2] ?? "patch";

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if ((await $`git branch --show-current`.text()).trim() !== "development")
  stop("Releases starten nur auf dem Branch development.");
if ((await $`git status --porcelain`.text()).trim())
  stop("Es gibt ungespeicherte Änderungen. Bitte zuerst committen.");
await $`git fetch origin`.quiet();
if ((await $`git rev-list HEAD..origin/development`.text()).trim())
  stop("development auf GitHub ist neuer. Bitte zuerst git pull.");

const pkg = JSON.parse(await Bun.file("package.json").text());
const changelog = await Bun.file("CHANGELOG.md").text();
const notes = section(changelog, UNRELEASED);
if (!notes) stop(`In CHANGELOG.md steht nichts unter "${UNRELEASED}".`);

const version = bump(pkg.version, kind);
const date = new Date().toLocaleDateString("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
await Bun.write("package.json", `${JSON.stringify({ ...pkg, version }, null, 2)}\n`);
await Bun.write(
  "CHANGELOG.md",
  changelog.replace(UNRELEASED, `${UNRELEASED}\n\n## ${version} (${date})`),
);

await $`git commit -am ${`Release v${version}`}`;
await $`git push -u origin development`;
await $`gh pr create --base main --head development --title ${`Release v${version}`} --body ${notes}`;
console.log(`v${version} ist unterwegs. GitHub prüft, mergt und veröffentlicht automatisch.`);
