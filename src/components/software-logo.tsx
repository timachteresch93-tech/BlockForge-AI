import {
  Boxes,
  Cable,
  type LucideIcon,
  Network,
  Package,
  Pickaxe,
  Puzzle,
  Smartphone,
} from "lucide-react";
import mojang from "thesvg/mojang";
import papermc from "thesvg/papermc";
import spigotmc from "thesvg/spigotmc";
import sponge from "thesvg/sponge";
import { type Family, SOFTWARE, type SoftwareId } from "@/domain/software";
import { cn } from "@/lib/utils";
import { SvgIcon } from "./svg-icon";

const BRAND: Partial<Record<SoftwareId, { svg: string }>> = {
  Paper: papermc,
  Folia: papermc,
  Velocity: papermc,
  Waterfall: papermc,
  Spigot: spigotmc,
  BungeeCord: spigotmc,
  SpongeForge: sponge,
  SpongeVanilla: sponge,
  Vanilla: mojang,
};

/** Für Plattformen ohne Logo in thesvg */
const FALLBACK: Record<Family, LucideIcon> = {
  bukkit: Puzzle,
  fabric: Boxes,
  neoforge: Pickaxe,
  forge: Pickaxe,
  sponge: Boxes,
  velocity: Network,
  bungee: Network,
  datapack: Package,
  minestom: Package,
  cuberite: Boxes,
  geyser: Cable,
  pocketmine: Smartphone,
  nukkit: Smartphone,
};

export function SoftwareLogo({
  software,
  className,
}: {
  software: SoftwareId;
  className?: string;
}) {
  const brand = BRAND[software];
  if (brand) return <SvgIcon svg={brand.svg} className={className} />;
  const Icon = FALLBACK[SOFTWARE[software].family];
  return <Icon aria-hidden className={cn("size-4 shrink-0", className)} />;
}
