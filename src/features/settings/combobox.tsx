import { ChevronsUpDown } from "lucide-react";
import { type ReactNode, useState } from "react";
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

type Group<T extends string> = { heading?: string; options: readonly T[] };

/** Auswahl mit Suche für lange Listen. */
export function Combobox<T extends string>({
  id,
  value,
  groups,
  onChange,
  icon,
}: {
  id: string;
  value: T;
  groups: readonly Group<T>[];
  onChange: (value: T) => void;
  icon?: (value: T) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} variant="outline" className="min-w-60 justify-start font-normal">
          {icon?.(value)}
          {value}
          <ChevronsUpDown className="ml-auto text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-0">
        <Command defaultValue={value}>
          <CommandInput placeholder="Suchen" />
          <CommandList>
            <CommandEmpty>Nichts gefunden.</CommandEmpty>
            {groups.map(({ heading, options }) => (
              <CommandGroup key={heading ?? ""} heading={heading}>
                {options.map((option) => (
                  <CommandItem
                    key={option}
                    value={option}
                    data-checked={option === value}
                    onSelect={() => {
                      setOpen(false);
                      onChange(option);
                    }}
                  >
                    {icon?.(option)}
                    {option}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
