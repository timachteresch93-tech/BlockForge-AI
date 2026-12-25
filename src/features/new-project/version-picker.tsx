import { ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MC, SOFTWARE, type SoftwareId } from "@/domain/software";

type Props = {
  id: string;
  software: SoftwareId;
  value: string;
  onChange: (version: string) => void;
};

/** Wenige Versionen stehen direkt da, lange Listen sind durchsuchbar. */
export function VersionPicker(props: Props) {
  return SOFTWARE[props.software].versions.length <= 8 ? (
    <VersionToggles {...props} />
  ) : (
    <VersionCombobox {...props} />
  );
}

function VersionToggles({ id, software, value, onChange }: Props) {
  return (
    <ToggleGroup
      id={id}
      type="single"
      variant="outline"
      size="sm"
      aria-label="Version"
      value={value}
      // Radix meldet beim erneuten Klick eine leere Auswahl
      onValueChange={(version) => version && onChange(version)}
      className="w-full flex-wrap"
    >
      {SOFTWARE[software].versions.map((version) => (
        <ToggleGroupItem
          key={version}
          value={version}
          className="font-mono text-xs data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
        >
          {version}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** „1.21.4“ gehört zu 1.21, „26.1.2“ zu 26. */
const seriesOf = (version: string) =>
  version
    .split(".")
    .slice(0, version.startsWith("1.") ? 2 : 1)
    .join(".");
const SERIES = [...new Set(MC.map(seriesOf))];

function VersionCombobox({ id, software, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const { versions } = SOFTWARE[software];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={`Version ${value}`}
          className="w-full justify-between"
        >
          <span className="font-mono">{value}</span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command label="Version" defaultValue={value}>
          <CommandInput placeholder="Version suchen" />
          <CommandList className="[scrollbar-width:thin]">
            <CommandEmpty className="text-muted-foreground">
              Diese Version gibt es nicht.
            </CommandEmpty>
            {SERIES.map((series) => (
              <CommandGroup key={series} heading={`Minecraft ${series}`}>
                {MC.filter((version) => seriesOf(version) === series).map((version) => {
                  const available = versions.includes(version);
                  return (
                    <CommandItem
                      key={version}
                      value={version}
                      disabled={!available}
                      data-checked={version === value}
                      onSelect={() => {
                        onChange(version);
                        setOpen(false);
                      }}
                    >
                      <span className="font-mono">{version}</span>
                      {!available && <span className="text-xs">gibt es für {software} nicht</span>}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
