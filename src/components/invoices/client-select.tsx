
'use client';

import { useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

const clients = [
  { id: '10', type: 'RUC', doc: '20283481700', name: 'Kertzmann-Schmidt' },
  { id: '11', type: 'RUC', doc: '20439956757', name: 'Rolfson-Swaniawski' },
  { id: '12', type: 'RUC', doc: '10600230090', name: 'Conn-Tromp' },
  { id: '4', type: 'RUC', doc: '10617625151', name: 'Hammes, Lind and Reynolds' },
  { id: '10', type: 'RUC', doc: '20678834778', name: 'Schamberger Inc' },
  { id: '9', type: 'RUC', doc: '20857778491', name: 'Goodwin Group' },
  { id: '8', type: 'RUC', doc: '10621413901', name: 'Lindgren-Huel' },
  { id: '7', type: 'RUC', doc: '10283198931', name: 'Rohan Group' },
  { id: '6', type: 'RUC', doc: '10236095114', name: 'Witting LLC' },
  { id: '5', type: 'RUC', doc: '10985804995', name: 'Walker, Walter and Farrell' },
];

export function ClientSelect() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between"
        >
          {value
            ? clients.find((client) => client.name.toLowerCase() === value)?.name
            : "Buscar cliente por numero de documento o razón social"}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
        <Command>
            <div className="flex items-center border-b px-3">
                <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                <CommandInput placeholder="Buscar aquí..." className="flex h-11 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 border-0 focus-visible:ring-0 focus-visible:ring-offset-0"/>
            </div>
          <CommandList className='max-h-[200px]'>
            <CommandEmpty>No se encontraron clientes.</CommandEmpty>
            <CommandGroup>
              {clients.map((client) => (
                <CommandItem
                  key={client.id}
                  value={client.name.toLowerCase()}
                  onSelect={(currentValue) => {
                    setValue(currentValue === value ? '' : currentValue);
                    setOpen(false);
                  }}
                  className="group"
                >
                    <div>
                        <p>{client.name}</p>
                        <p className="text-sm text-muted-foreground group-aria-selected:text-accent-foreground">{client.doc}</p>
                    </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
