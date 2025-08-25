
'use client';

import * as React from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "../ui/input";
import { products } from "@/lib/data";

interface ProductSelectProps {
  onProductSelect: (product: typeof products[0]) => void;
}

export function ProductSelect({ onProductSelect }: ProductSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState("");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between"
        >
          Buscar producto por código o descripción
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
        <Command>
          <CommandInput placeholder="Buscar producto..." />
          <CommandEmpty>No se encontró el producto.</CommandEmpty>
          <CommandList className="max-h-[200px]">
            <CommandGroup>
              {products.map((product) => (
                <CommandItem
                  key={product.id}
                  value={product.description}
                  className="group"
                  onSelect={(currentValue) => {
                    onProductSelect(product);
                    setOpen(false);
                    setValue(""); 
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === product.description.toLowerCase() ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <div className="flex-1">
                    <p>{product.description}</p>
                    <p className="text-sm text-muted-foreground group-aria-selected:text-accent-foreground">
                      {product.code}
                    </p>
                  </div>
                   <p className="text-sm font-medium">S/ {product.price.toFixed(2)}</p>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
