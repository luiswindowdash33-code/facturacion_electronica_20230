'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "../ui/dialog";
import type { Branch } from '@/app/(app)/empresas/page';
import { useToast } from '@/hooks/use-toast';
import { Eye, EyeOff } from 'lucide-react';

interface UserFormProps {
    user?: any;
    onSave: (user: any) => void;
    onCancel: () => void;
    isFirstUser?: boolean;
    branches: Branch[];
}

const getInitialData = (user: any, isFirstUser: boolean) => {
    if (user) {
        return {
            name: user.name || '',
            username: user.username || '',
            role: user.role || 'Colaborador',
            password: user.password || '', // Cargar la contraseña para poder verla
            tienda_id: user.tienda_id?.toString() || '',
        };
    }
    return {
        name: '',
        username: '',
        role: isFirstUser ? 'Administrador' : 'Colaborador',
        password: '',
        tienda_id: '',
    };
};

export function UserForm({ user, onSave, onCancel, isFirstUser = false, branches }: UserFormProps) {
  const { toast } = useToast();
  
  // El estado se inicializa UNA VEZ con los props. La key en el componente padre se encarga del reseteo.
  const [formData, setFormData] = useState(() => getInitialData(user, isFirstUser));
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleSelectChange = (field: 'role' | 'tienda_id', value: string) => {
    const newFormData = { ...formData, [field]: value };
    if (field === 'role' && value === 'Administrador') {
      newFormData.tienda_id = ''; // Reset tienda_id if role is Admin
    }
    setFormData(newFormData);
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (formData.role === 'Colaborador' && !formData.tienda_id) {
        toast({
          variant: 'destructive',
          title: 'Campo Requerido',
          description: 'Debe asignar una tienda a los usuarios con rol "Colaborador".'
        });
        return;
    }
    
    // Prepara los datos para guardar, asegurando que la contraseña no se envíe vacía si no se cambió
    const dataToSave = { ...formData };
    if (user && dataToSave.password === '') {
        // Si estamos editando y la contraseña está vacía, no la enviamos para no sobreescribir la existente.
        // La función del servidor (updateUser) ya maneja esto.
        delete (dataToSave as any).password;
    }

    onSave({
        ...dataToSave,
        tienda_id: dataToSave.role === 'Administrador' ? null : Number(dataToSave.tienda_id),
    });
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
                <Label htmlFor="password">Contraseña</Label>
                <div className="relative">
                    <Input id="password" type={showPassword ? 'text' : 'password'} value={formData.password} onChange={handleChange} placeholder={user ? 'Dejar en blanco para no cambiar' : '••••••••'} required={!user} />
                    <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground" onClick={() => setShowPassword(!showPassword)}>
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                </div>
            </div>
             <div className="space-y-2">
                <Label htmlFor="role">Rol</Label>
                <Select value={formData.role} onValueChange={(value) => handleSelectChange('role', value)} disabled={isFirstUser}>
                    <SelectTrigger id="role">
                        <SelectValue placeholder="Seleccionar rol..." />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="Administrador">Administrador</SelectItem>
                        <SelectItem value="Colaborador">Colaborador</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-2">
                <Label htmlFor="tienda_id">Tienda Asignada</Label>
                <Select 
                    value={formData.tienda_id} 
                    onValueChange={(value) => handleSelectChange('tienda_id', value)} 
                    disabled={formData.role === 'Administrador'}
                    required={formData.role === 'Colaborador'}
                >
                    <SelectTrigger id="tienda_id">
                        <SelectValue placeholder={formData.role === 'Administrador' ? 'Acceso a todas' : 'Seleccionar tienda...'} />
                    </SelectTrigger>
                    <SelectContent>
                        {branches.map(branch => (
                            <SelectItem key={branch.id} value={String(branch.id)}>{branch.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                 {formData.role === 'Administrador' && (
                    <p className="text-xs text-muted-foreground">Los administradores tienen acceso a todas las tiendas.</p>
                )}
            </div>
        </div>
        <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
                Cancelar
            </Button>
            <Button type="submit">{user ? 'Actualizar' : 'Guardar'}</Button>
        </DialogFooter>
    </form>
  );
}
