
'use client';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "../ui/dialog";

interface UserFormProps {
    user?: any;
    onSave: () => void;
    onCancel: () => void;
}

export function UserForm({ user, onSave, onCancel }: UserFormProps) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Nombre Completo</Label>
                <Input id="name" defaultValue={user?.name} placeholder="Ej: Juan Pérez" />
            </div>
            <div className="space-y-2">
                <Label htmlFor="username">Nombre de Usuario</Label>
                <Input id="username" defaultValue={user?.username} placeholder="Ej: jperez" />
            </div>
             <div className="space-y-2">
                <Label htmlFor="role">Rol</Label>
                <Select defaultValue={user?.role || 'Colaborador'}>
                    <SelectTrigger id="role">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Colaborador">Colaborador</SelectItem>
                        <SelectItem value="Administrador">Administrador</SelectItem>
                    </SelectContent>
                </Select>
            </div>
             <div className="space-y-2">
                <Label htmlFor="password">Contraseña</Label>
                <Input id="password" type="password" placeholder={user ? 'Dejar en blanco para no cambiar' : '••••••••'} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmar Contraseña</Label>
                <Input id="confirmPassword" type="password" placeholder={user ? 'Dejar en blanco para no cambiar' : '••••••••'} />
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
