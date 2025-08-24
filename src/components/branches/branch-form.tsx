
'use client';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";

interface BranchFormProps {
    branch: any;
    onSave: () => void;
    onCancel: () => void;
}

export function BranchForm({ branch, onSave, onCancel }: BranchFormProps) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Nombre de la Sucursal</Label>
                <Input id="name" defaultValue={branch.name} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="ruc">RUC</Label>
                <Input id="ruc" defaultValue={branch.ruc} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="razonSocial">Razón Social</Label>
                <Input id="razonSocial" defaultValue={branch.razonSocial} />
            </div>
             <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address">Dirección</Label>
                <Input id="address" defaultValue={branch.address} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="district">Distrito</Label>
                <Input id="district" defaultValue={branch.district} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="province">Provincia</Label>
                <Input id="province" defaultValue={branch.province} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="department">Departamento</Label>
                <Input id="department" defaultValue={branch.department} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="phone">Teléfono</Label>
                <Input id="phone" defaultValue={branch.phone} />
            </div>
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="email">Correo Electrónico</Label>
                <Input id="email" type="email" defaultValue={branch.email} />
            </div>
        </div>
        <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
                Cancelar
            </Button>
            <Button type="submit">Guardar Cambios</Button>
        </DialogFooter>
    </form>
  );
}
