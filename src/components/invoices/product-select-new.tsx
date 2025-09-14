
'use client';

import * as React from "react";
import { Check, ChevronsUpDown, PlusCircle } from "lucide-react";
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
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { Badge } from "../ui/badge";

interface Product {
  id: string;
  code: string;
  description: string;
  category: string;
  price: number;
  box_units: number | null;
  box_price: number | null;
}

interface ProductSelectNewProps {
  products: Product[];
  onProductAdd: (product: Product, quantity: number, unitPrice: number) => void;
}

export function ProductSelectNew({ products, onProductAdd }: ProductSelectNewProps) {
  const [open, setOpen] = React.useState(false);
  const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null);
  const [quantity, setQuantity] = React.useState<number | string>(1);
  const [price, setPrice] = React.useState<number | string>('');
  const [sellAsBox, setSellAsBox] = React.useState(false);

  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    setPrice(product.price);
    setQuantity(1);
    setSellAsBox(false);
    setOpen(false);
  };

  React.useEffect(() => {
    if (selectedProduct) {
      if (sellAsBox && selectedProduct.box_units && selectedProduct.box_price) {
        setQuantity(selectedProduct.box_units);
        setPrice(selectedProduct.box_price / selectedProduct.box_units);
      } else {
        setQuantity(1);
        setPrice(selectedProduct.price);
      }
    }
  }, [sellAsBox, selectedProduct]);

  const handleAdd = () => {
    if (selectedProduct && quantity > 0 && price > 0) {
      onProductAdd(selectedProduct, Number(quantity), Number(price));
      // Reset for next entry
      setSelectedProduct(null);
      setQuantity(1);
      setPrice('');
      setSellAsBox(false);
    }
  };

  const total = (Number(quantity) * Number(price)).toFixed(2);

  return (
    <div className="space-y-4">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between"
          >
            {selectedProduct ? selectedProduct.description : "Buscar producto por código o descripción..."}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
          <Command>
            <CommandInput placeholder="Buscar producto..." />
            <CommandList className="max-h-[250px]">
                <CommandEmpty>No se encontró el producto.</CommandEmpty>
                <CommandGroup>
                {products.map((product) => (
                    <CommandItem
                    key={product.id}
                    value={`${product.description} ${product.code}`}
                    onSelect={() => handleSelectProduct(product)}
                    >
                    <Check
                        className={cn(
                        "mr-2 h-4 w-4",
                        selectedProduct?.id === product.id ? "opacity-100" : "opacity-0"
                        )}
                    />
                     <div className="flex-1">
                        <p>{product.description}</p>
                        <p className="text-xs text-muted-foreground">
                        CÓD: {product.code}
                        </p>
                    </div>
                    <Badge variant="outline">S/ {product.price.toFixed(2)}</Badge>
                    </CommandItem>
                ))}
                </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selectedProduct && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end p-4 border rounded-lg">
          <div className="md:col-span-3 space-y-2">
            <Label htmlFor="quantity">Cantidad</Label>
            <Input 
                id="quantity" 
                type="number"
                value={quantity} 
                onChange={(e) => setQuantity(Number(e.target.value))}
                disabled={sellAsBox}
            />
          </div>
          <div className="md:col-span-3 space-y-2">
            <Label htmlFor="price">Precio Unit. (S/)</Label>
            <Input 
                id="price"
                type="number"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                disabled={sellAsBox}
            />
          </div>
          <div className="md:col-span-2 flex items-center h-10">
             {selectedProduct.box_units && selectedProduct.box_price && (
                <div className="flex items-center space-x-2">
                    <Checkbox 
                        id="sell-as-box"
                        checked={sellAsBox}
                        onCheckedChange={(checked) => setSellAsBox(!!checked)}
                    />
                    <Label htmlFor="sell-as-box" className="text-sm font-medium leading-none cursor-pointer">
                        Vender como Caja
                    </Label>
                </div>
            )}
          </div>
          <div className="md:col-span-2 space-y-2">
              <Label>Total</Label>
              <Input value={`S/ ${total}`} readOnly className="font-bold bg-muted/50"/>
          </div>
           <div className="md:col-span-2">
            <Button onClick={handleAdd} className="w-full">
              <PlusCircle className="mr-2 h-4 w-4" />
              Añadir
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

    