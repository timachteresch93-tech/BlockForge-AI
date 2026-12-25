import type { Files } from "../../project";
import type { TemplateContext } from "../context";
export function cuberite({ cls, slug, safe }: TemplateContext): Files {
  const files: Files = {};
  files["Info.lua"] =
    `g_PluginInfo =\n{\n\tName = "${cls}",\n\tVersion = "1",\n\tDate = "2026-12-25",\n\tDescription = "${safe}",\n\tCommands =\n\t{\n\t\t["/${slug}"] =\n\t\t{\n\t\t\tHelpString = "Testbefehl",\n\t\t\tPermission = "${slug}.use",\n\t\t\tHandler = HandleTestCommand,\n\t\t},\n\t},\n}\n`;
  files["main.lua"] =
    `function HandleTestCommand(a_Split, a_Player)\n\ta_Player:SendMessageSuccess("${safe} funktioniert.")\n\treturn true\nend\n\nfunction Initialize(a_Plugin)\n\ta_Plugin:SetName("${cls}")\n\ta_Plugin:SetVersion(1)\n\tdofile(a_Plugin:GetLocalFolder() .. "/Info.lua")\n\tdofile(cPluginManager:GetPluginsPath() .. "/InfoReg.lua")\n\tRegisterPluginInfoCommands()\n\tLOG("${safe} wurde aktiviert.")\n\treturn true\nend\n`;
  return files;
}
