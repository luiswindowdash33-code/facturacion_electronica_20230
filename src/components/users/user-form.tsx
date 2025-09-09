
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "../ui/dialog";

interface UserFormProps {
    user?: any;
    onSave: (user: any) => void;
    onCancel: () => void;
    isFirstUser?: boolean;
}

export function UserForm({ user, onSave, onCancel, isFirstUser = false }: UserFormProps) {
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    role: 'Administrador', // Default to Administrator for the first user
    password: '',
  });

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name,
        username: user.username,
        role: user.role,
        password: '',
      });
    } else {
       setFormData({
        name: '',
        username: '',
        role: isFirstUser ? 'Administrador' : 'Colaborador',
        password: '',
      });
    }
  }, [user, isFirstUser]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleRoleChange = (value: string) => {
    setFormData(prev => ({ ...prev, role: value }));
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Nombre Completo</Label>
                <Input id="name" value={formData.name} onChange={handleChange} placeholder="Ej: Juan Pérez" required/>
            </div>
            <div className="space-y-2">
                <Label htmlFor="username">Nombre de Usuario</Label>
                <Input id="username" value={formData.username} onChange={handleChange} placeholder="Ej: jperez" required/>
            </div>
             {!isFirstUser && (
                <div className="space-y-2">
                    <Label htmlFor="role">Rol</Label>
                    <Select value={formData.role} onValueChange={handleRoleChange}>
                        <SelectTrigger id="role">
                            <SelectValue placeholder="Seleccionar rol..." />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Administrador">Administrador</SelectItem>
                            <SelectItem value="Colaborador">Colaborador</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            )}
             <div className="space-y-2 md:col-span-2">
                <Label htmlFor="password">Contraseña</Label>
                <Input id="password" type="password" value={formData.password} onChange={handleChange} placeholder={user ? 'Dejar en blanco para no cambiar' : '••••••••'} required={!user} />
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
