
'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "../ui/dialog";
import { useToast } from '@/hooks/use-toast';

interface UserFormProps {
    user?: any;
    onSave: (user: any) => void;
    onCancel: () => void;
}

export function UserForm({ user, onSave, onCancel }: UserFormProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    id: '',
    name: '',
    username: '',
    role: 'Colaborador',
    password: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    if (user) {
      setFormData({
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        password: '',
        confirmPassword: '',
      });
    } else {
       setFormData({
        id: '',
        name: '',
        username: '',
        role: 'Colaborador',
        password: '',
        confirmPassword: '',
      });
    }
  }, [user]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleRoleChange = (value: string) => {
    setFormData(prev => ({ ...prev, role: value }));
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      setPasswordError('Las contraseñas no coinciden.');
      toast({
        variant: "destructive",
        title: "Error de validación",
        description: "Las contraseñas no coinciden. Por favor, corrígelas.",
      });
      return;
    }
    setPasswordError('');
    
    // Prepare data to save
    const dataToSave: any = {
      id: formData.id,
      name: formData.name,
      username: formData.username,
      role: formData.role,
    };
    
    // Only include password if it's being set or changed
    if (formData.password) {
      dataToSave.password = formData.password;
    }

    onSave(dataToSave);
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
             <div className="space-y-2">
                <Label htmlFor="role">Rol</Label>
                <Select value={formData.role} onValueChange={handleRoleChange}>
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
                <Input id="password" type="password" value={formData.password} onChange={handleChange} placeholder={user ? 'Dejar en blanco para no cambiar' : '••••••••'} required={!user} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmar Contraseña</Label>
                <Input id="confirmPassword" type="password" value={formData.confirmPassword} onChange={handleChange} placeholder={user ? 'Dejar en blanco para no cambiar' : '••••••••'} required={!user}/>
            </div>
            {passwordError && <p className="text-destructive text-sm md:col-span-2">{passwordError}</p>}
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
