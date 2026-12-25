import { SoftwareLogo } from "@/components/software-logo";
import { Badge } from "@/components/ui/badge";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { GROUPS, SOFTWARE, SOFTWARE_IDS, type SoftwareId } from "@/domain/software";
import { SOFTWARE_DESCRIPTIONS } from "./software-descriptions";

/** Wörtliche Suche: cmdk findet sonst auch lose verstreute Buchstaben. */
const matches = (value: string, search: string, keywords: string[] = []) =>
  [value, ...keywords].join(" ").toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0;

export function SoftwarePicker({
  value,
  onChange,
}: {
  value: SoftwareId;
  onChange: (software: SoftwareId) => void;
}) {
  return (
    <Command
      label="Software"
      defaultValue={value}
      filter={matches}
      className="h-auto border bg-card shadow-xs has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50"
    >
      <CommandInput placeholder="Software suchen, zum Beispiel Fabric oder Proxy" />
      <CommandList className="mt-1 h-[calc(100svh-24rem)] max-h-none min-h-72 [scrollbar-width:thin]">
        <CommandEmpty className="text-muted-foreground">Nichts gefunden.</CommandEmpty>
        {GROUPS.map((group) => (
          <CommandGroup key={group} heading={group}>
            {SOFTWARE_IDS.filter((id) => SOFTWARE[id].group === group).map((id) => (
              <CommandItem
                key={id}
                value={id}
                keywords={[group, SOFTWARE_DESCRIPTIONS[id]]}
                data-checked={id === value}
                onSelect={() => onChange(id)}
                className="gap-3 py-2 data-[checked=true]:bg-primary/10 [&>svg:last-child]:text-primary!"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
                  <SoftwareLogo software={id} />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium">
                    {id}
                    {SOFTWARE[id].open && (
                      <Badge variant="outline" className="font-normal text-muted-foreground">
                        Ungeprüft
                      </Badge>
                    )}
                  </span>
                  <span className="block truncate text-muted-foreground text-xs">
                    {SOFTWARE_DESCRIPTIONS[id]}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}
