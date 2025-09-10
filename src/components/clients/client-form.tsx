
'use client';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "../ui/dialog";

interface ClientFormProps {
    onSave: () => void;
    onCancel: () => void;
}

export function ClientForm({ onSave, onCancel }: ClientFormProps) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2">
                <Label htmlFor="docType">Tipo de Documento</Label>
                <Select>
                    <SelectTrigger id="docType">
                        <SelectValue placeholder="Sin documento" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="sin-documento">Sin documento</SelectItem>
                        <SelectItem value="ruc">RUC</SelectItem>
                        <SelectItem value="dni">DNI</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-2">
                <Label htmlFor="docNumber">Número de Documento</Label>
                <Input id="docNumber" placeholder="Ingrese el número de documento" />
            </div>
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Razón Social</Label>
                <Input id="name" placeholder="Ingrese la razón social" />
            </div>
             <div className="space-y-2">
                <Label htmlFor="email">Correo Electrónico</Label>
                <Input id="email" type="email" placeholder="Ingrese el correo electrónico" />
            </div>
            <div className="space-y-2">
                <Label htmlFor="phone">Teléfono</Label>
                <Input id="phone" placeholder="Ingrese el teléfono" />
            </div>
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address">Dirección</Label>
                <Input id="address" placeholder="Ingrese la dirección" />
            </div>
        </div>
        <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
                Cancelar
            </Button>
            <Button type="submit">Guardar</Button>
        </DialogFooter>
    </form>
  );
}
