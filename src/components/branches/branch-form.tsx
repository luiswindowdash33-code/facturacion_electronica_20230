
'use client';

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "../ui/dialog";
import { useState, useEffect } from "react";
import { updateBranch } from "@/app/(app)/branches/actions";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

interface BranchFormProps {
    branch: any;
    onSave: () => void;
    onCancel: () => void;
}

export function BranchForm({ branch, onSave, onCancel }: BranchFormProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
      id: null,
      name: '',
      ruc: '',
      razon_social: '',
      address: '',
      district: '',
      province: '',
      department: '',
      phone: '',
      email: ''
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (branch) {
      setFormData({
        id: branch.id || null,
        name: branch.name || '',
        ruc: branch.ruc || '',
        razon_social: branch.razon_social || '',
        address: branch.address || branch.direccion || '', // Handle both possibilities
        district: branch.district || '',
        province: branch.province || '',
        department: branch.department || '',
        phone: branch.phone || '',
        email: branch.email || '',
      });
    }
  }, [branch]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!formData.id) {
        toast({ variant: 'destructive', title: 'Error', description: 'ID de sucursal no encontrado.' });
        return;
    }
    setLoading(true);
    const result = await updateBranch(formData.id, formData);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error', description: result.error });
    } else {
      toast({ title: 'Éxito', description: 'Sucursal actualizada correctamente.' });
      onSave();
    }
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Nombre de la Sucursal</Label>
                <Input id="name" value={formData.name} onChange={handleChange} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="ruc">RUC</Label>
                <Input id="ruc" value={formData.ruc} onChange={handleChange} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="razon_social">Razón Social</Label>
                <Input id="razon_social" value={formData.razon_social} onChange={handleChange} />
            </div>
             <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address">Dirección</Label>
                <Input id="address" value={formData.address} onChange={handleChange} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="district">Distrito</Label>
                <Input id="district" value={formData.district} onChange={handleChange} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="province">Provincia</Label>
                <Input id="province" value={formData.province} onChange={handleChange} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="department">Departamento</Label>
                <Input id="department" value={formData.department} onChange={handleChange} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="phone">Teléfono</Label>
                <Input id="phone" value={formData.phone} onChange={handleChange} />
            </div>
            <div className="space-y-2 md:col-span-2">
                <Label htmlFor="email">Correo Electrónico</Label>
                <Input id="email" type="email" value={formData.email} onChange={handleChange} />
            </div>
        </div>
        <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
                Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                Guardar Cambios
            </Button>
        </DialogFooter>
    </form>
  );
}
